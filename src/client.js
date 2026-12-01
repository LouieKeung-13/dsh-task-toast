// src/client.js
// dsh-task-toast —— Client 半（浏览器页面，动态插件形态）。
//
// 通过 tt/poll 长轮询 Host 通知队列 → 应用内 toast（shell.overlay，四角可选位置）
// + 可选系统通知 → 点击「查看结果」跳转会话或浮层内展开；设置页（settings.section）
// 提供位置 / 语言 / 查看行为 / 分类级别等配置，并同步回 Host。
//
// 作为动态插件使用时，请粘贴构建产物 dynamic/client.body.js（npm run build:dynamic）。
// 本文件使用动态插件环境提供的全局 React / host / styles。
import { POSITIONS, VIEW_BEHAVIORS, LOCALES, LEVELS, SOUND_LEVELS, CATEGORY_KEYS, PRESETS, applyPreset, matchPreset, DEFAULT_CONFIG } from './config.js'
import { createForegroundReporter, openNotificationSession, watchNotificationSelection, createSystemNotificationDelivery, createTaskSoundPlayer, readSoundPreference, saveSoundPreference, requestSystemNotificationPermission, systemNotificationPermission } from './browser-notifications.js'

// ---------- 多语言 UI 文案 ----------
function ui(locale) {
  const zh = {
    settingsTitle: '任务提示',
    settingsHint: '任务完成时，在所选角落弹出提示窗口，可查看结果、稍后处理或忽略。设置仅作用于本机当前安装。',
    enable: '启用任务提示',
    language: '界面语言',
    position: '弹出位置',
    viewBehavior: '「查看结果」行为',
    showSummary: '显示结果摘要',
    onlyOther: '仅推送其他会话（当前正在查看的会话不提示）',
    autoDismiss: '自动消失（秒，0 表示不自动关闭）',
    taskLevel: '任务完成',
    errorLevel: '错误失败',
    levelOff: '关闭',
    levelSystem: '系统通知',
    testBtn: '发送测试通知',
    soundCues: '任务完成音效',
    soundPreview: '试听',
    soundMute: '关闭音效',
    soundUnavailable: '自定义音效未能播放；系统通知可回退到系统声音。请在 DSH 前台试听。',
    systemPermission: '系统通知权限',
    systemAllow: '请求权限',
    systemGranted: '已允许。横幅由系统设置控制。',
    systemDefault: '尚未授权，暂时在 DSH 窗口内显示。',
    systemDenied: '权限被拒绝。请检查应用或浏览器的通知设置。',
    systemUnsupported: '当前环境不支持系统通知，提示显示在 DSH 窗口内。',
    systemFailed: '系统通知调用失败，已改为在 DSH 窗口内提示。',
    systemSubmitted: '已提交系统通知，请确认设备上出现横幅。',
    navigationFailed: '未能打开来源会话。请点击「查看结果」重试，或从会话列表打开。',
    navigationNoSession: '这条测试通知没有来源会话。请先打开一个会话，再进入设置发送测试通知。',
    viewResult: '查看结果',
    later: '稍后',
    dismiss: '忽略',
    copy: '复制结果',
    // ---- 通知中心 ----
    history: '通知历史',
    historyTitle: '通知历史',
    clear: '清空',
    historyEmpty: '暂无历史记录',
    replay: '重播',
    // ---- 配置预设 ----
    preset: '快速预设',
    presetHint: '一键批量设置分类级别，降低逐项配置的负担。',
  }
  const en = {
    settingsTitle: 'Task notifications',
    settingsHint: 'When a task finishes, a prompt appears in the chosen corner. You can view the result, snooze, or dismiss it. Settings apply to this local install only.',
    enable: 'Enable task notifications',
    language: 'UI language',
    position: 'Overlay position',
    viewBehavior: '"View result" behavior',
    showSummary: 'Show result summary',
    onlyOther: 'Only other sessions (suppress the one you are viewing)',
    autoDismiss: 'Auto-dismiss (seconds, 0 = never)',
    taskLevel: 'Task completed',
    errorLevel: 'Error',
    levelOff: 'Off',
    levelSystem: 'System notification',
    testBtn: 'Send test notification',
    soundCues: 'Task completion sound',
    soundPreview: 'Preview',
    soundMute: 'Mute',
    soundUnavailable: 'The custom cue did not play; system notifications can fall back to OS sound. Preview it with DSH in the foreground.',
    systemPermission: 'System notification permission',
    systemAllow: 'Request permission',
    systemGranted: 'Allowed. The OS controls banners.',
    systemDefault: 'Permission pending. Notifications will appear inside DSH.',
    systemDenied: 'Permission denied. Check notification settings for the app or browser.',
    systemUnsupported: 'System notifications are unavailable here. Prompts appear inside the DSH window.',
    systemFailed: 'System notification failed. DSH showed the prompt inside its window.',
    systemSubmitted: 'Submitted to the system. Check this device for a banner.',
    navigationFailed: 'The source conversation could not open. Retry View result or open it from the conversation list.',
    navigationNoSession: 'This test has no source conversation. Open a conversation before sending a test from Settings.',
    viewResult: 'View result',
    later: 'Later',
    dismiss: 'Dismiss',
    copy: 'Copy result',
    // ---- Notification center ----
    history: 'History',
    historyTitle: 'Notification history',
    clear: 'Clear',
    historyEmpty: 'No history yet',
    replay: 'Replay',
    // ---- Presets ----
    preset: 'Quick preset',
    presetHint: 'Batch-set category levels in one tap to avoid configuring each one by hand.',
  }
  return locale === 'en' ? en : zh
}

