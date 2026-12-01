// Browser APIs are shared by the desktop renderer and the standalone Web GUI.
export function systemNotificationPermission(NotificationApi = globalThis.Notification) {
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

export function readSoundPreference(fallback) {
  try {
    const saved = globalThis.localStorage?.getItem(SOUND_PREFERENCE_KEY)
    if (saved === 'off' || saved === 'soft' || saved === 'clear') return saved
  } catch { /* Storage may be disabled by the browser. */ }
  return fallback
}

export function saveSoundPreference(level) {
  try { globalThis.localStorage?.setItem(SOUND_PREFERENCE_KEY, level) } catch { /* Keep the setting in memory. */ }
}

export function isTaskSoundItem(item) {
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

export function createTaskSoundPlayer(AudioContextApi = globalThis.AudioContext || globalThis.webkitAudioContext) {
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
export async function requestSystemNotificationPermission(NotificationApi = globalThis.Notification) {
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
export async function openNotificationSession(target, uiWorkspace, legacySessions) {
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
export function createNotificationSessionOpener(uiWorkspace, legacySessions, activateWindow = async () => ({ ok: true }), isActive = () => true) {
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

export function watchNotificationSelection(uiWorkspace, reportForeground) {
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

export function systemNotificationExcerpt(item, showSummary = true) {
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
export function createSystemNotificationDelivery() {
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

export function deliverSystemNotification(item, { onOpen, onFallback, onStatus, onNavigationFailure, showSummary = true, silent = true, NotificationApi = globalThis.Notification, isActive = () => true, retainedNotifications = retainedSystemNotifications }) {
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

export function createForegroundReporter(send) {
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
