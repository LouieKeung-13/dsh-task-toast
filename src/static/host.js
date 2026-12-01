// src/static/host.js
// dsh-task-toast —— 静态 Host 半体（部署级，安装到 DSH 本地 profile 后常驻）。
//
// 与 src/host.js（动态版）的差异：
//   · 动态版用 harness.handle 提供会话级 RPC；静态版改用 webServer 注册 HTTP 路由，
//     供页面里的静态 client 模块通过 fetch 轮询 / 提交。
//   · 事件监听逻辑完全一致，但注册在 host 组合的根上下文中，
//     事件作用域为全进程：所有会话的任务完成 / 错误都会进入通知管线。
//
// 构建：scripts/build-static.mjs 把本文件发布为 lib/index.js（原样复制）。
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { activateDesktopWindow, isDesktopActivationRequest } from './desktop-activation.js'
import {
  CATEGORY_KEYS,
  DEFAULT_CONFIG,
  REPO,
  VERSION as FALLBACK_VERSION,
  normalizeConfig,
} from './config.js'

// 从自身安装路径推断 dsh profile：
//   ~/.dsh/profiles/<name>/node_modules/dsh-task-toast/lib/index.js → <name>
// 桌面客户端用 desktop，CLI/网页面板用 web —— 更新命令必须打到正确的 profile，
// 否则会出现「更新成功但当前窗口没变化」。
let DETECTED_PROFILE = ''
try {
  const self = fileURLToPath(import.meta.url).replace(/\\/g, '/')
  const m = self.match(/\/profiles\/([^/]+)\//)
  if (m && m[1]) DETECTED_PROFILE = m[1]
} catch (e) { /* ignore */ }

// 本地版本：以 lib/config.js 里的 VERSION 为准（它会随自更新一起被替换），
// package.json 仅在常量缺失时兜底 —— 否则自更新后会永远显示旧版本号。
let LOCAL_VERSION = FALLBACK_VERSION
if (!LOCAL_VERSION) {
  try {
    const require_ = createRequire(import.meta.url)
    const pkg = require_('../package.json')
    if (pkg && typeof pkg.version === 'string' && pkg.version) LOCAL_VERSION = pkg.version
  } catch (e) { /* ignore */ }
}

const I18N = {
  zh: {
    taskDone: (s) => (s ? '任务完成 · ' + s : '任务完成'),
    taskDoneBody: (s) => (s ? '会话「' + s + '」的任务已完成' : '会话任务已完成'),
    error: (s) => (s ? '任务出错 · ' + s : '任务出错'),
    errorBody: (s) => (s ? '会话「' + s + '」执行出错' : '会话执行出错'),
    testTitle: '测试通知',
    testBody: '这是一条来自任务提示插件的测试消息，用于验证通知链路。',
    testNoSession: '这是显示测试，没有来源会话；要验证跳转，请先打开一个会话再发送测试通知。',
    updateTitle: () => '插件更新',
    updateBody: () => '请在 dshmarket 的已安装页面管理更新。',
  },
  en: {
    taskDone: (s) => (s ? 'Task completed · ' + s : 'Task completed'),
    taskDoneBody: (s) => (s ? 'Task in “' + s + '” finished' : 'Session task finished'),
    error: (s) => (s ? 'Task failed · ' + s : 'Task failed'),
    errorBody: (s) => (s ? 'Task in “' + s + '” failed' : 'Session task failed'),
    testTitle: 'Test notification',
    testBody: 'This is a test message from the task-toast plugin, used to verify the pipeline.',
    testNoSession: 'Display test only; no source conversation. To test navigation, open a conversation before sending a test.',
    updateTitle: () => 'Plugin updates',
    updateBody: () => 'Manage updates on the Installed page in dshmarket.',
  },
}
function i18n(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : DEFAULT_CONFIG
  return I18N[c.locale === 'en' ? 'en' : 'zh']
}

export default {
  name: 'dsh-task-toast',
  inject: ['timer', 'webServer', 'connection'],
  apply(ctx) {
    console.log('[dsh-task-toast] host apply() 开始执行（dsh-task-toast 宿主插件已加载）')
    const runtimeKey = Symbol.for('dsh-task-toast.runtime-state.v1')
    const owner = ctx.root || ctx
    let runtime = owner[runtimeKey]
    if (!runtime || runtime.schema !== 1) {
      runtime = { schema: 1, config: normalizeConfig(DEFAULT_CONFIG), queue: [], seq: 0, streamId: Date.now().toString(36) + Math.random().toString(36).slice(2) }
      owner[runtimeKey] = runtime
    }
    runtime.pending = runtime.pending || []
    const queue = runtime.queue
    const waiters = []
    const titleCache = new Map()
    let seq = runtime.seq
    let disposed = false
    const activeClients = new Map() // clientId -> { sessionId, foreground, at }
    let legacyActiveSession = null // session-only clients keep the old same-session behavior
    const ACTIVE_CLIENT_TTL_MS = 30000
    const streamingSessions = new Set()
    const MAX_QUEUE = 200
    const MAX_WAITERS = 64
    const WAIT_MS = 15000
    // 突发合并：同一会话 / 同分类在窗口内的连续通知合并为一条（显示 ×N 计数），避免子代理并发刷屏
    const GROUP_WINDOW_MS = 60 * 1000
    const groupBuf = new Map()

    let config = normalizeConfig(runtime.config)

    // Distribution and update execution belong to dshmarket / the Host.
    function resolveProfile() {
      return process.env.DSH_PROFILE || DETECTED_PROFILE || 'web'
    }

    // ---------- 通知历史（持久化，供「通知中心」回看；与内存队列独立，插件重启不丢） ----------
    function historyPath() {
      const base = process.env.LOCALAPPDATA || process.env.APPDATA
        || join(homedir(), 'AppData', 'Local')
        || join(homedir(), 'dsh-task-toast')
      try { return join(base, 'dsh-task-toast', 'notify-history.json') } catch (e) { return '' }
    }
    function loadHistory() {
      const p = historyPath()
      if (!p) return []
      try {
        if (!existsSync(p)) return []
        const arr = JSON.parse(readFileSync(p, 'utf8'))
        return Array.isArray(arr) ? arr : []
      } catch (e) { return [] }
    }
    function recordHistory(item) {
      try {
        const p = historyPath()
        if (!p) return
        const list = loadHistory()
        list.unshift({ seq: item.seq, category: item.category, sessionId: item.sessionId, ...(item.sessionTarget ? { sessionTarget: item.sessionTarget } : {}), title: item.title, body: item.body, ts: Date.now() })
        mkdirSync(dirname(p), { recursive: true })
        writeFileSync(p, JSON.stringify(list.slice(0, 200)))
      } catch (e) { /* 历史写入失败绝不影响通知主链路 */ }
    }
    function clearHistory() {
      try { const p = historyPath(); if (p) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, '[]') } } catch (e) { /* ignore */ }
    }

    function pruneActiveClients(now) {
      for (const [clientId, focus] of activeClients) {
        if (now - focus.at >= ACTIVE_CLIENT_TTL_MS) activeClients.delete(clientId)
      }
    }

    function updateActiveClient(body) {
      const payload = body && typeof body === 'object' ? body : {}
      const clientId = typeof payload.clientId === 'string' && payload.clientId && payload.clientId.length <= 128
        ? payload.clientId
        : null
      const sessionId = typeof payload.sessionId === 'string' && payload.sessionId ? payload.sessionId : null
      const foreground = typeof payload.foreground === 'boolean' ? payload.foreground : true
      const now = Date.now()
      pruneActiveClients(now)
      if (!clientId) {
        legacyActiveSession = sessionId
        return sessionId
      }
      if (sessionId) {
        activeClients.delete(clientId)
        if (activeClients.size >= 128) {
          const oldest = activeClients.keys().next().value
          if (oldest !== undefined) activeClients.delete(oldest)
        }
        activeClients.set(clientId, { sessionId: sessionId, foreground: foreground, at: now })
      } else activeClients.delete(clientId)
      return sessionId
    }

    function snapshotFocus(sessionId) {
      pruneActiveClients(Date.now())
      let foreground = !!(sessionId && legacyActiveSession === sessionId)
      if (sessionId) {
        for (const focus of activeClients.values()) {
          if (focus.foreground && focus.sessionId === sessionId) { foreground = true; break }
        }
      }
      return { foreground: foreground, running: !!(sessionId && streamingSessions.has(sessionId)) }
    }

    function clearStreamingSession(sessionId) {
      const focus = snapshotFocus(sessionId)
      if (sessionId) streamingSessions.delete(sessionId)
      return focus
    }

    function sendJson(res, code, obj) {
      try {
        const body = JSON.stringify(Array.isArray(obj.items) ? { ...obj, streamId: runtime.streamId } : obj)
        res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) })
        res.end(body)
      } catch (e) { /* ignore */ }
    }
    function readJson(req) {
      return new Promise((resolve) => {
        let data = ''
        req.on('data', (c) => {
          data += c
          if (data.length > 65536) { req.destroy(); resolve(null) }
        })
        req.on('end', () => { try { resolve(JSON.parse(data || '{}')) } catch (e) { resolve(null) } })
        req.on('error', () => resolve(null))
      })
    }

    /** 把一条通知放进长轮询队列并唤醒所有挂起的等待者（页面随即渲染）。 */
    function enqueueVisible(item) {
      queue.push(item)
      if (queue.length > MAX_QUEUE) queue.shift()
      while (waiters.length) {
        const w = waiters.shift()
        try { if (w.dispose) w.dispose() } catch (e) { /* ignore */ }
        try { w.resolve({ items: [item], seq: seq }) } catch (e) { /* ignore */ }
      }
    }

    /** 入队一条通知（已按配置过滤），并唤醒所有挂起的长轮询等待者。 */
    function notify(category, sessionId, title, body, focusAtEvent, sessionTarget) {
      if (disposed || !config.enabled) return
      const level = config.categories[category]
      if (!level || level === 'off') return
      const focus = focusAtEvent || snapshotFocus(sessionId)
      const suppressForStreaming = focus.foreground && focus.running
      if (config.onlyOtherSessions && focus.foreground && !suppressForStreaming) return
      const now = Date.now()
      const key = category + '|' + (sessionId || '')
      const g = groupBuf.get(key)
      let replaceSeq = null
      let groupCount = 1
      if (g && now - g.at < GROUP_WINDOW_MS) {
        replaceSeq = g.seq
        groupCount = g.count + 1
        g.at = now
        g.count = groupCount
      }
      const item = {
        seq: ++seq,
        category: category,
        sessionId: sessionId || null,
        ...(sessionTarget ? { sessionTarget } : {}),
        title: String(title || '通知').slice(0, 120),
        body: String(body || '').slice(0, 4000),
        replaceSeq: replaceSeq,
        groupCount: groupCount,
        delivery: 'system',
      }
      if (!replaceSeq) groupBuf.set(key, { seq: item.seq, at: now, count: 1 })
      else if (groupBuf.size > 200) {
        for (const [k, v] of groupBuf) if (now - v.at > GROUP_WINDOW_MS) groupBuf.delete(k)
      }
      recordHistory(item)
      if (suppressForStreaming) return
      enqueueVisible(item)
    }

    async function readTitle(sessionId) {
      if (!sessionId || disposed) return undefined
      if (titleCache.has(sessionId)) return titleCache.get(sessionId)
      const sessionQuery = ctx.get('sessionQuery')
      if (!sessionQuery || typeof sessionQuery.readTitle !== 'function') return undefined
      try {
        const snap = await sessionQuery.readTitle(sessionId)
        const t = snap && typeof snap.title === 'string' ? snap.title : undefined
        if (t) titleCache.set(sessionId, t)
        return t
      } catch (e) {
        return undefined
      }
    }

    function safeMessage(err) {
      if (err == null) return '未知错误'
      if (typeof err === 'string') return err
      if (err instanceof Error) return err.message || '未知错误'
      try { return String(err) } catch (e) { return '未知错误' }
    }

    const SUMMARY_MAX_CHARS = 4000
    const SUMMARY_READ_TIMEOUT_MS = 1000

    function messageText(message) {
      if (!message || message.role !== 'assistant' || !Array.isArray(message.content)) return ''
      return message.content
        .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text)
        .join('')
        .trim()
    }

    function excerptText(text) {
      const value = typeof text === 'string' ? text.trim() : ''
      return value ? value.slice(-SUMMARY_MAX_CHARS) : ''
    }

    function hasToolCall(message) {
      if (Array.isArray(message && message.tool_calls) && message.tool_calls.length) return true
      return !!(message && Array.isArray(message.content) && message.content.some((block) => block && (block.type === 'tool-call' || block.type === 'tool_call')))
    }

    function latestAssistantText(messages) {
      if (!Array.isArray(messages)) return ''
      let lastUser = -1
      for (let i = 0; i < messages.length; i += 1) {
        if (messages[i] && messages[i].role === 'user') lastUser = i
      }
      for (let i = messages.length - 1; i > lastUser; i -= 1) {
        const message = messages[i]
        if (!message || message.role !== 'assistant') continue
        if (hasToolCall(message)) return ''
        return excerptText(messageText(message))
      }
      return ''
    }

    async function readSummary(sessionId) {
      if (!sessionId || disposed || !config.showSummary) return ''
      try {
        const sessions = ctx.get('sessions')
        const session = sessions && typeof sessions.get === 'function' ? sessions.get(sessionId) : undefined
        if (session && typeof session.deriveMessages === 'function') {
          const messages = await Promise.resolve(session.deriveMessages())
          const text = latestAssistantText(messages)
          if (text) return text
        }
      } catch (e) { /* fall through to the read-only surface API */ }
      try {
        const sessionQuery = ctx.get('sessionQuery')
        if (!sessionQuery || typeof sessionQuery.readSurface !== 'function') return ''
        const snap = await sessionQuery.readSurface(sessionId)
        const events = snap && Array.isArray(snap.events) ? snap.events : []
        const messages = events.map((event) => {
          if (!event) return null
          if (event.type === 'user/message') return event.data
          if (event.type === 'assistant/message') return event.data && event.data.message
          return null
        })
        return latestAssistantText(messages)
      } catch (e) { /* summary is optional; retain the generic notification */ }
      return ''
    }

    function boundedRead(fn, fallback) {
      return new Promise((resolve) => {
        let settled = false
        const finish = (value) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolve(value)
        }
        const timer = setTimeout(() => finish(fallback), SUMMARY_READ_TIMEOUT_MS)
        Promise.resolve().then(fn).then(finish, () => finish(fallback))
      })
    }

    function appendSummary(body, summary) {
      const base = String(body || '').slice(0, SUMMARY_MAX_CHARS)
      const extra = excerptText(summary)
      if (!extra) return base
      const separator = base ? '\n\n' : ''
      const available = Math.max(0, SUMMARY_MAX_CHARS - base.length - separator.length)
      return base + separator + (available > 0 ? extra.slice(-available) : '')
    }

    // Pending intents contain plain data so a replacement can finish an event
    // already received by its predecessor without retaining old code callbacks.
    function finishPending(intent, makeTitle = () => intent.title, makeBody = () => intent.body) {
      const titleRead = boundedRead(() => readTitle(intent.sessionId), undefined)
      const summaryRead = intent.includeSummary && config.showSummary
        ? boundedRead(() => readSummary(intent.sessionId), '') : Promise.resolve('')
      Promise.all([titleRead, summaryRead]).then(([title, summary]) => {
        if (disposed) return
        const index = runtime.pending.indexOf(intent)
        if (index < 0) return
        const body = intent.includeSummary && config.showSummary ? appendSummary(makeBody(title), summary) : makeBody(title)
        runtime.pending.splice(index, 1)
        notify(intent.category, intent.sessionId, makeTitle(title), body, intent.focus, intent.sessionTarget)
      }).catch(() => { /* leave the plain intent for a later replacement */ })
    }

    function enqueueAfterTitle(category, sessionId, makeTitle, makeBody, focusAtEvent, includeSummary, sessionTarget) {
      if (disposed) return
      const intent = { category, sessionId: sessionId || null, title: makeTitle(), body: makeBody(), focus: focusAtEvent || snapshotFocus(sessionId), includeSummary: !!includeSummary, ...(sessionTarget ? { sessionTarget } : {}) }
      runtime.pending.push(intent)
      if (runtime.pending.length > MAX_QUEUE) runtime.pending.shift()
      finishPending(intent, makeTitle, makeBody)
    }

    // ---------- HTTP 路由（页面静态 client 的访问面） ----------
    // 关键诊断：webServer 服务不可用时，host 无法响应 client 的 fetch，
    // 表现为「设置页能看到、但测试通知与真实通知都不弹」。这里显式报错并跳过注册。
    if (!ctx.webServer || typeof ctx.webServer.register !== 'function') {
      console.error('[dsh-task-toast] FATAL: ctx.webServer 不可用 —— 无法注册 HTTP 路由，client 长轮询将全部失败（测试通知/任务通知不会弹出）。请确认 dsh 版本是否提供 webServer 服务。')
    } else {
      const safeRegister = (label, spec) => {
        try {
          const handler = spec.handler
          spec.handler = (req, res) => {
            let rejection
            try {
              const connection = ctx.get('connection')
              if (!connection || typeof connection.requestRejection !== 'function') {
                sendJson(res, 503, { ok: false, error: 'access-check-unavailable' })
                return
              }
              rejection = connection.requestRejection(req)
            } catch {
              sendJson(res, 503, { ok: false, error: 'access-check-unavailable' })
              return
            }
            if (rejection === undefined) return handler(req, res)
            if (rejection === 401 || rejection === 403) {
              sendJson(res, rejection, { ok: false })
              return
            }
            sendJson(res, 503, { ok: false, error: 'access-check-unavailable' })
          }
          ctx.effect(() => ctx.webServer.register(spec))
        } catch (e) {
          console.error('[dsh-task-toast] 注册路由失败 ' + label + ':', e && e.message ? e.message : e)
        }
      }

      safeRegister('/state', {
        kind: 'exact',
        path: '/dsh-task-toast/state',
        handler: (req, res) => {
          if (req.method !== 'GET') { sendJson(res, 405, { ok: false }); return }
          sendJson(res, 200, { config: config, streamId: runtime.streamId })
        },
      })

      safeRegister('/config', {
        kind: 'exact',
        path: '/dsh-task-toast/config',
        handler: async (req, res) => {
          if (req.method !== 'POST') { sendJson(res, 405, { ok: false }); return }
          const body = await readJson(req)
          if (disposed) { sendJson(res, 503, { ok: false }); return }
          config = normalizeConfig(body && body.config)
          runtime.config = config
          sendJson(res, 200, { ok: true, config: config })
        },
      })

      safeRegister('/activate', {
        kind: 'exact',
        path: '/dsh-task-toast/activate',
        handler: async (req, res) => {
          if (req.method !== 'POST') { sendJson(res, 405, { ok: false }); return }
          if (!isDesktopActivationRequest(req)) { sendJson(res, 403, { ok: false }); return }
          const result = await activateDesktopWindow()
          sendJson(res, 200, result)
        },
      })

      safeRegister('/active', {
        kind: 'exact',
        path: '/dsh-task-toast/active',
        handler: async (req, res) => {
          if (req.method !== 'POST') { sendJson(res, 405, { ok: false }); return }
          const body = await readJson(req)
          const activeSession = updateActiveClient(body)
          sendJson(res, 200, { ok: true, activeSession: activeSession })
        },
      })

      safeRegister('/test', {
        kind: 'exact',
        path: '/dsh-task-toast/test',
        handler: async (req, res) => {
          if (req.method !== 'POST') { sendJson(res, 405, { ok: false }); return }
          const body = await readJson(req)
          const t = i18n(config)
          const sessionId = body && typeof body.sessionId === 'string' && body.sessionId.length <= 200
            ? body.sessionId || null
            : null
          const item = {
            seq: ++seq,
            category: 'test',
            sessionId: sessionId,
            title: t.testTitle,
            body: sessionId ? t.testBody : t.testNoSession,
            delivery: 'system',
          }
          enqueueVisible(item)
          sendJson(res, 200, { ok: true, mode: 'system', queued: true })
        },
      })

      safeRegister('/poll', {
        kind: 'exact',
        path: '/dsh-task-toast/poll',
        handler: (req, res) => {
          if (req.method !== 'GET') { sendJson(res, 405, { ok: false }); return }
          let since = 0
          try {
            const url = new URL(req.url, 'http://localhost')
            since = Number(url.searchParams.get('since')) || 0
          } catch (e) { /* ignore */ }
          // A fresh Host process starts a new stream; do not wait against a
          // cursor belonging to the previous process.
          try {
            const requestedStream = new URL(req.url, 'http://localhost').searchParams.get('stream')
            if (requestedStream && requestedStream !== runtime.streamId) since = 0
          } catch { /* keep the numeric cursor */ }
          const pending = queue.filter((i) => i.seq > since)
          if (pending.length) {
            sendJson(res, 200, { items: pending, seq: seq })
            return
          }
          if (waiters.length >= MAX_WAITERS || disposed) {
            sendJson(res, 200, { items: [], seq: seq })
            return
          }
          const w = { settled: false, res: res, dispose: null, resolve: null }
          w.resolve = (value) => {
            if (w.settled) return
            w.settled = true
            const idx = waiters.indexOf(w)
            if (idx >= 0) waiters.splice(idx, 1)
            try { if (w.dispose) w.dispose() } catch (e) { /* ignore */ }
            sendJson(w.res, 200, value)
          }
          w.dispose = ctx.timer.timeout(() => {
            w.resolve({ items: [], seq: seq })
          }, WAIT_MS)
          req.on('close', () => {
            w.resolve({ items: [], seq: seq })
          })
          waiters.push(w)
        },
      })

      safeRegister('/version', {
        kind: 'exact',
        path: '/dsh-task-toast/version',
        handler: (req, res) => {
          if (req.method !== 'GET') { sendJson(res, 405, { ok: false }); return }
          sendJson(res, 200, Object.assign({
            ok: true,
            updateProvider: 'dshmarket',
            profile: resolveProfile(),
            repo: REPO,
            mode: 'system',
          }, { local: LOCAL_VERSION, hasUpdate: false }))
        },
      })

      safeRegister('/check-update', {
        kind: 'exact',
        path: '/dsh-task-toast/check-update',
        handler: async (req, res) => {
          if (req.method !== 'POST') { sendJson(res, 405, { ok: false }); return }
          sendJson(res, 410, { ok: false, code: 'market-managed-updates', provider: 'dshmarket' })
        },
      })

      safeRegister('/update', {
        kind: 'exact',
        path: '/dsh-task-toast/update',
        handler: async (req, res) => {
          if (req.method !== 'POST') { sendJson(res, 405, { ok: false }); return }
          sendJson(res, 410, { ok: false, code: 'market-managed-updates', provider: 'dshmarket' })
        },
      })

      // 通知中心：拉取 / 清空历史（持久化于本地文件，重启不丢）
      safeRegister('/history', {
        kind: 'exact',
        path: '/dsh-task-toast/history',
        handler: (req, res) => {
          if (req.method !== 'GET') { sendJson(res, 405, { ok: false }); return }
          sendJson(res, 200, { ok: true, items: loadHistory() })
        },
      })

      safeRegister('/history/clear', {
        kind: 'exact',
        path: '/dsh-task-toast/history/clear',
        handler: (req, res) => {
          if (req.method !== 'POST') { sendJson(res, 405, { ok: false }); return }
          clearHistory()
          sendJson(res, 200, { ok: true })
        },
      })

      console.log('[dsh-task-toast] host 已挂载：11 条 HTTP 路由（/dsh-task-toast/{state,config,activate,active,test,poll,version,check-update,update,history,history/clear}）注册完成。')
    }

    // ---------- 事件源（静态 Host 共享任务通知管线） ----------
    ctx.on('subagent/end', (info) => {
      try {
        const sessionId = info && info.id ? info.id : undefined
        const sessionTarget = info?.local === true
          && typeof info.parentSessionId === 'string' && info.parentSessionId
          && typeof sessionId === 'string' && sessionId
          ? { parentSessionId: info.parentSessionId, childSessionId: sessionId, mode: 'unknown' }
          : undefined
        const stop = info && info.stopReason
        if (stop === 'completed') {
          const focusAtEvent = snapshotFocus(sessionId)
          const t = i18n(config)
          enqueueAfterTitle('task', sessionId, (s) => t.taskDone(s), (s) => t.taskDoneBody(s), focusAtEvent, true, sessionTarget)
        } else if (stop === 'error') {
          const focusAtEvent = snapshotFocus(sessionId)
          const t = i18n(config)
          enqueueAfterTitle('error', sessionId, (s) => t.error(s), (s) => t.errorBody(s), focusAtEvent, false, sessionTarget)
        }
      } catch (e) { console.error(e) }
    })

    ctx.on('workflow/agent-end', (info, agent) => {
      try {
        const childId = agent && agent.childId ? agent.childId : undefined
        const outcome = agent && agent.outcome
        if (outcome === 'completed') {
          const focusAtEvent = snapshotFocus(childId)
          const t = i18n(config)
          enqueueAfterTitle('task', childId, (s) => t.taskDone(s), (s) => t.taskDoneBody(s), focusAtEvent, true)
        } else if (outcome === 'failed') {
          const focusAtEvent = snapshotFocus(childId)
          const t = i18n(config)
          enqueueAfterTitle('error', childId, (s) => t.error(s), (s) => t.errorBody(s), focusAtEvent)
        }
      } catch (e) { console.error(e) }
    })

    ctx.on('agent/status', (payload) => {
      try {
        if (!payload) return
        const sessionId = payload.agent ? payload.agent.id : undefined
        if (sessionId && payload.status === 'running') streamingSessions.add(sessionId)
        else if (payload.status === 'idle') {
          const focusAtEvent = clearStreamingSession(sessionId)
          const t = i18n(config)
          enqueueAfterTitle('task', sessionId, (s) => t.taskDone(s), (s) => t.taskDoneBody(s), focusAtEvent, true)
          return
        }
        if (payload.status !== 'idle') return
      } catch (e) { console.error(e) }
    })

    const jobs = ctx.get('jobs')
    if (jobs && typeof jobs.onJobDone === 'function') {
      ctx.effect(() => jobs.onJobDone((snapshot, owner) => {
        try {
          const sessionId = (snapshot && snapshot.ownerSession) || (owner && owner.id) || undefined
          const label = snapshot && typeof snapshot.label === 'string' ? snapshot.label : '后台任务'
          const status = snapshot && snapshot.status
          const t = i18n(config)
          if (status === 'failed') {
            const focusAtEvent = snapshotFocus(sessionId)
            enqueueAfterTitle('error', sessionId, (s) => t.error(s), () => t.errorBody(label), focusAtEvent)
          } else if (status === 'completed') {
            const focusAtEvent = snapshotFocus(sessionId)
            enqueueAfterTitle('task', sessionId, (s) => t.taskDone(s), () => t.taskDoneBody(label), focusAtEvent)
          }
        } catch (e) { /* ignore */ }
      }))
    }

    ctx.on('agent/error', (payload) => {
      try {
        const sessionId = payload && payload.agent ? payload.agent.id : undefined
        const focusAtEvent = clearStreamingSession(sessionId)
        const t = i18n(config)
        enqueueAfterTitle('error', sessionId, (s) => t.error(s), () => t.errorBody(safeMessage(payload && payload.error)), focusAtEvent)
      } catch (e) { console.error(e) }
    })

    // Resume intents left by an unloaded Host after all routes and listeners exist.
    for (const intent of runtime.pending.slice()) finishPending(intent)

    // 停止 / 更新时：结束所有挂起的长轮询，防止悬空响应
    ctx.effect(() => {
      return () => {
        disposed = true
        runtime.seq = seq
        runtime.config = config
        while (waiters.length) {
          const w = waiters.shift()
          try { if (w.dispose) w.dispose() } catch (e) { /* ignore */ }
          try { w.resolve({ items: [], seq: seq }) } catch (e) { /* ignore */ }
        }
      }
    })
  },
}