export default {
  inject: ['slots', 'sessions', 'timer', 'uiWorkspace'],
  async apply(ctx) {
    const state = {
      config: Object.assign({}, DEFAULT_CONFIG, { categories: Object.assign({}, DEFAULT_CONFIG.categories) }),
      toasts: [],
      seq: 0,
      toastCounter: 0,
      systemStatus: null,
      soundFailed: false,
      disposed: false,
      focusedSeq: null, // 键盘焦点所在的 toast（←→/↑↓ 切换，Enter 查看，Esc 忽略）
      seqLocal: 0,     // 本地回放/预览用的递减序号（避免与 Host 的 seq 冲突）
    }
    const listeners = new Set()
    const emitter = {
      subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn) } },
      emit() { const arr = Array.from(listeners); for (const fn of arr) { try { fn() } catch (e) { /* ignore */ } } },
    }
    const snoozeTimers = new Map()
    const taskSound = createTaskSoundPlayer()
    const systemNotifications = createSystemNotificationDelivery()

    const timer = ctx.get('timer')
    const sessions = ctx.get('sessions')
    const slots = ctx.get('slots')
    const uiWorkspace = ctx.get('uiWorkspace')

    async function openSession(id) {
      if (state.disposed) return false
      const opened = await openNotificationSession(id, uiWorkspace, sessions)
      if (!opened) { state.systemStatus = 'navigation-failed'; emitter.emit() }
      return opened
    }

    function dismissToast(id) {
      state.toasts = state.toasts.filter((t) => t.id !== id)
      const tm = snoozeTimers.get(id)
      if (tm) { try { clearTimeout(tm) } catch (e) { /* ignore */ } snoozeTimers.delete(id) }
      emitter.emit()
    }

    function snoozeToast(toast) {
      const id = toast.id
      dismissToast(id)
      if (timer) {
        const tm = timer.timeout(() => {
          snoozeTimers.delete(id)
          if (state.disposed) return
          state.toasts = state.toasts.concat(toast).slice(-8)
          emitter.emit()
          if (toast.category !== 'test' && timer) timer.timeout(() => dismissToast(id), toast.lifetime || 10000)
        }, 60000)
        snoozeTimers.set(id, tm)
      }
    }

    // 相对时间（通知历史列表用）
    function timeAgo(ts) {
      if (!ts) return ''
      const s = Math.max(0, Math.floor((Date.now() - ts) / 1000))
      if (s < 60) return s + 's'
      if (s < 3600) return Math.floor(s / 60) + 'm'
      if (s < 86400) return Math.floor(s / 3600) + 'h'
      return Math.floor(s / 86400) + 'd'
    }

    function addToast(item, lifetime) {
      const base = {
        id: item.seq, ts: ++state.toastCounter, category: item.category,
        title: item.title, body: item.body, sessionId: item.sessionId,
        sessionTarget: item.sessionTarget,
        expanded: !!item.expanded,
        navigationFailed: !!item.navigationFailed, groupCount: item.groupCount || 1,
        lifetime: typeof lifetime === 'number' ? lifetime : (state.config.autoDismissMs || 0),
      }
      // 同会话 / 同分类的突发通知：用 replaceSeq 指向原 toast，原地更新而非新增，避免刷屏
      if (item.replaceSeq != null) {
        const idx = state.toasts.findIndex((t) => t.id === item.replaceSeq)
        if (idx >= 0) {
          const old = state.toasts[idx]
          base.id = old.id
          base.expanded = old.expanded
          base.groupCount = item.groupCount || old.groupCount || 1
          state.toasts = state.toasts.slice()
          state.toasts[idx] = base
          emitter.emit()
          if (base.lifetime > 0 && timer) {
            const tm = snoozeTimers.get(old.id)
            if (tm) { try { clearTimeout(tm) } catch (e) { /* ignore */ } snoozeTimers.delete(old.id) }
            timer.timeout(() => dismissToast(base.id), base.lifetime)
          }
          return
        }
      }
      state.toasts = state.toasts.concat(base).slice(-8)
      emitter.emit()
      if (base.lifetime > 0 && timer) timer.timeout(() => dismissToast(base.id), base.lifetime)
    }

    async function handleItem(item) {
      if (!item || state.disposed) return
      const lifetime = item.category === 'test' ? 10000 : state.config.autoDismissMs || 0
      const level = (state.config.categories || {})[item.category]
      const soundConfig = state.config
      const soundRequested = (item.category === 'task' || item.category === 'test')
        && soundConfig.enabled && soundConfig.soundCues !== 'off'
        && !(item.category === 'task' && soundConfig.categories.task === 'off')
      const soundPlayed = soundRequested && await taskSound.notify(item, soundConfig)
      if (state.disposed) return
      const usesSystemNotification = item.delivery === 'system' || (item.category !== 'test' && !item.delivery && level === 'system')
      if (soundRequested && !soundPlayed && !state.soundFailed) {
        state.soundFailed = true
        emitter.emit()
      } else if (soundPlayed && state.soundFailed) {
        state.soundFailed = false
        emitter.emit()
      }
      if (usesSystemNotification) {
        systemNotifications.deliver(item, {
          onOpen: openSession,
          showSummary: state.config.showSummary,
          silent: !soundRequested || soundPlayed,
          onNavigationFailure: () => { if (!state.disposed) addToast({ ...item, expanded: true, navigationFailed: true }, 0) },
          onFallback: () => { if (!state.disposed) addToast(item, lifetime) },
          onStatus: (status) => { state.systemStatus = status; emitter.emit() },
        })
        return
      }
      if (!soundPlayed && soundConfig.soundCues !== 'off' && !state.soundFailed) { state.soundFailed = true; emitter.emit() }
      if (item.category === 'test' || level !== 'off') addToast(item, lifetime)
    }

    function handleItems(items) {
      for (const item of items) void handleItem(item)
    }

    async function pump() {
      while (!state.disposed) {
        try {
          const res = await host.call('tt/poll', { since: state.seq })
          let items = []
          if (res && Array.isArray(res.items)) items = res.items.filter((i) => i && typeof i.seq === 'number' && i.seq > state.seq)
          if (res && typeof res.seq === 'number') state.seq = res.seq
          if (items.length) handleItems(items)
        } catch (e) {
          console.error('task-toast poll failed', e)
          if (timer) await timer.timeout(1500)
        }
      }
    }

    try {
      const st = await host.call('tt/state', {})
      if (st && st.config) state.config = st.config
    } catch (e) { console.error('task-toast state failed', e) }
    state.config = { ...state.config, soundCues: readSoundPreference(state.config.soundCues ?? 'off') }
    pump()

    ctx.effect(() => {
      const win = globalThis.window
      const unlockSound = () => {
        if (state.config.soundCues !== 'off') void taskSound.unlock()
      }
      win?.addEventListener('pointerdown', unlockSound, true)
      win?.addEventListener('keydown', unlockSound, true)
      return () => {
        state.disposed = true
        systemNotifications.dispose()
        win?.removeEventListener('pointerdown', unlockSound, true)
        win?.removeEventListener('keydown', unlockSound, true)
        taskSound.dispose()
      }
    })

    const reportForeground = createForegroundReporter((report) => host.call('tt/active', report))
    function ActiveReporter() {
      React.useEffect(() => watchNotificationSelection(uiWorkspace, reportForeground), [])
      return null
    }

    function ToastStack() {
      const [items, setItems] = React.useState([])
      const [histOpen, setHistOpen] = React.useState(false)
      const [history, setHistory] = React.useState([])
      React.useEffect(() => emitter.subscribe(() => setItems(state.toasts)), [])
      const cfg = state.config
      const t = ui(cfg.locale)
      const themeClass = cfg.theme === 'light' ? ' dsh-tt-theme-light' : cfg.theme === 'dark' ? ' dsh-tt-theme-dark' : ''

      function loadHistory() { host.call('tt/history', {}).then((r) => { if (r && Array.isArray(r.items)) setHistory(r.items) }).catch(() => {}) }
      function toggleHistory() { const next = !histOpen; setHistOpen(next); if (next) loadHistory() }
      function clearHistory() { host.call('tt/history/clear', {}).then(() => setHistory([])).catch(() => {}) }
      function replayHist(h) {
        state.seqLocal -= 1
        addToast({ seq: state.seqLocal, category: h.category, sessionId: h.sessionId, sessionTarget: h.sessionTarget, title: h.title, body: h.body, groupCount: 1 }, 10000)
      }
      async function doView(toast) {
        const canNav = cfg.viewBehavior === 'navigate' && !!toast.sessionId
        if (canNav) {
          if (await openSession(toast.sessionTarget || toast.sessionId)) dismissToast(toast.id)
          else {
            const failed = state.toasts.find((entry) => entry.id === toast.id)
            if (failed) { failed.expanded = true; failed.navigationFailed = true; emitter.emit() }
          }
        }
        else { const idx = state.toasts.findIndex((t2) => t2.id === toast.id); if (idx >= 0) { state.toasts[idx] = Object.assign({}, state.toasts[idx], { expanded: !state.toasts[idx].expanded }); emitter.emit() } }
      }

      // 键盘可达性：←→/↑↓ 在 toast 间移动焦点，Enter 查看，Esc 忽略（输入框聚焦时让位给原生输入）
      React.useEffect(() => {
        function onKey(e) {
          const el = (typeof document !== 'undefined') ? document.activeElement : null
          if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
          const toasts = state.toasts
          if (!toasts.length) return
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            let idx = toasts.findIndex((t2) => t2.id === state.focusedSeq)
            if (idx < 0) idx = toasts.length - 1
            else idx = (e.key === 'ArrowUp' || e.key === 'ArrowLeft')
              ? (idx - 1 + toasts.length) % toasts.length
              : (idx + 1) % toasts.length
            state.focusedSeq = toasts[idx].id
            emitter.emit()
          } else if (e.key === 'Enter') {
            const tt = toasts.find((x) => x.id === state.focusedSeq) || toasts[toasts.length - 1]
            if (tt) { e.preventDefault(); doView(tt) }
          } else if (e.key === 'Escape') {
            const tt = toasts.find((x) => x.id === state.focusedSeq) || toasts[toasts.length - 1]
            if (tt) { e.preventDefault(); dismissToast(tt.id); if (state.focusedSeq === tt.id) state.focusedSeq = null; emitter.emit() }
          }
        }
        if (typeof document !== 'undefined') document.addEventListener('keydown', onKey)
        return () => { if (typeof document !== 'undefined') document.removeEventListener('keydown', onKey) }
      }, [])

      function renderToast(toast) {
        const canNavigate = cfg.viewBehavior === 'navigate' && !!toast.sessionId
        const onView = () => doView(toast)
        const bodyClass = 'dsh-tt-body' + (toast.expanded ? ' dsh-tt-body--expanded' : '')
        const focused = state.focusedSeq === toast.id
        const focusStyle = focused ? { outline: '2px solid #0a84ff', outlineOffset: '2px' } : null
        const children = [
          React.createElement('div', { key: 'title', className: 'dsh-tt-title' },
            toast.title || '',
            toast.groupCount > 1 ? React.createElement('span', { key: 'g', className: 'dsh-tt-group-badge' }, '×' + toast.groupCount) : null
          ),
          (cfg.showSummary || toast.category === 'test') ? React.createElement('div', { key: 'body', className: bodyClass }, toast.body || '') : null,
          toast.navigationFailed ? React.createElement('div', { key: 'navigation-error', role: 'alert', style: { color: 'var(--dsw-alias-state-error-primary, #c62828)', fontSize: '12px', overflowWrap: 'anywhere' } }, t.navigationFailed + (toast.sessionId ? ' · ' + toast.sessionId : '')) : null,
          toast.expanded ? React.createElement('button', {
            key: 'copy', className: 'dsh-tt-btn dsh-tt-btn--primary', style: { flex: 'none', marginTop: '2px' },
            onClick: (e) => { e.stopPropagation(); try { if (navigator && navigator.clipboard) navigator.clipboard.writeText(toast.body || '') } catch (err) { /* ignore */ } },
          }, t.copy) : null,
          React.createElement('div', { key: 'actions', className: 'dsh-tt-actions' },
            React.createElement('button', { key: 'view', className: 'dsh-tt-btn dsh-tt-btn--primary', onClick: onView }, t.viewResult),
            React.createElement('button', { key: 'later', className: 'dsh-tt-btn', onClick: () => snoozeToast(toast) }, t.later),
            React.createElement('button', { key: 'dismiss', className: 'dsh-tt-btn', onClick: () => dismissToast(toast.id) }, t.dismiss)
          ),
        ].filter(Boolean)
        return React.createElement('div', {
          key: String(toast.id),
          className: 'dsh-tt-toast dsh-tt-' + String(toast.category || 'x'),
          style: focusStyle,
          title: toast.sessionId ? t.viewResult + ' · ' + toast.sessionId : '',
        }, children)
      }

      // 常驻铃铛（通知中心入口，随时可回看历史）
      const bellBtn = React.createElement('button', {
        key: 'bell', className: 'dsh-tt-bell', onClick: toggleHistory, title: t.history,
      }, [
        React.createElement('svg', { key: 'i', viewBox: '0 0 24 24', width: '18', height: '18', fill: 'currentColor' },
          React.createElement('path', { d: 'M12 2a6 6 0 0 0-6 6v3.586l-1.707 1.707A1 1 0 0 0 5 15h14a1 1 0 0 0 .707-1.707L18 11.586V8a6 6 0 0 0-6-6zm0 20a3 3 0 0 0 3-3H9a3 3 0 0 0 3 3z' })),
        history.length ? React.createElement('span', { key: 'b', className: 'dsh-tt-bell-badge' }, String(history.length > 99 ? '99+' : history.length)) : null,
      ])

      const histPanel = histOpen ? React.createElement('div', { key: 'hist', className: 'dsh-tt-hist' },
        React.createElement('div', { key: 'h', className: 'dsh-tt-hist-head' },
          React.createElement('span', null, t.historyTitle),
          React.createElement('button', { key: 'c', className: 'dsh-tt-btn', style: { flex: 'none', fontSize: '11px', padding: '3px 8px' }, onClick: clearHistory }, t.clear)
        ),
        history.length === 0
          ? React.createElement('div', { key: 'e', className: 'dsh-tt-hist-empty' }, t.historyEmpty)
          : React.createElement('div', { key: 'l', className: 'dsh-tt-hist-list' },
            history.map((h) => React.createElement('div', { key: 'hi' + h.seq, className: 'dsh-tt-hist-item' },
              React.createElement('div', { key: 't', className: 'dsh-tt-hist-title' }, h.title || ''),
              React.createElement('div', { key: 'b', className: 'dsh-tt-hist-body' }, (h.body || '').slice(0, 80)),
              React.createElement('div', { key: 'm', className: 'dsh-tt-hist-meta' },
                React.createElement('span', null, timeAgo(h.ts)),
                h.sessionId ? React.createElement('button', { key: 'v', className: 'dsh-tt-btn', style: { flex: 'none', fontSize: '11px', padding: '2px 8px' }, onClick: () => openSession(h.sessionTarget || h.sessionId) }, t.viewResult) : null,
                React.createElement('button', { key: 'r', className: 'dsh-tt-btn', style: { flex: 'none', fontSize: '11px', padding: '2px 8px' }, onClick: () => replayHist(h) }, t.replay)
              )
            ))
          )
      ) : null

      const children = [bellBtn]
      if (histPanel) children.push(histPanel)
      for (const toast of items) children.push(renderToast(toast))
      return React.createElement('div', { className: 'dsh-tt-host dsh-tt-host--' + cfg.position + themeClass }, children)
    }

    function SettingsPage() {
      const [cfg, setCfg] = React.useState(state.config)
      const [soundFailed, setSoundFailed] = React.useState(false)
      const t = ui(cfg.locale)
      const [permission, setPermission] = React.useState(systemNotificationPermission)
      const [, rerenderSystem] = React.useState(0)
      const messageKeys = { granted: 'systemGranted', default: 'systemDefault', denied: 'systemDenied', unsupported: 'systemUnsupported', failed: 'systemFailed', submitted: 'systemSubmitted', 'navigation-failed': 'navigationFailed', 'no-session': 'navigationNoSession', 'sound-unavailable': 'soundUnavailable' }
      const refreshPermission = () => setPermission(systemNotificationPermission())
      React.useEffect(() => {
        const unsubscribe = emitter.subscribe(() => { refreshPermission(); rerenderSystem((n) => n + 1) })
        globalThis.window?.addEventListener('focus', refreshPermission)
        return () => { unsubscribe(); globalThis.window?.removeEventListener('focus', refreshPermission) }
      }, [])
      const permissionRow = selectRow(t.systemPermission,
        t[messageKeys[permission === 'granted' ? state.systemStatus || permission : permission]],
        permission === 'default' ? React.createElement('button', {
          className: 'dsh-tt-btn-lg dsh-tt-btn-lg--ghost',
          onClick: () => { void requestSystemNotificationPermission().then((next) => { state.systemStatus = null; setPermission(next) }) },
        }, t.systemAllow) : null)
      function update(patch) {
        const next = Object.assign({}, cfg, { categories: Object.assign({}, cfg.categories) })
        if (patch.enabled !== undefined) next.enabled = patch.enabled
        if (patch.locale !== undefined) next.locale = patch.locale
        if (patch.position !== undefined) next.position = patch.position
        if (patch.viewBehavior !== undefined) next.viewBehavior = patch.viewBehavior
        if (patch.showSummary !== undefined) next.showSummary = patch.showSummary
        if (patch.onlyOtherSessions !== undefined) next.onlyOtherSessions = patch.onlyOtherSessions
        if (patch.autoDismissMs !== undefined) next.autoDismissMs = patch.autoDismissMs
        if (patch.soundCues !== undefined) next.soundCues = patch.soundCues
        if (patch.category) next.categories[patch.category] = patch.level
        if (patch.preset) {
          const pc = applyPreset(patch.preset)
          for (const k of CATEGORY_KEYS) next.categories[k] = pc[k]
        }
        state.config = next
        setCfg(next)
        host.call('tt/config', { config: next }).catch(() => { /* ignore */ })
      }
      function selectRow(label, desc, control) {
        return React.createElement('div', { key: label, className: 'dsh-tt-row' },
          React.createElement('div', { className: 'dsh-tt-row-text' },
            React.createElement('div', { className: 'dsh-tt-row-label' }, label),
            desc ? React.createElement('div', { className: 'dsh-tt-row-desc' }, desc) : null
          ),
          control
        )
      }
      const posOpts = POSITIONS.map((p) => React.createElement('option', { key: p.id, value: p.id }, cfg.locale === 'en' ? p.en : p.zh))
      const langOpts = LOCALES.map((l) => React.createElement('option', { key: l.id, value: l.id }, cfg.locale === 'en' ? l.en : l.zh))
      const vbOpts = VIEW_BEHAVIORS.map((b) => React.createElement('option', { key: b.id, value: b.id }, cfg.locale === 'en' ? b.en : b.zh))
      const levelOpts = LEVELS.map((l) => React.createElement('option', { key: l.id, value: l.id }, cfg.locale === 'en' ? l.en : l.zh))
      const soundRow = selectRow(t.soundCues, soundFailed || state.soundFailed ? t.soundUnavailable : null,
        React.createElement('div', { className: 'dsh-tt-actions-row', style: { flexWrap: 'wrap', justifyContent: 'flex-end' } },
          React.createElement('select', {
            className: 'dsh-tt-select',
            'aria-label': t.soundCues,
            value: cfg.soundCues,
            onChange: (event) => {
              const soundCues = event.target.value
              setSoundFailed(false)
              if (soundCues !== 'off') {
                 void taskSound.preview(soundCues, () => state.config.soundCues === soundCues && !state.disposed)
                   .then((played) => { if (!state.disposed && state.config.soundCues === soundCues) { state.soundFailed = !played; setSoundFailed(!played); emitter.emit() } })
               }
              saveSoundPreference(soundCues)
              update({ soundCues })
            },
          }, SOUND_LEVELS.map((level) => React.createElement('option', { key: level.id, value: level.id }, cfg.locale === 'en' ? level.en : level.zh))),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-tt-btn-lg dsh-tt-btn-lg--ghost',
            disabled: cfg.soundCues === 'off',
            onClick: async () => {
              const selected = cfg.soundCues
              const isCurrent = () => state.config.soundCues === selected && !state.disposed
              const played = await taskSound.preview(selected, isCurrent)
              if (isCurrent()) { state.soundFailed = !played; setSoundFailed(!played); emitter.emit() }
            },
          }, t.soundPreview),
          React.createElement('button', {
            type: 'button',
            className: 'dsh-tt-btn-lg dsh-tt-btn-lg--ghost',
            disabled: cfg.soundCues === 'off',
            onClick: () => {
              setSoundFailed(false)
              saveSoundPreference('off')
              update({ soundCues: 'off' })
            },
          }, t.soundMute)))
      const presetOpts = PRESETS.map((p) => React.createElement('option', { key: p.id, value: p.id }, cfg.locale === 'en' ? p.en : p.zh))
      return React.createElement('div', { className: 'dsh-tt-settings' },
        React.createElement('h3', { className: 'dsh-tt-section-title' }, t.settingsTitle),
        React.createElement('p', { className: 'dsh-tt-hint' }, t.settingsHint),
        React.createElement('label', { className: 'dsh-tt-check' },
          React.createElement('input', { type: 'checkbox', checked: !!cfg.enabled, onChange: (e) => update({ enabled: e.target.checked }) }), ' ' + t.enable
        ),
        selectRow(t.language, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.locale, onChange: (e) => update({ locale: e.target.value }) }, langOpts)),
        selectRow(t.position, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.position, onChange: (e) => update({ position: e.target.value }) }, posOpts)),
        selectRow(t.viewBehavior, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.viewBehavior, onChange: (e) => update({ viewBehavior: e.target.value }) }, vbOpts)),
        selectRow(t.taskLevel, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.categories.task, onChange: (e) => update({ category: 'task', level: e.target.value }) }, levelOpts)),
        selectRow(t.errorLevel, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.categories.error, onChange: (e) => update({ category: 'error', level: e.target.value }) }, levelOpts)),
        Object.values(cfg.categories).includes('system') ? permissionRow : null,
        soundRow,
        selectRow(t.preset, t.presetHint, React.createElement('select', { className: 'dsh-tt-select', value: matchPreset(cfg.categories) || '', onChange: (e) => { if (e.target.value) update({ preset: e.target.value }) } }, [React.createElement('option', { key: '', value: '' }, cfg.locale === 'en' ? '— custom —' : '— 自定义 —')].concat(presetOpts))),
        React.createElement('label', { className: 'dsh-tt-check' },
          React.createElement('input', { type: 'checkbox', checked: !!cfg.showSummary, onChange: (e) => update({ showSummary: e.target.checked }) }), ' ' + t.showSummary
        ),
        React.createElement('label', { className: 'dsh-tt-check' },
          React.createElement('input', { type: 'checkbox', checked: !!cfg.onlyOtherSessions, onChange: (e) => update({ onlyOtherSessions: e.target.checked }) }), ' ' + t.onlyOther
        ),
        selectRow(t.autoDismiss, null, React.createElement('input', { className: 'dsh-tt-input', type: 'number', min: '0', step: '1', value: String(cfg.autoDismissMs), style: { width: '90px' }, onChange: (e) => { const v = parseInt(e.target.value, 10); update({ autoDismissMs: isNaN(v) ? 0 : v }) } })),
        React.createElement('div', { className: 'dsh-tt-actions-row' },
          React.createElement('button', { className: 'dsh-tt-btn-lg', onClick: () => {
            const sessionId = uiWorkspace?.selection?.getSnapshot()?.sessionId || null
            host.call('tt/test', { sessionId }).catch(() => { /* ignore */ })
          } }, t.testBtn)
        )
      )
    }

    if (slots) {
      slots.inject('shell.overlay', () => slots.register(
        { name: 'shell.overlay', id: 'task-toast-overlay', order: 2000, label: '任务提示气泡' },
        (props) => React.createElement(React.Fragment, null,
          React.createElement(ActiveReporter, props),
          React.createElement(ToastStack, null)
        )
      ))
      slots.inject('settings.section', () => slots.register(
        { name: 'settings.section', id: 'task-notifications', order: 30, label: '任务提示' },
        () => React.createElement(SettingsPage, null)
      ))
    }

    styles.insert(`
.dsh-tt-host { position: fixed; z-index: 9999; display: flex; flex-direction: column; gap: 10px; width: 340px; max-width: calc(100vw - 24px); pointer-events: none; }
.dsh-tt-host--top-left { top: 16px; left: 16px; }
.dsh-tt-host--top-right { top: 16px; right: 16px; }
.dsh-tt-host--bottom-left { bottom: 16px; left: 16px; }
.dsh-tt-host--bottom-right { bottom: 16px; right: 16px; }
.dsh-tt-toast { position: relative; pointer-events: auto; display: flex; flex-direction: column; gap: 6px; padding: 12px 56px 12px 14px; border-radius: 12px; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l1); box-shadow: 0 8px 28px rgba(0,0,0,0.22); color: var(--dsw-alias-label-primary); animation: dsh-tt-in 0.22s ease-out; }
@keyframes dsh-tt-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.dsh-tt-toast:hover { border-color: var(--dsw-alias-border-l2); }
.dsh-tt-task { border-left: 3px solid var(--dsw-alias-state-success-primary); }
.dsh-tt-error { border-left: 3px solid var(--dsw-alias-state-error-primary); }
.dsh-tt-test { border-left: 3px solid var(--dsw-alias-brand-primary); }
.dsh-tt-title { font-weight: 600; font-size: 13px; line-height: 1.35; }
.dsh-tt-body { font-size: 12px; color: var(--dsw-alias-label-secondary); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-all; }
.dsh-tt-body--expanded { -webkit-line-clamp: unset; max-height: 240px; overflow: auto; white-space: pre-wrap; }
.dsh-tt-actions { display: flex; gap: 8px; margin-top: 2px; }
.dsh-tt-btn { flex: 1; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; padding: 5px 8px; font-size: 12px; cursor: pointer; }
.dsh-tt-btn:hover { border-color: var(--dsw-alias-border-l2); }
.dsh-tt-btn--primary { background: var(--dsw-alias-brand-primary); color: #fff; border-color: transparent; }
.dsh-tt-close { position: absolute; top: 6px; right: 8px; background: none; border: none; color: var(--dsw-alias-label-secondary); cursor: pointer; font-size: 16px; line-height: 1; padding: 2px 4px; }
.dsh-tt-close:hover { color: var(--dsw-alias-label-primary); }
.dsh-tt-settings { display: flex; flex-direction: column; gap: 12px; padding: 4px 2px; }
.dsh-tt-section-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.dsh-tt-hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dsh-tt-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); }
.dsh-tt-row-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dsh-tt-row-label { font-size: 13px; color: var(--dsw-alias-label-primary); }
.dsh-tt-row-desc { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-tt-select, .dsh-tt-input { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; padding: 4px 6px; font-size: 12px; max-width: 180px; }
.dsh-tt-check { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--dsw-alias-label-primary); cursor: pointer; }
.dsh-tt-actions-row { display: flex; gap: 8px; }
.dsh-tt-btn-lg { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; padding: 6px 12px; font-size: 12px; cursor: pointer; }
.dsh-tt-btn-lg:hover { border-color: var(--dsw-alias-border-l2); }
.dsh-tt-group-badge { display: inline-block; margin-left: 6px; padding: 0 6px; border-radius: 8px; background: var(--dsw-alias-bg-layer-3, rgba(120,120,128,0.2)); font-size: 11px; font-weight: 600; }
.dsh-tt-bell { pointer-events: auto; align-self: flex-end; display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l1); box-shadow: 0 4px 16px rgba(0,0,0,0.18); color: var(--dsw-alias-label-primary); cursor: pointer; position: relative; }
.dsh-tt-bell:hover { border-color: var(--dsw-alias-border-l2); }
.dsh-tt-bell-badge { position: absolute; top: -4px; right: -4px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: #FF453A; color: #fff; font-size: 10px; line-height: 16px; text-align: center; font-weight: 600; }
.dsh-tt-hist { pointer-events: auto; width: 100%; max-height: 320px; overflow: auto; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; box-shadow: 0 10px 40px rgba(0,0,0,0.18); color: var(--dsw-alias-label-primary); padding: 8px; display: flex; flex-direction: column; gap: 6px; box-sizing: border-box; }
.dsh-tt-hist-head { display: flex; align-items: center; justify-content: space-between; font-weight: 600; font-size: 13px; }
.dsh-tt-hist-empty { font-size: 12px; opacity: 0.6; padding: 8px 4px; }
.dsh-tt-hist-list { display: flex; flex-direction: column; gap: 6px; }
.dsh-tt-hist-item { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; }
.dsh-tt-hist-title { font-size: 12.5px; font-weight: 600; }
.dsh-tt-hist-body { font-size: 11.5px; opacity: 0.7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-tt-hist-meta { display: flex; align-items: center; gap: 8px; font-size: 11px; opacity: 0.6; }
.dsh-tt-hist-meta .dsh-tt-btn { flex: none; }
`)
  },
}
