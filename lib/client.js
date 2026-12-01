window.__ModuleLoader__.load({
  id: "dsh-task-toast",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    // src/static/client.js —— 静态 client 模块源码（CommonJS factory 主体）。
    //
    // 构建：scripts/build-static.mjs 会在本文件顶部注入 src/config.js 的内联常量
    // （POSITIONS / VIEW_BEHAVIORS / LOCALES / CATEGORIES / LEVELS / *IDS /
    //  DEFAULT_CONFIG / sanitizeLevel / normalizeConfig / cloneDefaultConfig），
    // 并包装成 window.__ModuleLoader__.load({ id: 'dsh-task-toast', factory }) 的 bundle。
    //
    // 与动态版（src/client.js）的差异：
    //   · React 来自 require('react')（__ModuleLoader__ seed 词），非全局内置；
    //   · 与 Host 的通信从 harness RPC 改为同源 fetch（静态 Host 的 webServer 路由）；
    //   · 样式从 styles.insert 改为 document 注入（带 data-plugin-css 防重）。
    const React = require('react')

    // src/config.js
    // dsh-task-toast —— 共享配置与纯函数（位置 / 语言 / 查看行为 / 分类级别 / 默认值 / 配置归一化）。
    //
    // ⚠️ 构建说明：build-static.mjs 会把本文件内容内联进 lib/client.js（去掉 export 关键字，
    // 转为顶层 const/function）；build-dynamic.mjs 也会内联进 dynamic/*.body.js。
    // 因此这里只能包含无任何运行时依赖的常量与函数（不能 import 其他模块、不能引用
    // ctx / React / host 等宿主符号）。

    /** 插件版本（与 package.json 保持同步；Host 侧会优先读真实 package.json）。 */
    const VERSION = '1.0.4'

    /** 上游仓库 owner/repo —— 更新检查与更新命令都基于它。 */
    const REPO = 'LouieKeung-13/dsh-task-toast'

    /** dsh 安装源（更新命令用）。 */
    const INSTALL_SOURCE = 'github:' + REPO

    /** 浮层弹出位置（四角可选）。 */
    const POSITIONS = [
      { id: 'top-left', zh: '左上角', en: 'Top-left' },
      { id: 'top-right', zh: '右上角', en: 'Top-right' },
      { id: 'bottom-left', zh: '左下角', en: 'Bottom-left' },
      { id: 'bottom-right', zh: '右下角', en: 'Bottom-right' },
    ]
    const POSITION_IDS = POSITIONS.map((p) => p.id)

    /** 「查看结果」点击后的行为。 */
    const VIEW_BEHAVIORS = [
      { id: 'navigate', zh: '跳转到会话', en: 'Navigate to session' },
      { id: 'expand', zh: '浮层内展开内容', en: 'Expand in overlay' },
    ]
    const VIEW_BEHAVIOR_IDS = VIEW_BEHAVIORS.map((b) => b.id)

    /** 界面语言。 */
    const LOCALES = [
      { id: 'zh', zh: '中文（简体）', en: 'Chinese (Simplified)' },
      { id: 'en', zh: '英文', en: 'English' },
    ]
    const LOCALE_IDS = LOCALES.map((l) => l.id)

    /** 浮层主题：auto 跟随系统 / light 浅色 / dark 深色。 */
    const THEMES = [
      { id: 'auto', zh: '跟随系统', en: 'System' },
      { id: 'light', zh: '浅色', en: 'Light' },
      { id: 'dark', zh: '深色', en: 'Dark' },
    ]
    const THEME_IDS = THEMES.map((t) => t.id)

    /** 置顶/卡片落地方式。 */
    const TOPMOST_MODES = [
      { id: 'card', zh: '独立置顶小卡片', en: 'Standalone floating card' },
      { id: 'window', zh: '提升 dsh 窗口', en: 'Raise the dsh window' },
      { id: 'off', zh: '关闭（仅应用内）', en: 'Off (in-app only)' },
    ]
    const TOPMOST_MODE_IDS = TOPMOST_MODES.map((m) => m.id)

    /** 通知分类：task = 任务完成；error = 错误失败；update = 插件自身有新版本。 */
    const CATEGORIES = [
      { id: 'task', zh: '任务完成', en: 'Task completed', def: 'system' },
      { id: 'error', zh: '错误失败', en: 'Error', def: 'off' },
      { id: 'update', zh: '插件更新', en: 'Plugin update', def: 'app' },
    ]
    const CATEGORY_KEYS = CATEGORIES.map((c) => c.id)

    /** 通知级别：off 关闭 / app 应用内提示 / system 操作系统通知。 */
    const LEVELS = [
      { id: 'off', zh: '关闭', en: 'Off' },
      { id: 'app', zh: '应用内提示', en: 'In-app toast' },
      { id: 'system', zh: '系统通知', en: 'System notification' },
    ]
    const LEVEL_IDS = LEVELS.map((l) => l.id)

    /** 通知音效：关闭 / 轻柔 / 清晰。使用 Web Audio 合成，不依赖平台音频文件。 */
    const SOUND_LEVELS = [
      { id: 'off', zh: '关闭音效', en: 'Off' },
      { id: 'soft', zh: '轻柔', en: 'Soft' },
      { id: 'clear', zh: '清晰', en: 'Clear' },
    ]
    const SOUND_LEVEL_IDS = SOUND_LEVELS.map((s) => s.id)

    /** 配置预设：一键批量设置三类通知级别，降低逐项配置的负担。 */
    const PRESETS = [
      { id: 'important', zh: '仅重要', en: 'Important only' },
      { id: 'all', zh: '全部开启', en: 'All on' },
      { id: 'off', zh: '全部关闭', en: 'All off' },
    ]
    const PRESET_IDS = PRESETS.map((p) => p.id)

    /**
     * 按预设 id 计算分类级别映射（仅覆盖已知分类，不影响其它字段）。
     * - important：任务完成 = 系统通知，错误失败 = 应用内提示，插件更新 = 关闭
     * - all：全部开启；任务完成走系统通知，其它类别走应用内提示
     * - off：全部关闭
     */
    function applyPreset(id) {
      if (id === 'all') {
        return { task: 'system', error: 'app', update: 'app' }
      }
      if (id === 'off') {
        return { task: 'off', error: 'off', update: 'off' }
      }
      // important（默认）：任务完成走系统通知，错误保留应用内提示。
      return { task: 'system', error: 'app', update: 'off' }
    }

    /** 判断当前分类配置是否匹配某个预设（用于设置页回显已选预设）。 */
    function matchPreset(cats) {
      if (!cats || typeof cats !== 'object') return ''
      const want = (id) => applyPreset(id)
      for (const id of PRESET_IDS) {
        const p = want(id)
        let same = true
        for (const k of CATEGORY_KEYS) {
          if ((cats[k] || 'off') !== (p[k] || 'off')) { same = false; break }
        }
        if (same) return id
      }
      return ''
    }

    /** 默认配置（与设置页首次打开时一致）。 */
    const DEFAULT_CONFIG = {
      enabled: true,
      locale: 'zh',
      theme: 'auto',
      followAccent: false,
      position: 'bottom-right',
      viewBehavior: 'navigate',
      showSummary: true,
      onlyOtherSessions: true,
      autoDismissMs: 10000,
      soundCues: 'off',
      categories: {
        task: 'system',
        error: 'off',
        update: 'app',
      },
      // ---- 更新检查 ----
      checkUpdate: false,
      updateIntervalHours: 6,
      profile: '',              // 更新命令作用的 dsh profile；留空 = 从插件安装路径自动识别
      // ---- 置顶（跨应用） ----
      // mode = card   ：弹出**独立的无边框小卡片**（WinForms 原生窗口，真·置顶、不抢焦点）
      // mode = window ：把 dsh 主窗口整体抬到所有应用之上（旧行为）
      // mode = off    ：不出现在应用外，只保留应用内浮层
      topmost: {
        mode: 'off',
        enabled: false,         // 兼容字段，等价于 mode !== 'off'
        durationMs: 0,          // 卡片自动消失 / 置顶保持时长（ms），0 = 跟随浮层自动消失时长(autoDismissMs)
        matchTitle: 'DeepSeek', // 按 PID 找不到窗口时的兜底匹配（窗口标题包含）
      },
      accent: '',               // 卡片强调色（#RRGGBB）；空 = 用默认蓝，followAccent 时由页面回传
    }

    /** 生成更新命令（两行，兼容不识别 `&&` 的 shell）。profile 省略时用 web。 */
    function buildUpdateCommand(profile) {
      const p = profile && String(profile).trim() ? String(profile).trim() : 'web'
      return [
        'dsh plugin --profile ' + p + ' remove dsh-task-toast',
        'dsh plugin --profile ' + p + ' add ' + INSTALL_SOURCE,
      ].join('\n')
    }

    /** 语义化版本比较：a > b 返回 1，a < b 返回 -1，相等返回 0（容忍 v 前缀与缺失段）。 */
    function compareVersion(a, b) {
      const pa = String(a == null ? '' : a).replace(/^v/i, '').split('.')
      const pb = String(b == null ? '' : b).replace(/^v/i, '').split('.')
      for (let i = 0; i < 3; i += 1) {
        const na = parseInt(pa[i], 10)
        const nb = parseInt(pb[i], 10)
        const va = isNaN(na) ? 0 : na
        const vb = isNaN(nb) ? 0 : nb
        if (va > vb) return 1
        if (va < vb) return -1
      }
      return 0
    }

    /** 仅接受合法级别，其余一律收敛为 'off'。 */
    function sanitizeLevel(v) {
      return LEVEL_IDS.indexOf(v) >= 0 ? v : 'off'
    }

    /** 归一化置顶呈现方式。 */
    function normalizeTopmost(input) {
      const src = input && typeof input === 'object' ? input : {}
      const d = DEFAULT_CONFIG.topmost
      let mode
      if (TOPMOST_MODE_IDS.indexOf(src.mode) >= 0) mode = src.mode
      else if (src.enabled === false) mode = 'off'
      else mode = d.mode
      return {
        mode: mode,
        enabled: mode !== 'off',
        durationMs:
          typeof src.durationMs === 'number'
            ? Math.max(0, Math.min(120000, src.durationMs | 0))
            : d.durationMs,
        matchTitle:
          typeof src.matchTitle === 'string'
            ? src.matchTitle.slice(0, 60)
            : d.matchTitle,
      }
    }

    /**
     * 把任意输入归一化为完整配置：
     * - 非对象输入按空对象处理；
     * - 显式声明且合法的字段保留，非法的收敛为默认值；
     * - 未声明的分类回退到 DEFAULT_CONFIG 的默认值。
     */
    function normalizeConfig(input) {
      const src = input && typeof input === 'object' ? input : {}
      const cats = {}
      for (const k of CATEGORY_KEYS) {
        const v = src.categories && src.categories[k]
        cats[k] = v === undefined ? DEFAULT_CONFIG.categories[k] : sanitizeLevel(v)
      }
      const legacyTopmost = src.topmost && typeof src.topmost === 'object' ? src.topmost : {}
      if (legacyTopmost.alsoSystemToast === true && legacyTopmost.mode !== 'off' && legacyTopmost.enabled !== false && cats.task === 'app') {
        cats.task = 'system'
      }
      return {
        enabled: src.enabled === undefined ? DEFAULT_CONFIG.enabled : src.enabled !== false,
        locale: LOCALE_IDS.indexOf(src.locale) >= 0 ? src.locale : DEFAULT_CONFIG.locale,
        theme: THEME_IDS.indexOf(src.theme) >= 0 ? src.theme : DEFAULT_CONFIG.theme,
        followAccent: src.followAccent === undefined ? DEFAULT_CONFIG.followAccent : src.followAccent !== false,
        position: POSITION_IDS.indexOf(src.position) >= 0 ? src.position : DEFAULT_CONFIG.position,
        viewBehavior: VIEW_BEHAVIOR_IDS.indexOf(src.viewBehavior) >= 0 ? src.viewBehavior : DEFAULT_CONFIG.viewBehavior,
        showSummary: src.showSummary === undefined ? DEFAULT_CONFIG.showSummary : src.showSummary !== false,
        onlyOtherSessions:
          src.onlyOtherSessions === undefined ? DEFAULT_CONFIG.onlyOtherSessions : src.onlyOtherSessions !== false,
        autoDismissMs:
          typeof src.autoDismissMs === 'number'
            ? Math.max(2000, Math.min(60000, src.autoDismissMs | 0))
            : DEFAULT_CONFIG.autoDismissMs,
        soundCues: SOUND_LEVEL_IDS.indexOf(src.soundCues) >= 0 ? src.soundCues : DEFAULT_CONFIG.soundCues,
        checkUpdate: false,
        updateIntervalHours:
          typeof src.updateIntervalHours === 'number'
            ? Math.max(1, Math.min(72, src.updateIntervalHours | 0))
            : DEFAULT_CONFIG.updateIntervalHours,
        topmost: normalizeTopmost(src.topmost),
        accent: typeof src.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(src.accent.trim())
          ? src.accent.trim()
          : DEFAULT_CONFIG.accent,
        profile: typeof src.profile === 'string' ? src.profile.trim().slice(0, 40) : DEFAULT_CONFIG.profile,
        categories: cats,
      }
    }

    /** 深拷贝一份默认配置（避免共享引用被意外改写）。 */
    function cloneDefaultConfig() {
      return normalizeConfig(DEFAULT_CONFIG)
    }
    // Browser APIs are shared by the desktop renderer and the standalone Web GUI.
    function systemNotificationPermission(NotificationApi = globalThis.Notification) {
      try {
        if (typeof NotificationApi !== 'function') return 'unsupported'
        const permission = NotificationApi.permission
        return permission === 'granted' || permission === 'denied' || permission === 'default'
          ? permission : 'unsupported'
      } catch {
        return 'unsupported'
      }
    }

    const SOUND_PATTERNS = {
      soft: [[660, 0, 0.24, 0.09]],
      clear: [[880, 0, 0.13, 0.13], [1320, 0.10, 0.19, 0.10]],
    }

    const SOUND_PREFERENCE_KEY = 'dsh-task-toast:sound-cues'

    function readSoundPreference(fallback) {
      try {
        const saved = globalThis.localStorage?.getItem(SOUND_PREFERENCE_KEY)
        if (saved === 'off' || saved === 'soft' || saved === 'clear') return saved
      } catch { /* Storage may be disabled by the browser. */ }
      return fallback
    }

    function saveSoundPreference(level) {
      try { globalThis.localStorage?.setItem(SOUND_PREFERENCE_KEY, level) } catch { /* Keep the setting in memory. */ }
    }

    function isTaskSoundItem(item) {
      return item.category === 'task' || item.category === 'test'
    }

    function scheduleTone(context, frequency, start, duration, peak) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(frequency, start)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.018)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
      oscillator.start(start)
      oscillator.stop(start + duration + 0.015)
    }

    function createTaskSoundPlayer(AudioContextApi = globalThis.AudioContext || globalThis.webkitAudioContext) {
      let context
      let disposed = false
      const played = new Set()
      const pending = new Map()

      // Start from an explicit sound-picker/preview gesture. When a background
      // renderer is suspended later, retry resume once before falling back to the OS.
      async function unlock({ create = true, timeoutMs = 350 } = {}) {
        if (disposed || typeof AudioContextApi !== 'function' || (!context && !create)) return false
        try {
          context ??= new AudioContextApi()
          if (context.state !== 'running') {
            let timeout
            try {
              // Invoke resume synchronously during the gesture/notification callback;
              // deferring the call to a microtask can lose transient user activation.
              let resumePromise
              try { resumePromise = context.resume() } catch { return false }
              const resumed = await Promise.race([
                Promise.resolve(resumePromise).then(() => true, () => false),
                new Promise((resolve) => { timeout = setTimeout(() => resolve(false), timeoutMs) }),
              ])
              if (!resumed) return false
            } finally { if (timeout) clearTimeout(timeout) }
          }
          return !disposed && context.state === 'running'
        } catch { return false }
      }

      function play(level) {
        if (level !== 'soft' && level !== 'clear') return false
        if (disposed || context?.state !== 'running') return false
        try {
          const start = context.currentTime + 0.015
          for (const [frequency, delay, duration, peak] of SOUND_PATTERNS[level]) {
            scheduleTone(context, frequency, start + delay, duration, peak)
          }
          return true
        } catch { return false }
      }

      return {
        unlock,
        async preview(level, isCurrent = () => true) {
          if (level !== 'soft' && level !== 'clear') return false
          return await unlock() && isCurrent() && play(level)
        },
        async notify(item, config) {
          if (item.silent || !isTaskSoundItem(item) || !config.enabled || config.soundCues === 'off' || (item.category === 'task' && config.categories.task === 'off')) return false
          const key = item.replaceSeq ?? item.seq
          if (played.has(key)) return true
          if (pending.has(key)) return pending.get(key)
          const operation = (async () => {
            // Background tabs and desktop renderers can suspend Web Audio. Try to
            // resume the already user-unlocked context before falling back to OS audio.
            const resumed = await unlock({ create: false })
            if (!resumed || disposed) return false
            if (!play(config.soundCues)) return false
            played.add(key)
            if (played.size > 200) played.delete(played.values().next().value)
            return true
          })()
          pending.set(key, operation)
          try { return await operation }
          finally { if (pending.get(key) === operation) pending.delete(key) }
        },
        dispose() {
          disposed = true
          context?.close().catch(() => {})
          pending.clear()
          played.clear()
        },
      }
    }

    // Call directly from a click handler. Browsers can reject background permission prompts.
    async function requestSystemNotificationPermission(NotificationApi = globalThis.Notification) {
      const existing = systemNotificationPermission(NotificationApi)
      if (existing !== 'default' || typeof NotificationApi?.requestPermission !== 'function') return existing
      try {
        await NotificationApi.requestPermission()
      } catch {
        return systemNotificationPermission(NotificationApi)
      }
      return systemNotificationPermission(NotificationApi)
    }

    // The Session controller owns data; uiWorkspace owns the visible conversation.
    async function openNotificationSession(target, uiWorkspace, legacySessions) {
      const sessionId = typeof target === 'string' ? target : target?.childSessionId
      if (!sessionId) return false
      try {
        if (typeof uiWorkspace?.openSession === 'function') {
          const result = await uiWorkspace.openSession(target)
          if (result === false) return false
          if (typeof uiWorkspace.selection?.getSnapshot === 'function') return uiWorkspace.selection.getSnapshot()?.sessionId === sessionId
          return true
        }
        if (typeof target === 'string' && typeof legacySessions?.open === 'function') return await legacySessions.open(target) !== false
      } catch { /* Report failure to the caller rather than pretending navigation succeeded. */ }
      return false
    }

    // Keep each click's target across asynchronous window activation. A slower, older
    // activation must never navigate away from a notification clicked more recently.
    function createNotificationSessionOpener(uiWorkspace, legacySessions, activateWindow = async () => ({ ok: true }), isActive = () => true) {
      let latestRequest = 0
      return async (sessionId, { restoreWindow = true } = {}) => {
        if (!isActive()) return false
        const request = ++latestRequest
        let activated = true
        if (restoreWindow) {
          try { activated = (await activateWindow())?.ok !== false }
          catch { activated = false }
        }
        if (!isActive()) return false
        if (request !== latestRequest) return true
        const opened = await openNotificationSession(sessionId, uiWorkspace, legacySessions)
        return activated && opened
      }
    }

    function watchNotificationSelection(uiWorkspace, reportForeground) {
      const selection = uiWorkspace?.selection
      if (typeof selection?.getSnapshot !== 'function' || typeof selection?.subscribe !== 'function') return () => {}
      let current
      let stop = () => {}
      const refresh = () => {
        const next = selection.getSnapshot()?.sessionId || null
        if (current === next) return
        stop()
        current = next
        stop = reportForeground(next)
      }
      const unsubscribe = selection.subscribe(refresh)
      refresh()
      return () => { unsubscribe(); stop() }
    }

    function systemNotificationExcerpt(item, showSummary = true) {
      if (!showSummary) return ''
      const text = String(item.body || '')
        .replace(/\[([^\]]+)\]\([^\r\n)]*\)/g, '$1')
        .replace(/^\s{0,3}#{1,6}\s+/gm, '')
        .replace(/\*\*|__|\x60/g, '')
        .replace(/\s+/g, ' ').trim()
      return text.length > 240 ? text.slice(0, 239) + '…' : text
    }

    const retainedSystemNotifications = new Set()

    // Each mounted Client owns its callbacks. Retire its OS banners on unload so an
    // old notification cannot call services belonging to an unloaded plugin instance.
    function createSystemNotificationDelivery() {
      const notifications = new Set()
      let active = true
      return {
        deliver(item, options) {
          if (!active) return
          return deliverSystemNotification(item, { ...options, isActive: () => active, retainedNotifications: notifications })
        },
        dispose() {
          active = false
          for (const notification of notifications) {
            notification.onclick = notification.onerror = notification.onshow = notification.onclose = null
            try { notification.close() } catch { /* The OS may have removed it already. */ }
          }
          notifications.clear()
        },
      }
    }

    function deliverSystemNotification(item, { onOpen, onFallback, onStatus, onNavigationFailure, showSummary = true, silent = true, NotificationApi = globalThis.Notification, isActive = () => true, retainedNotifications = retainedSystemNotifications }) {
      if (!isActive()) return
      const permission = systemNotificationPermission(NotificationApi)
      if (permission !== 'granted') {
        onStatus(permission)
        onFallback()
        return
      }
      let settled = false
      function fail() {
        if (settled) return
        settled = true
        onStatus('failed')
        onFallback()
      }
      try {
        // The Host keeps replaceSeq stable for each burst. Reuse it as the OS tag where supported.
        const tag = 'dsh-tt-' + String(item.replaceSeq ?? item.seq)
        const options = { body: systemNotificationExcerpt(item, showSummary), tag, renotify: false }
        if (isTaskSoundItem(item)) options.silent = !!silent
        const notification = new NotificationApi(item.title || 'DSH', options)
        retainedNotifications.add(notification)
        if (retainedNotifications.size > 200) {
          const oldest = retainedNotifications.values().next().value
          retainedNotifications.delete(oldest)
          try { oldest.close() } catch { /* Bound retained OS resources as well as JS references. */ }
        }
        // Keep the object retained after a banner times out: the OS may still
        // expose it in its notification center. Click, failure or unload releases it.
        notification.onshow = () => { if (isActive()) settled = true }
        notification.onerror = () => { retainedNotifications.delete(notification); if (isActive()) fail() }
        notification.onclick = async () => {
          if (!isActive()) return
          settled = true
          try { globalThis.window?.focus?.() } catch { /* The host may deny programmatic focus. */ }
          try {
            const target = item.sessionTarget || item.sessionId
            if (!target) {
              onStatus('no-session')
            } else if (await onOpen(target) === false && isActive()) {
              onStatus('navigation-failed')
              onNavigationFailure?.()
            }
          } catch {
            if (isActive()) {
              onStatus('navigation-failed')
              onNavigationFailure?.()
            }
          } finally {
            retainedNotifications.delete(notification)
            try { notification.close() } catch { /* The OS may have removed it already. */ }
          }
        }
        onStatus('submitted')
        return notification
      } catch {
        fail()
      }
    }

    function createForegroundReporter(send) {
      const clientId = globalThis.crypto?.randomUUID?.() ?? 'toast-' + Date.now() + '-' + Math.random().toString(36).slice(2)
      let pending = null
      let sending = false
      async function flush() {
        if (sending) return
        sending = true
        try {
          while (pending) {
            const report = pending
            pending = null
            try { await send(report) } catch { /* A later focus event or heartbeat retries. */ }
          }
        } finally {
          sending = false
        }
      }
      return (sessionId, { win = globalThis.window, doc = globalThis.document } = {}) => {
        if (!win || !doc) return () => {}
        const report = (foreground) => {
          pending = { clientId, sessionId: sessionId || null, foreground: !!sessionId && foreground }
          void flush()
        }
        const refresh = () => report(doc.visibilityState === 'visible' && doc.hasFocus())
        const blur = () => report(false)
        win.addEventListener('focus', refresh)
        win.addEventListener('blur', blur)
        win.addEventListener('pagehide', blur)
        win.addEventListener('pageshow', refresh)
        doc.addEventListener('visibilitychange', refresh)
        const interval = win.setInterval(refresh, 10000)
        refresh()
        return () => {
          win.clearInterval(interval)
          win.removeEventListener('focus', refresh)
          win.removeEventListener('blur', blur)
          win.removeEventListener('pagehide', blur)
          win.removeEventListener('pageshow', refresh)
          doc.removeEventListener('visibilitychange', refresh)
          blur()
        }
      }
    }
    // ---------- HTTP API（静态 Host 的 webServer 路由，同源） ----------
    const API_BASE = '/dsh-task-toast'
    function fetchJson(path, opts) {
      const init = Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {})
      return fetch(API_BASE + path, init).then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status)
        return r.json()
      })
    }
    const api = {
      state: () => fetchJson('/state'),
      config: (config) => fetchJson('/config', { method: 'POST', body: JSON.stringify({ config: config }) }),
      active: (report) => fetchJson('/active', { method: 'POST', body: JSON.stringify(report) }),
      activate: () => fetchJson('/activate', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-DSH-Task-Toast': 'activate' }, body: '{}' }),
      test: (sessionId) => fetchJson('/test', { method: 'POST', body: JSON.stringify({ sessionId }) }),
      poll: (since, stream) => fetchJson('/poll?since=' + encodeURIComponent(String(since)) + (stream ? '&stream=' + encodeURIComponent(stream) : '')),
      version: () => fetchJson('/version'),
      topmost: (action) => fetchJson('/topmost', { method: 'POST', body: JSON.stringify({ action: action }) }),
      card: (action) => fetchJson('/card', { method: 'POST', body: JSON.stringify({ action: action }) }),
      history: () => fetchJson('/history'),
      historyClear: () => fetchJson('/history/clear', { method: 'POST' }),
    }

    // ---------- 多语言 UI 文案 ----------
    function ui(locale) {
      const zh = {
        settingsTitle: '任务提示',
        settingsHint: '任务完成时，在所选角落弹出提示窗口，可查看结果、稍后处理或忽略。设置仅作用于本机当前安装。',
        enable: '启用任务提示',
        language: '界面语言',
        theme: '主题',
        followAccent: '跟随 dsh 皮肤主题色',
        position: '弹出位置',
        viewBehavior: '「查看结果」行为',
        showSummary: '显示结果摘要',
        onlyOther: '仅推送其他会话（当前正在查看的会话不提示）',
        // 与应用内浮层的「自动消失」区分：本项只管应用内浮层，两者互不影响
        autoDismiss: '应用内浮层自动消失（秒，0 = 不自动关闭）',
        autoDismissHint: '只作用于 dsh 窗口里的浮层气泡，与「卡片停留」互不冲突；卡片弹出成功时应用内不再重复弹。',
        taskLevel: '任务完成',
        errorLevel: '错误失败',
        levelOff: '关闭',
        levelApp: '应用内提示',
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
        systemUnsupported: '当前环境使用应用内提示。',
        systemFailed: '系统通知调用失败，已切换为应用内提示。',
        systemSubmitted: '已提交系统通知，请确认设备上出现横幅。',
        navigationFailed: '未能打开来源会话。请点击「查看结果」重试，或从会话列表打开。',
        navigationNoSession: '这条测试通知没有来源会话。请先打开一个会话，再进入设置发送测试通知。',
        viewResult: '查看结果',
        later: '稍后',
        dismiss: '忽略',
        copied: '已复制',
        copy: '复制结果',
        // ---- 配置预设 ----
        preset: '快速预设',
        presetHint: '一键批量设置分类级别，降低逐项配置的负担。',
        // ---- 插件文件 ----
        maintenanceSection: '插件更新',
        maintenanceHint: '仅通过 dshmarket 管理更新。在插件页进入「插件市场 → 已安装」。更新后按宿主结果直接生效、刷新页面或重启。',
        openPlugins: '打开插件页',
        pluginsUnavailable: '请从侧边栏打开「插件 → 插件市场 → 已安装」。',
        // ---- 置顶 / 独立卡片 ----
        topmost: '应用内提示呈现方式（可选）',
        modeCard: '独立置顶小卡片',
        modeWindow: '提升 dsh 窗口',
        modeOff: '关闭（仅应用内）',
        topmostHint: '只影响选择了「应用内提示」的通知。系统通知使用操作系统横幅，不会同时弹出独立卡片。独立卡片提供查看、稍后、忽略；不需要这些操作时保持关闭即可。',
        topmostDuration: '卡片停留（秒，0 = 跟随浮层）',
        topmostDurationHint: '只作用于独立卡片 / 窗口置顶的时长，与「应用内浮层自动消失」是两条独立计时，不冲突。鼠标停在卡片上时会暂停倒计时。',
        topmostTest: '测试置顶',
        topmostOk: '已置顶，3 秒后自动恢复',
        topmostFail: '置顶未生效（非桌面客户端，或未找到 dsh 窗口）',
        topmostCancel: '已取消置顶',
        cardTest: '测试卡片',
        cardOk: '卡片已弹出，请看屏幕角落',
        cardFail: '卡片未能弹出',
        cardUnsupported: '当前环境不支持独立卡片（仅 Windows 桌面客户端）',
        cardSelfTest: '卡片自检',
        cardSelfOk: '通过（可正常弹出）',
        // ---- 通知中心 ----
        history: '通知历史',
        historyTitle: '通知历史',
        clear: '清空',
        historyEmpty: '暂无历史记录',
        replay: '重播',
      }
      const en = {
        settingsTitle: 'Task notifications',
        settingsHint: 'When a task finishes, a prompt appears in the chosen corner. You can view the result, snooze, or dismiss it. Settings apply to this local install only.',
        enable: 'Enable task notifications',
        language: 'UI language',
        theme: 'Theme',
        followAccent: 'Match dsh skin accent',
        position: 'Overlay position',
        viewBehavior: '"View result" behavior',
        showSummary: 'Show result summary',
        onlyOther: 'Only other sessions (suppress the one you are viewing)',
        // 与应用内浮层的「自动消失」区分：本项只管应用内浮层，两者互不影响
        autoDismiss: 'In-app overlay auto-dismiss (seconds, 0 = never)',
        autoDismissHint: 'Applies only to the in-app bubble; independent of “Card lifetime”. When the card shows successfully, no in-app bubble is rendered.',
        taskLevel: 'Task completed',
        errorLevel: 'Error',
        levelOff: 'Off',
        levelApp: 'In-app toast',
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
        systemUnsupported: 'This environment uses in-app notifications.',
        systemFailed: 'System notification failed. DSH used an in-app toast.',
        systemSubmitted: 'Submitted to the system. Check this device for a banner.',
        navigationFailed: 'The source conversation could not open. Retry View result or open it from the conversation list.',
        navigationNoSession: 'This test has no source conversation. Open a conversation before sending a test from Settings.',
        viewResult: 'View result',
        later: 'Later',
        dismiss: 'Dismiss',
        copied: 'Copied',
        copy: 'Copy result',
        // ---- Presets ----
        preset: 'Quick preset',
        presetHint: 'Batch-set category levels in one tap to avoid configuring each one by hand.',
        // ---- Plugin files ----
        maintenanceSection: 'Plugin updates',
        maintenanceHint: 'Updates are managed only through dshmarket. Open Plugins → Plugin Market → Installed, then follow the Host outcome: applied, refresh, or restart.',
        openPlugins: 'Open Plugins',
        pluginsUnavailable: 'Open Plugins → Plugin Market → Installed from the sidebar.',
        // ---- Topmost / standalone card ----
        topmost: 'In-app presentation (optional)',
        modeCard: 'Standalone floating card',
        modeWindow: 'Raise the dsh window',
        modeOff: 'Off (in-app only)',
        topmostHint: 'Only affects categories set to In-app toast. System notifications use OS banners and do not also show a standalone card. Cards add View, Later and Dismiss actions; leave this Off if you only need system notifications.',
        topmostDuration: 'Card lifetime (seconds, 0 = follow overlay)',
        topmostDurationHint: 'Only controls the standalone card / topmost window. It is a separate timer from “auto-dismiss” — no conflict. The countdown pauses while the cursor rests on the card.',
        topmostTest: 'Test topmost',
        topmostOk: 'Raised on top — restores in 3s',
        topmostFail: 'Topmost did not apply (not the desktop client, or window not found)',
        topmostCancel: 'Topmost released',
        cardTest: 'Test card',
        cardOk: 'Card shown — check the screen corner',
        cardFail: 'Card could not be shown',
        cardUnsupported: 'Standalone card is unavailable here (Windows desktop client only)',
        cardSelfTest: 'Card self-test',
        cardSelfOk: 'passed (card can be shown)',
        // ---- Notification center ----
        history: 'History',
        historyTitle: 'Notification history',
        clear: 'Clear',
        historyEmpty: 'No history yet',
        replay: 'Replay',
      }
      return locale === 'en' ? en : zh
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

    // ---------- 样式注入（防重） ----------
    function injectCss() {
      if (typeof document === 'undefined') return
      const tagId = 'dsh-task-toast/css'
      if (document.querySelector('style[data-plugin-css="' + tagId + '"]') !== null) return
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-task-toast'
      tag.dataset.pluginCss = tagId
      tag.textContent = `
    /* ===== Apple 风格毛玻璃（glassmorphism） ===== */
    /* 所有颜色均带显式兜底，不依赖 dsh 未定义的 CSS 变量，避免出现空白按钮 */
    .dsh-tt-host { position: fixed; z-index: 9999; display: flex; flex-direction: column; gap: 12px; width: 340px; max-width: calc(100vw - 24px); pointer-events: none; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
    .dsh-tt-host--top-left { top: 18px; left: 18px; }
    .dsh-tt-host--top-right { top: 18px; right: 18px; }
    .dsh-tt-host--bottom-left { bottom: 18px; left: 18px; }
    .dsh-tt-host--bottom-right { bottom: 18px; right: 18px; }

    /* 默认（浅色玻璃） */
    .dsh-tt-toast {
      position: relative; pointer-events: auto;
      display: flex; flex-direction: column; gap: 7px;
      padding: 14px 52px 14px 16px;
      border-radius: 18px;
      background: rgba(255, 255, 255, 0.55);
      -webkit-backdrop-filter: blur(22px) saturate(180%);
      backdrop-filter: blur(22px) saturate(180%);
      border: 1px solid rgba(255, 255, 255, 0.45);
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.6);
      color: rgba(28, 28, 30, 0.92);
      animation: dsh-tt-in 0.34s cubic-bezier(0.22, 1, 0.36, 1);
    }
    @keyframes dsh-tt-in { from { opacity: 0; transform: translateY(12px) scale(0.98); } to { opacity: 1; transform: none; } }

    /* 深色玻璃 */
    .dsh-tt-theme-dark .dsh-tt-toast {
      background: rgba(38, 38, 42, 0.55);
      border-color: rgba(255, 255, 255, 0.12);
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      color: rgba(245, 245, 247, 0.94);
    }
    /* 跟随系统（auto）在深色环境下自动切换为深色玻璃 */
    @media (prefers-color-scheme: dark) {
      .dsh-tt-toast {
        background: rgba(38, 38, 42, 0.55);
        border-color: rgba(255, 255, 255, 0.12);
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        color: rgba(245, 245, 247, 0.94);
      }
    }

    /* 显式浅色（覆盖系统深色） */
    .dsh-tt-theme-light .dsh-tt-toast {
      background: rgba(255, 255, 255, 0.55);
      border-color: rgba(255, 255, 255, 0.45);
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.6);
      color: rgba(28, 28, 30, 0.92);
    }
    .dsh-tt-theme-light .dsh-tt-body { color: rgba(60, 60, 67, 0.7); }
    .dsh-tt-theme-light .dsh-tt-btn { background: rgba(120, 120, 128, 0.16); color: rgba(28, 28, 30, 0.9); border-color: rgba(255, 255, 255, 0.35); }
    .dsh-tt-theme-light .dsh-tt-btn:hover { background: rgba(120, 120, 128, 0.26); }
    .dsh-tt-theme-light .dsh-tt-close { background: rgba(120, 120, 128, 0.18); color: rgba(60, 60, 67, 0.7); }
    .dsh-tt-theme-light .dsh-tt-close:hover { background: rgba(120, 120, 128, 0.32); color: rgba(28, 28, 30, 0.95); }

    /* 分类色竖条已按反馈移除：整卡统一为单色系，不再用彩色区分类型 */

    .dsh-tt-title { font-weight: 600; font-size: 13.5px; line-height: 1.35; letter-spacing: -0.01em; }
    .dsh-tt-body { font-size: 12.5px; line-height: 1.45; color: rgba(60, 60, 67, 0.7); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-all; }
    @media (prefers-color-scheme: dark) { .dsh-tt-body { color: rgba(235, 235, 245, 0.66); } }
    .dsh-tt-theme-dark .dsh-tt-body { color: rgba(235, 235, 245, 0.66); }
    .dsh-tt-body--expanded { -webkit-line-clamp: unset; max-height: 240px; overflow: auto; white-space: pre-wrap; }

    .dsh-tt-actions { display: flex; gap: 8px; margin-top: 3px; }
    .dsh-tt-btn { flex: 1; background: rgba(120, 120, 128, 0.16); color: rgba(28, 28, 30, 0.9); border: 1px solid rgba(255, 255, 255, 0.35); border-radius: 10px; padding: 6px 8px; font-size: 12.5px; font-weight: 500; cursor: pointer; transition: background 0.15s ease, transform 0.1s ease; }
    .dsh-tt-btn:hover { background: rgba(120, 120, 128, 0.26); }
    .dsh-tt-btn:active { transform: scale(0.97); }
    .dsh-tt-theme-dark .dsh-tt-btn { background: rgba(255, 255, 255, 0.14); color: rgba(245, 245, 247, 0.95); border-color: rgba(255, 255, 255, 0.12); }
    .dsh-tt-theme-dark .dsh-tt-btn:hover { background: rgba(255, 255, 255, 0.22); }
    @media (prefers-color-scheme: dark) { .dsh-tt-btn { background: rgba(255, 255, 255, 0.14); color: rgba(245, 245, 247, 0.95); border-color: rgba(255, 255, 255, 0.12); } .dsh-tt-btn:hover { background: rgba(255, 255, 255, 0.22); } }

    /* 主按钮 = 单色：浅色环境近黑、深色环境近白（不再跟随强调色） */
    .dsh-tt-btn--primary { background: #1c1c1e; color: #fff; border-color: transparent; }
    .dsh-tt-btn--primary:hover { filter: brightness(1.3); }
    @media (prefers-color-scheme: dark) { .dsh-tt-btn--primary { background: rgba(245, 245, 247, 0.92); color: #1c1c1e; } .dsh-tt-btn--primary:hover { filter: brightness(0.92); } }

    .dsh-tt-close { position: absolute; top: 8px; right: 10px; width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; background: rgba(120, 120, 128, 0.18); border: none; border-radius: 50%; color: rgba(60, 60, 67, 0.7); cursor: pointer; font-size: 13px; line-height: 1; }
    .dsh-tt-close:hover { background: rgba(120, 120, 128, 0.32); color: rgba(28, 28, 30, 0.95); }
    .dsh-tt-theme-dark .dsh-tt-close { background: rgba(255, 255, 255, 0.16); color: rgba(235, 235, 245, 0.7); }
    .dsh-tt-theme-dark .dsh-tt-close:hover { background: rgba(255, 255, 255, 0.28); color: rgba(245, 245, 247, 0.98); }
    @media (prefers-color-scheme: dark) { .dsh-tt-close { background: rgba(255, 255, 255, 0.16); color: rgba(235, 235, 245, 0.7); } }

    /* 通知中心：常驻铃铛 + 历史面板 + 合并徽标（所有颜色带显式兜底，绝不依赖未定义令牌） */
    .dsh-tt-bell { pointer-events: auto; align-self: flex-end; display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; background: rgba(255,255,255,0.6); border: 1px solid rgba(255,255,255,0.5); box-shadow: 0 4px 16px rgba(0,0,0,0.18); color: rgba(28,28,30,0.85); cursor: pointer; position: relative; }
    .dsh-tt-bell:hover { filter: brightness(1.1); }
    @media (prefers-color-scheme: dark) { .dsh-tt-bell { background: rgba(38,38,42,0.66); color: rgba(245,245,247,0.92); border-color: rgba(255,255,255,0.14); } }
    .dsh-tt-theme-dark .dsh-tt-bell { background: rgba(38,38,42,0.66); color: rgba(245,245,247,0.92); border-color: rgba(255,255,255,0.14); }
    .dsh-tt-bell-badge { position: absolute; top: -4px; right: -4px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: #FF453A; color: #fff; font-size: 10px; line-height: 16px; text-align: center; font-weight: 600; }
    .dsh-tt-hist { pointer-events: auto; width: 100%; max-height: 320px; overflow: auto; background: rgba(255,255,255,0.72); -webkit-backdrop-filter: blur(22px) saturate(180%); backdrop-filter: blur(22px) saturate(180%); border: 1px solid rgba(255,255,255,0.5); border-radius: 14px; box-shadow: 0 10px 40px rgba(0,0,0,0.18); color: rgba(28,28,30,0.92); padding: 8px; display: flex; flex-direction: column; gap: 6px; box-sizing: border-box; }
    @media (prefers-color-scheme: dark) { .dsh-tt-hist { background: rgba(38,38,42,0.72); color: rgba(245,245,247,0.94); border-color: rgba(255,255,255,0.12); } }
    .dsh-tt-theme-dark .dsh-tt-hist { background: rgba(38,38,42,0.72); color: rgba(245,245,247,0.94); border-color: rgba(255,255,255,0.12); }
    .dsh-tt-hist-head { display: flex; align-items: center; justify-content: space-between; font-weight: 600; font-size: 13px; }
    .dsh-tt-hist-empty { font-size: 12px; opacity: 0.6; padding: 8px 4px; }
    .dsh-tt-hist-list { display: flex; flex-direction: column; gap: 6px; }
    .dsh-tt-hist-item { border: 1px solid rgba(120,120,128,0.2); border-radius: 10px; padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; }
    .dsh-tt-hist-title { font-size: 12.5px; font-weight: 600; }
    .dsh-tt-hist-body { font-size: 11.5px; opacity: 0.7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dsh-tt-hist-meta { display: flex; align-items: center; gap: 8px; font-size: 11px; opacity: 0.6; }
    .dsh-tt-hist-meta .dsh-tt-btn { flex: none; }
    .dsh-tt-group-badge { display: inline-block; margin-left: 6px; padding: 0 6px; border-radius: 8px; background: rgba(120,120,128,0.2); font-size: 11px; font-weight: 600; }

    /* 设置页 —— 全部改用 dsh 设计令牌，让本插件的面板与 dsh 自带的其它设置项完全同色同风格 */
    .dsh-tt-settings {
      --tt-surface: var(--dsw-alias-bg-secondary, rgba(120,120,128,0.08));
      --tt-control: var(--dsw-alias-bg-tertiary, rgba(120,120,128,0.16));
      --tt-border: var(--dsw-alias-border-secondary, rgba(120,120,128,0.22));
      --tt-fg: var(--dsw-alias-label-primary, rgba(28,28,30,0.92));
      --tt-fg-dim: var(--dsw-alias-label-secondary, rgba(60,60,67,0.6));
      display: flex; flex-direction: column; gap: 12px; padding: 4px 2px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Segoe UI", "Microsoft YaHei", sans-serif;
      color: var(--tt-fg);
    }
    @media (prefers-color-scheme: dark) {
      .dsh-tt-settings {
        --tt-surface: var(--dsw-alias-bg-secondary, rgba(255,255,255,0.06));
        --tt-control: var(--dsw-alias-bg-tertiary, rgba(255,255,255,0.12));
        --tt-border: var(--dsw-alias-border-secondary, rgba(255,255,255,0.14));
        --tt-fg: var(--dsw-alias-label-primary, rgba(245,245,247,0.94));
        --tt-fg-dim: var(--dsw-alias-label-secondary, rgba(235,235,245,0.62));
      }
    }
    .dsh-tt-section-title { margin: 0; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; color: var(--tt-fg); }
    .dsh-tt-hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--tt-fg-dim); }
    .dsh-tt-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; border: 1px solid var(--tt-border); border-radius: 10px; background: var(--tt-surface); }
    .dsh-tt-row-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .dsh-tt-row-label { font-size: 13px; font-weight: 500; color: var(--tt-fg); }
    .dsh-tt-row-desc { font-size: 11px; color: var(--tt-fg-dim); }
    /* 面板控件与行同一套令牌：下拉框 / 输入框 / 行底色同族，不再出现第三种灰 */
    .dsh-tt-settings .dsh-tt-select, .dsh-tt-settings .dsh-tt-input {
      background: var(--tt-control) !important; color: var(--tt-fg) !important;
      border: 1px solid var(--tt-border); border-radius: 8px; padding: 4px 8px; font-size: 12px; max-width: 180px;
    }
    /* 下拉弹层是 Electron 原生控件，弹层底色为系统白色，不能沿用页面深色文字（--tt-fg 在深色下是浅色=看不见）。
       改为固定实色 + 高对比文字，并随深色主题翻转，保证两种主题下选项都看得见。 */
    .dsh-tt-settings .dsh-tt-select option { background: #ffffff; color: #1c1c1e; }
    @media (prefers-color-scheme: dark) { .dsh-tt-settings .dsh-tt-select option { background: #2c2c2e; color: #f5f5f7; } }
    .dsh-tt-check { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--tt-fg); cursor: pointer; }
    .dsh-tt-actions-row { display: flex; gap: 8px; flex-wrap: wrap; }
    /* 面板主按钮：固定高对比配色（与浮层主按钮同一套），不依赖 dsh 令牌，
       避免 label-primary / bg-primary 在某些情况下解析为接近同色而导致按钮文字消失 */
    .dsh-tt-btn-lg { background: #1c1c1e; color: #fff; border: 1px solid transparent; border-radius: 8px; padding: 6px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .dsh-tt-btn-lg:hover { filter: brightness(1.25); }
    @media (prefers-color-scheme: dark) { .dsh-tt-btn-lg { background: rgba(245,245,247,0.92); color: #1c1c1e; } .dsh-tt-btn-lg:hover { filter: brightness(0.92); } }
    .dsh-tt-btn-lg--ghost { background: var(--tt-control); color: var(--tt-fg); border-color: var(--tt-border); }
    .dsh-tt-btn-lg:disabled { opacity: 0.5; cursor: default; filter: none; }
    .dsh-tt-log { margin: 0; max-height: 220px; overflow: auto; white-space: pre-wrap; word-break: break-all; padding: 8px 10px; border-radius: 8px; background: var(--tt-surface); border: 1px solid var(--tt-border); color: var(--tt-fg); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.5; }
    `
      document.head.appendChild(tag)
      return () => tag.remove()
    }

    // ---------- 插件主体 ----------
    const inject = ['slots', 'sessions', 'timer', 'uiWorkspace']

    const apply = async (ctx) => {
      const cursorKey = Symbol.for('dsh-task-toast.client-cursor.v1')
      const cursorOwner = ctx.root || ctx
      const cursor = cursorOwner[cursorKey] || (cursorOwner[cursorKey] = { seq: 0, streamId: null })
      const state = {
        config: Object.assign({}, DEFAULT_CONFIG, { categories: Object.assign({}, DEFAULT_CONFIG.categories) }),
        toasts: [],
        seq: cursor.seq,
        toastCounter: 0,
        systemStatus: null,
        soundFailed: false,
        disposed: false,
        focusedSeq: null, // 键盘焦点所在的 toast（←→/↑↓ 切换，Enter 查看，Esc 忽略）
        // 诊断：Host（Node 端）连接状态
        hostStatus: 'connecting', // 'connecting' | 'connected' | 'error'
        hostError: null,
        failStreak: 0,
        seqLocal: 0,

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

      const openNotification = createNotificationSessionOpener(uiWorkspace, sessions, () => {
        // Standalone browsers keep their own tab focus behavior; only Desktop can
        // request native restoration of a minimized or tray-hidden application.
        return globalThis.dshDesktop?.protocolVersion === 1 && globalThis.location?.protocol === 'dsh-app:'
          ? api.activate() : Promise.resolve({ ok: true })
      }, () => !state.disposed)

      async function openSession(id, options) {
        const opened = await openNotification(id, options)
        if (!opened) { state.systemStatus = 'navigation-failed'; emitter.emit() }
        return opened
      }

      function dismissToast(id) {
        state.toasts = state.toasts.filter((t) => t.id !== id)
        const tm = snoozeTimers.get(id)
        if (tm) { try { clearTimeout(tm) } catch (e) { /* ignore */ } snoozeTimers.delete(id) }
        emitter.emit()
        // 所有浮层都关掉后，立即把 dsh 窗口层级还原（不必等置顶定时器到期）
        if (!state.toasts.length) api.topmost('restore').catch(() => { /* ignore */ })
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

      function addToast(item, lifetime) {
        const base = {
          id: item.seq,
          category: item.category,
          title: item.title,
          body: item.body,
          sessionId: item.sessionId,
          sessionTarget: item.sessionTarget,
          expanded: !!item.expanded,
          navigationFailed: !!item.navigationFailed,
          groupCount: item.groupCount || 1,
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
          // 原 toast 已被关掉 / 超时：降级为新增
        }
        state.toastCounter += 1
        base.ts = state.toastCounter
        state.toasts = state.toasts.concat(base).slice(-8)
        emitter.emit()
        if (base.lifetime > 0 && timer) {
          timer.timeout(() => dismissToast(base.id), base.lifetime)
        }
      }

      /** 轻量反馈提示（用于「已复制更新命令」等一次性回执）。 */
      function flash(title, body) {
        state.seqLocal -= 1
        addToast({ seq: state.seqLocal, category: 'update', sessionId: null, title: title, body: body || '' }, 8000)
      }

      function openPluginUpdates(locale) {
        const navigation = ctx.get('pluginNavigation')
        if (typeof navigation?.openList === 'function') navigation.openList()
        else flash(ui(locale).maintenanceSection, ui(locale).pluginsUnavailable)
      }

      async function handleItem(item) {
        if (!item || state.disposed) return
        // 独立卡片回跳不发提示音，页面只负责消费会话导航。
        if (item.kind === 'card-view') {
          if (item.sessionId) openSession(item.sessionTarget || item.sessionId, { restoreWindow: item.activation?.ok === false })
          return
        }
        if (item.silent) return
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
            // Fall back to the OS sound only when the custom Web Audio cue did not play.
            silent: !soundRequested || soundPlayed,
            onNavigationFailure: () => { if (!state.disposed) addToast({ ...item, expanded: true, navigationFailed: true }, 0) },
            onFallback: () => { if (!state.disposed) addToast(item, lifetime) },
            onStatus: (status) => { state.systemStatus = status; emitter.emit() },
          })
          return
        }
        if (item.category === 'test' || level !== 'off') addToast(item, lifetime)
      }

      function handleItems(items) {
        for (const item of items) void handleItem(item)
      }

      async function pump() {
        while (!state.disposed) {
          try {
            const res = await api.poll(state.seq, cursor.streamId)
            if (state.disposed) return
            if (res?.streamId && cursor.streamId !== res.streamId) {
              state.seq = 0
              cursor.streamId = res.streamId
            }
            let items = []
            if (res && Array.isArray(res.items)) items = res.items.filter((i) => i && typeof i.seq === 'number' && i.seq > state.seq)
            if (res && typeof res.seq === 'number') state.seq = res.seq
            if (items.length) handleItems(items)
            cursor.seq = state.seq
            // 连接状态诊断：成功响应即视为 Host 可达
            if (state.hostStatus !== 'connected') {
              state.hostStatus = 'connected'
              state.hostError = null
              emitter.emit() // 通知设置页刷新连接状态
            }
            state.failStreak = 0
          } catch (e) {
            if (state.disposed) return
            state.failStreak += 1
            state.hostError = (e && e.message) ? e.message : String(e)
            if (state.failStreak >= 3 && state.hostStatus !== 'error') {
              state.hostStatus = 'error'
              emitter.emit() // 通知设置页刷新连接状态
            }
            console.error('[task-toast] 长轮询失败（Host 可能未加载/未重启）：', state.hostError)
            await new Promise((resolve) => setTimeout(resolve, 1500))
          }
        }
      }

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

      try {
        const st = await api.state()
        if (state.disposed) return
        if (st && st.config) state.config = st.config
        if (st?.streamId && cursor.streamId !== st.streamId) {
          state.seq = 0
          cursor.seq = 0
          cursor.streamId = st.streamId
        }
      } catch (e) { console.error('task-toast state failed', e) }
      if (state.disposed) return
      state.config = { ...state.config, soundCues: readSoundPreference(state.config.soundCues ?? 'off') }
      pump()


      // ---------- Toast UI（shell.overlay） ----------
      const reportForeground = createForegroundReporter(api.active)
      function ActiveReporter() {
        React.useEffect(() => watchNotificationSelection(uiWorkspace, reportForeground), [])
        return null
      }

      // 读取 dsh 当前皮肤的主色（若用户开启「跟随 dsh 皮肤主题色」）。
      function readAccent() {
        if (typeof document === 'undefined') return ''
        try {
          const v = getComputedStyle(document.documentElement).getPropertyValue('--dsw-alias-brand-primary')
          return (v && v.trim()) || ''
        } catch (e) { return '' }
      }

      function ToastStack() {
        const [items, setItems] = React.useState([])
        const [histOpen, setHistOpen] = React.useState(false)
        const [history, setHistory] = React.useState([])
        React.useEffect(() => emitter.subscribe(() => setItems(state.toasts)), [])
        const cfg = state.config
        const t = ui(cfg.locale)
        const themeClass = cfg.theme === 'light' ? ' dsh-tt-theme-light' : cfg.theme === 'dark' ? ' dsh-tt-theme-dark' : ''
        const accent = cfg.followAccent ? readAccent() : ''
        const hostStyle = accent ? { '--dsh-tt-accent': accent } : null

        // 把解析到的 dsh 皮肤主色回传给 Host，让独立卡片用同一个强调色
        React.useEffect(() => {
          if (!cfg.followAccent) return
          const m = /^#?([0-9a-fA-F]{6})$/.exec(String(accent || '').trim())
          if (!m) return
          const hex = '#' + m[1].toUpperCase()
          if (String(state.config.accent || '').toUpperCase() === hex) return
          state.config = Object.assign({}, state.config, { accent: hex })
          api.config(state.config).catch(() => { /* ignore */ })
        }, [accent, cfg.followAccent])

        function loadHistory() { api.history().then((r) => { if (r && Array.isArray(r.items)) setHistory(r.items) }).catch(() => {}) }
        function toggleHistory() { const next = !histOpen; setHistOpen(next); if (next) loadHistory() }
        function clearHistory() { api.historyClear().then(() => setHistory([])).catch(() => {}) }
        function replayHist(h) {
          addToast({ seq: state.seqLocal--, category: h.category, sessionId: h.sessionId, sessionTarget: h.sessionTarget, title: h.title, body: h.body, groupCount: 1 }, 10000)
        }
        async function doView(toast) {
          if (toast.category === 'update') { openPluginUpdates(cfg.locale); dismissToast(toast.id); return }
          const canNav = cfg.viewBehavior === 'navigate' && !!toast.sessionId
          if (canNav) {
            if (await openSession(toast.sessionTarget || toast.sessionId)) dismissToast(toast.id)
            else {
              const failed = state.toasts.find((entry) => entry.id === toast.id)
              if (failed) { failed.expanded = true; failed.navigationFailed = true; emitter.emit() }
            }
          }
          else {
            const idx = state.toasts.findIndex((t2) => t2.id === toast.id)
            if (idx >= 0) { state.toasts[idx] = Object.assign({}, state.toasts[idx], { expanded: !state.toasts[idx].expanded }); emitter.emit() }
          }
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
          const isUpdate = toast.category === 'update'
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
              React.createElement('button', { key: 'view', className: 'dsh-tt-btn dsh-tt-btn--primary', onClick: onView }, isUpdate ? t.openPlugins : t.viewResult),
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
        return React.createElement('div', { className: 'dsh-tt-host dsh-tt-host--' + cfg.position + themeClass, style: hostStyle }, children)
      }

      // ---------- 设置页（settings.section） ----------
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
          const next = Object.assign({}, cfg, {
            categories: Object.assign({}, cfg.categories),
          })
          // 保留页面回传的强调色（由 ToastStack 依据 dsh 皮肤写入 state.config）
          if (!next.accent && state.config.accent) next.accent = state.config.accent
          if (patch.enabled !== undefined) next.enabled = patch.enabled
          if (patch.locale !== undefined) next.locale = patch.locale
          if (patch.theme !== undefined) next.theme = patch.theme
          if (patch.followAccent !== undefined) next.followAccent = patch.followAccent
          if (patch.position !== undefined) next.position = patch.position
          if (patch.viewBehavior !== undefined) next.viewBehavior = patch.viewBehavior
          if (patch.showSummary !== undefined) next.showSummary = patch.showSummary
          if (patch.onlyOtherSessions !== undefined) next.onlyOtherSessions = patch.onlyOtherSessions
          if (patch.autoDismissMs !== undefined) next.autoDismissMs = patch.autoDismissMs
          if (patch.soundCues !== undefined) next.soundCues = patch.soundCues
          if (patch.topmost) next.topmost = Object.assign({}, cfg.topmost, patch.topmost)
          if (patch.category) next.categories[patch.category] = patch.level
          if (patch.preset) {
            const pc = applyPreset(patch.preset)
            for (const k of CATEGORY_KEYS) next.categories[k] = pc[k]
          }
          state.config = next
          setCfg(next)
          api.config(next).catch(() => { /* ignore */ })
        }

        // ---------- 版本与更新 ----------
        const [topmostMsg, setTopmostMsg] = React.useState('')

        function doTopmostProbe() {
          const mode = (cfg.topmost && cfg.topmost.mode) || 'card'
          const fmtErr = (r, err) => {
            const parts = []
            if (r && r.error) parts.push(r.error)
            if (r && r.stderr) parts.push(String(r.stderr).replace(/\s+/g, ' ').slice(0, 120))
            if (!parts.length && err) parts.push((err && err.message) || String(err))
            return parts.join(' · ')
          }
          if (mode === 'card') {
            setTopmostMsg(cfg.locale === 'en' ? 'Showing card…' : '正在弹出卡片…')
            api.card('probe').then((r) => {
              if (r && r.ok) setTopmostMsg(t.cardOk)
              else setTopmostMsg(t.cardFail + (fmtErr(r) ? '：' + fmtErr(r) : ''))
            }).catch((err) => {
              setTopmostMsg(t.cardFail + '：' + ((err && err.message) || String(err)))
            })
            return
          }
          setTopmostMsg(cfg.locale === 'en' ? 'Raising…' : '正在置顶…')
          api.topmost('probe').then((r) => {
            const ok = r && r.ok && (r.windows || 0) > 0
            setTopmostMsg(ok ? t.topmostOk : t.topmostFail + (r && r.error ? ' · ' + r.error : ''))
          }).catch((err) => {
            setTopmostMsg(t.topmostFail + ' · ' + ((err && err.message) || String(err)))
          })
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
        const themeOpts = THEMES.map((tm) => React.createElement('option', { key: tm.id, value: tm.id }, cfg.locale === 'en' ? tm.en : tm.zh))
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
                state.soundFailed = false
                saveSoundPreference(soundCues)
                update({ soundCues })
                if (soundCues !== 'off') {
                  void taskSound.preview(soundCues, () => state.config.soundCues === soundCues && !state.disposed)
                                    .then((played) => { if (!state.disposed && state.config.soundCues === soundCues) { state.soundFailed = !played; setSoundFailed(!played); emitter.emit() } })
                }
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
                state.soundFailed = false
                saveSoundPreference('off')
                update({ soundCues: 'off' })
              },
            }, t.soundMute)))
        const presetOpts = PRESETS.map((p) => React.createElement('option', { key: p.id, value: p.id }, cfg.locale === 'en' ? p.en : p.zh))

        // 连接状态文案（诊断用）
        const statusText =
          state.hostStatus === 'connected' ? (cfg.locale === 'en' ? 'Host connected' : 'Host 已连接')
            : state.hostStatus === 'error' ? (cfg.locale === 'en' ? 'Host unreachable' : 'Host 未连接')
              : (cfg.locale === 'en' ? 'Connecting…' : '连接中…')
        const statusColor =
          state.hostStatus === 'connected' ? 'var(--dsw-alias-state-success-primary, #34C759)'
            : state.hostStatus === 'error' ? 'var(--dsw-alias-state-error-primary, #FF453A)'
              : 'var(--dsw-alias-label-secondary, rgba(60,60,67,0.6))'

        // 测试通知：先尝试 Host 真实链路；若 Host 不可达，则本地兜底弹窗并提示原因。
        function sendTest() {
          const sessionId = uiWorkspace?.selection?.getSnapshot()?.sessionId || null
          api.test(sessionId).catch((err) => {
            const msg = (err && err.message) ? err.message : String(err)
            state.hostError = msg
            state.hostStatus = 'error'
            state.seqLocal -= 1
            addToast({
              seq: state.seqLocal,
              category: 'test',
              sessionId: null,
              title: (cfg.locale === 'en' ? 'Test (local fallback)' : '测试通知（本地预览）'),
              body: (cfg.locale === 'en'
                ? 'Host process did not respond: ' + msg + '. This preview proves the overlay UI works.'
                : '宿主进程（Host）未响应：' + msg + '。此本地预览证明浮层 UI 本身可用，请检查 dsh 是否重启 / Host 是否挂载。'),
            }, 12000)
            emitter.emit()
          })
        }

        return React.createElement('div', { className: 'dsh-tt-settings' },
          React.createElement('h3', { className: 'dsh-tt-section-title' }, t.settingsTitle),
          React.createElement('p', { className: 'dsh-tt-hint' }, t.settingsHint),
          React.createElement('div', { className: 'dsh-tt-row' },
            React.createElement('div', { className: 'dsh-tt-row-text' },
              React.createElement('div', { className: 'dsh-tt-row-label' }, cfg.locale === 'en' ? 'Host status' : 'Host 连接状态'),
              React.createElement('div', { className: 'dsh-tt-row-desc' },
                state.hostStatus === 'error' && state.hostError ? state.hostError.slice(0, 80) : (cfg.locale === 'en' ? 'Whether the Node host serves HTTP routes' : '宿主进程是否提供了 HTTP 路由'))
            ),
            React.createElement('span', { style: { color: statusColor, fontWeight: 600 } }, statusText)
          ),
          React.createElement('label', { className: 'dsh-tt-check' },
            React.createElement('input', { type: 'checkbox', checked: !!cfg.enabled, onChange: (e) => update({ enabled: e.target.checked }) }),
            ' ' + t.enable
          ),
          selectRow(t.language, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.locale, onChange: (e) => update({ locale: e.target.value }) }, langOpts)),
          selectRow(t.theme, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.theme, onChange: (e) => update({ theme: e.target.value }) }, themeOpts)),
          React.createElement('label', { className: 'dsh-tt-check' },
            React.createElement('input', { type: 'checkbox', checked: !!cfg.followAccent, onChange: (e) => update({ followAccent: e.target.checked }) }),
            ' ' + t.followAccent
          ),
          selectRow(t.position, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.position, onChange: (e) => update({ position: e.target.value }) }, posOpts)),

          selectRow(t.taskLevel, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.categories.task, onChange: (e) => update({ category: 'task', level: e.target.value }) }, levelOpts)),
          selectRow(t.errorLevel, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.categories.error, onChange: (e) => update({ category: 'error', level: e.target.value }) }, levelOpts)),

          // ---------- 应用内提示的可选呈现方式 ----------
          selectRow(t.topmost, null, React.createElement('select', {
            className: 'dsh-tt-select',
            value: (cfg.topmost && cfg.topmost.mode) || 'card',
            onChange: (e) => update({ topmost: { mode: e.target.value } }),
          }, TOPMOST_MODES.map((m) => React.createElement('option', { key: m.id, value: m.id }, cfg.locale === 'en' ? m.en : m.zh)))),
          React.createElement('p', { className: 'dsh-tt-hint' }, t.topmostHint),
          ((cfg.topmost && cfg.topmost.mode) || 'card') !== 'off'
            ? selectRow(t.topmostDuration, null, React.createElement('input', {
              className: 'dsh-tt-input', type: 'number', min: '3', max: '120', step: '1', style: { width: '90px' },
              value: String(Math.round((((cfg.topmost || {}).durationMs) || 0) / 1000)),
              onChange: (e) => { const v = parseInt(e.target.value, 10); update({ topmost: { durationMs: (isNaN(v) ? 0 : v) * 1000 } }) },
            }))
            : null,
          ((cfg.topmost && cfg.topmost.mode) || 'card') !== 'off'
            ? React.createElement(React.Fragment, null,
              React.createElement('p', { className: 'dsh-tt-hint' }, t.topmostDurationHint)
            )
            : null,

          selectRow(t.viewBehavior, null, React.createElement('select', { className: 'dsh-tt-select', value: cfg.viewBehavior, onChange: (e) => update({ viewBehavior: e.target.value }) }, vbOpts)),
          Object.values(cfg.categories).includes('system') ? permissionRow : null,
          soundRow,
          selectRow(t.preset, t.presetHint, React.createElement('select', { className: 'dsh-tt-select', value: matchPreset(cfg.categories) || '', onChange: (e) => { if (e.target.value) update({ preset: e.target.value }) } }, [React.createElement('option', { key: '', value: '' }, cfg.locale === 'en' ? '— custom —' : '— 自定义 —')].concat(presetOpts))),
          React.createElement('label', { className: 'dsh-tt-check' },
            React.createElement('input', { type: 'checkbox', checked: !!cfg.showSummary, onChange: (e) => update({ showSummary: e.target.checked }) }),
            ' ' + t.showSummary
          ),
          React.createElement('label', { className: 'dsh-tt-check' },
            React.createElement('input', { type: 'checkbox', checked: !!cfg.onlyOtherSessions, onChange: (e) => update({ onlyOtherSessions: e.target.checked }) }),
            ' ' + t.onlyOther
          ),
          selectRow(t.autoDismiss, null, React.createElement('input', { className: 'dsh-tt-input', type: 'number', min: '0', step: '1', value: String(cfg.autoDismissMs), style: { width: '90px' }, onChange: (e) => { const v = parseInt(e.target.value, 10); update({ autoDismissMs: isNaN(v) ? 0 : v }) } })),
          React.createElement('p', { className: 'dsh-tt-hint' }, t.autoDismissHint),
          React.createElement('div', { className: 'dsh-tt-actions-row' },
            React.createElement('button', { className: 'dsh-tt-btn-lg', onClick: () => { sendTest() } }, t.testBtn),
            cfg.topmost?.mode === 'card' || cfg.topmost?.mode === 'window'
              ? React.createElement('button', { className: 'dsh-tt-btn-lg dsh-tt-btn-lg--ghost', onClick: doTopmostProbe },
                cfg.topmost.mode === 'card' ? t.cardTest : t.topmostTest)
              : null
          ),
          topmostMsg ? React.createElement('p', { className: 'dsh-tt-hint' }, topmostMsg) : null,
          /* Card availability is reported by the test action; no stale update snapshot is rendered here. */

          // Update execution remains owned by the installed Market and Host.
          React.createElement('h3', { className: 'dsh-tt-section-title', style: { marginTop: '6px' } }, t.maintenanceSection),
          React.createElement('p', { className: 'dsh-tt-hint' }, t.maintenanceHint),
          React.createElement('button', { className: 'dsh-tt-btn-lg', onClick: () => openPluginUpdates(cfg.locale) }, t.openPlugins)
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

      ctx.effect(injectCss)
    }

    module.exports = { apply, inject }
    return module.exports;
  }
});
