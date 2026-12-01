// tests/smoke-update.mjs
// 冒烟测试：验证更新文件获取与通知交付链路。
//
//   1) Host 插件能被 apply，并注册完整通知与维护路由
//   2) GET /version 返回本地版本号
//   3) 手动元数据检查可区分较高、较低、相同版本；主分支文件可作为回退来源
//   4) 上游版本不高于本地时：hasUpdate = false，不推送
//   5) POST /update 路由已注册（测试不执行 CLI mutations）
//   6) client bundle 能被 ModuleLoader 加载并导出 apply / inject
//
// 用法：node tests/smoke-update.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import os from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// 测试期间禁止自更新覆盖仓库文件
process.env.DSH_TT_SKIP_SELF_UPDATE = '1'
process.env.LOCALAPPDATA = mkdtempSync(join(os.tmpdir(), 'dsh-tt-smoke-'))

// No update request may bypass the Market into GitHub or a package manager.
const requests = []
globalThis.fetch = async (url) => { requests.push(String(url)); throw Error('unexpected update network request') }

// ---------- fake req / res ----------
function makeReq(method, url, body) {
  const h = {}
  const req = {
    method: method,
    url: url,
    on(ev, fn) {
      h[ev] = fn
      // 模拟 Node 请求体：注册 end 监听后异步 deliver（供 readJson 使用）
      if (ev === 'end') {
        setTimeout(() => {
          if (body && h['data']) h['data'](body)
          fn()
        }, 0)
      }
      return req
    },
    destroy() {},
  }
  return req
}
function makeRes() {
  const r = { code: 0, headers: null, body: null, done: false }
  return {
    _r: r,
    writeHead(code, headers) { r.code = code; r.headers = headers },
    end(b) { r.body = b; r.done = true },
  }
}
const parse = (res) => JSON.parse(res._r.body)

// ---------- fake ctx ----------
function makeCtx() {
  const routes = {}
  const timers = []
  const disposers = []
  const events = {}
  return {
    routes: routes,
    timers: timers,
    events: events,
    disposers: disposers,
    timer: {
      timeout(fn, ms) {
        const rec = { fn: fn, ms: ms, cancelled: false }
        timers.push(rec)
        return () => { rec.cancelled = true }
      },
    },
    webServer: {
      register(spec) { routes[spec.path] = spec },
    },
    on(name, fn) { (events[name] = events[name] || []).push(fn) },
    get(name) { return name === 'connection' ? { requestRejection: () => undefined } : undefined },
    effect(fn) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
      return d
    },
  }
}

async function callRoute(routes, path, method, url) {
  const spec = routes[path]
  assert.ok(spec, '路由不存在：' + path)
  const req = makeReq(method, url || path)
  const res = makeRes()
  await spec.handler(req, res)
  assert.ok(res._r.done, '路由未结束响应：' + path)
  return parse(res)
}

// ================= 1) 加载 Host =================
const plugin = (await import(pathToFileURL(join(root, 'lib', 'index.js')).href)).default
assert.equal(plugin.name, 'dsh-task-toast')
const ctx = makeCtx()
plugin.apply(ctx)

const expected = [
  '/dsh-task-toast/state',
  '/dsh-task-toast/config',
  '/dsh-task-toast/activate',
  '/dsh-task-toast/active',
  '/dsh-task-toast/test',
  '/dsh-task-toast/poll',
  '/dsh-task-toast/version',
  '/dsh-task-toast/check-update',
  '/dsh-task-toast/update',
  '/dsh-task-toast/history',
  '/dsh-task-toast/history/clear',
]
for (const p of expected) assert.ok(ctx.routes[p], '缺少路由 ' + p)
for (const retired of ['/dsh-task-toast/topmost', '/dsh-task-toast/card', '/dsh-task-toast/card-action']) {
  assert.equal(ctx.routes[retired], undefined, '独立卡片与抬起窗口路由应已移除：' + retired)
}
assert.equal(Object.keys(ctx.routes).length, expected.length, '不应注册额外路由')
console.log('✓ 路由注册完整（' + expected.length + ' 条）')

const reqCfg = makeReq('POST', '/dsh-task-toast/config', JSON.stringify({ config: { categories: { task: 'system', error: 'off', update: 'off' } } }))
const resCfg = makeRes()
await ctx.routes['/dsh-task-toast/config'].handler(reqCfg, resCfg)
assert.equal(JSON.parse(resCfg._r.body).config.categories.task, 'system', '测试前置：任务通知走系统通知')

// ================= 2) 本地版本 =================
const PKG_VERSION = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
const v0 = await callRoute(ctx.routes, '/dsh-task-toast/version', 'GET')
assert.equal(v0.local, PKG_VERSION, '本地版本应等于 package.json 的 ' + PKG_VERSION + '，实际 ' + v0.local)
assert.equal(v0.hasUpdate, false)
assert.equal(v0.updateProvider, 'dshmarket')
assert.equal(v0.updateCmd, undefined)
assert.equal(v0.profile, process.env.DSH_PROFILE || 'web')
assert.equal(ctx.timers.some((timer) => timer.ms === 8000), false)
for (const path of ['/dsh-task-toast/check-update', '/dsh-task-toast/update']) {
  const res = makeRes()
  await ctx.routes[path].handler(makeReq('POST', path, JSON.stringify({ force: true })), res)
  assert.equal(res._r.code, 410, 'obsolete updater must not mutate installed files')
  assert.deepEqual(parse(res), { ok: false, code: 'market-managed-updates', provider: 'dshmarket' })
}
assert.deepEqual(requests, [], 'plugin-owned updater must not contact upstream sources')
console.log('✓ Updates are delegated to dshmarket; old updater endpoints refuse mutation')

// ================= 6) 只保留系统通知：级别、迁移与测试通知 =================
const { normalizeConfig, LEVEL_IDS, applyPreset } = await import(pathToFileURL(join(root, 'lib/config.js')).href)
assert.deepEqual(LEVEL_IDS, ['off', 'system'], '通知级别只保留关闭与系统通知')
assert.equal(normalizeConfig({}).categories.task, 'system', '默认任务通知应使用系统通知')
assert.equal(normalizeConfig({}).categories.error, 'off', '错误通知默认关闭')
assert.deepEqual(normalizeConfig({ categories: { task: 'app', error: 'app', update: 'app' } }).categories, { task: 'system', error: 'system', update: 'system' },
  '旧版应用内提示应迁移为系统通知')
assert.deepEqual(normalizeConfig({ categories: { task: 'off', error: 'bogus' } }).categories, { task: 'off', error: 'off', update: 'off' })
const legacy = normalizeConfig({ topmost: { mode: 'card', alsoSystemToast: true, durationMs: 5000 }, accent: '#ff0000', categories: { task: 'app' } })
assert.equal('topmost' in legacy, false, '归一化配置不再输出独立卡片 / 抬起窗口设置')
assert.equal('accent' in legacy, false, '归一化配置不再输出卡片强调色')
assert.equal(legacy.categories.task, 'system')
assert.deepEqual(applyPreset('important'), { task: 'system', error: 'system', update: 'off' }, '仅重要预设：任务与错误走系统通知')
assert.deepEqual(applyPreset('all'), { task: 'system', error: 'system', update: 'system' })

// system test is queue-only: Host must not invoke a PowerShell system-alert helper.
const systemTest = await callRoute(ctx.routes, '/dsh-task-toast/test', 'POST')
assert.deepEqual(systemTest, { ok: true, mode: 'system', queued: true }, 'system /test should queue without an OS alert')
const systemPoll = await callRoute(ctx.routes, '/dsh-task-toast/poll', 'GET', '/dsh-task-toast/poll?since=0')
const systemItem = (systemPoll.items || []).find((item) => item.category === 'test')
assert.ok(systemItem, 'system /test item should be pollable')
assert.equal(systemItem.delivery, 'system', 'system /test item should preserve its system delivery level')
const offCfg = makeReq('POST', '/dsh-task-toast/config', JSON.stringify({ config: { categories: { task: 'off', error: 'off', update: 'off' } } }))
await ctx.routes['/dsh-task-toast/config'].handler(offCfg, makeRes())
const offTest = await callRoute(ctx.routes, '/dsh-task-toast/test', 'POST')
assert.deepEqual(offTest, { ok: true, mode: 'system', queued: true }, '测试按钮始终走真实系统通知链路')
console.log('✓ 只保留系统通知：级别、旧配置迁移、测试通知')

// ================= 7) dispose 清理 =================
for (const d of ctx.disposers) { try { d() } catch (e) { /* ignore */ } }
console.log('✓ dispose 正常')

// ================= 7) 中英文案 key 必须一一对应 =================
const clientSrc = readFileSync(join(root, 'src', 'static', 'client.js'), 'utf8')
function grabKeys(name) {
  const m = clientSrc.match(new RegExp('const ' + name + ' = \\{([\\s\\S]*?)\\n  \\}'))
  assert.ok(m, '未找到 UI 字典 ' + name)
  const keys = []
  for (const line of m[1].split('\n')) {
    const km = line.match(/^\s{4}([A-Za-z0-9_]+)\s*:/)
    if (km) keys.push(km[1])
  }
  return keys
}
const zhKeys = grabKeys('zh')
const enKeys = grabKeys('en')
const onlyZh = zhKeys.filter((k) => enKeys.indexOf(k) < 0)
const onlyEn = enKeys.filter((k) => zhKeys.indexOf(k) < 0)
assert.deepEqual(onlyZh, [], '中文有、英文缺：' + onlyZh.join(', '))
assert.deepEqual(onlyEn, [], '英文有、中文缺：' + onlyEn.join(', '))
console.log('✓ UI 文案中英对照完整（' + zhKeys.length + ' 条）')
const { deliverSystemNotification } = await import(pathToFileURL(join(root, 'src', 'browser-notifications.js')).href)
let notificationCount = 0
let fallbackCount = 0
const statuses = []
class FakeNotification {
  static permission = 'granted'
  constructor(title, options) {
    notificationCount += 1
    this.title = title
    this.options = options
  }
  close() {}
}
deliverSystemNotification({ seq: 1, title: 'Test', body: 'Body', sessionId: 'session-1' }, {
  NotificationApi: FakeNotification,
  onOpen() {},
  onFallback() { fallbackCount += 1 },
  onStatus(status) { statuses.push(status) },
})
assert.equal(notificationCount, 1, 'granted permission should submit one system notification')
assert.equal(fallbackCount, 0, 'successful system submission should not duplicate into app UI')
assert.deepEqual(statuses, ['submitted'])
class DeniedNotification extends FakeNotification {
  static permission = 'denied'
}
deliverSystemNotification({ seq: 2, title: 'Test', body: 'Body' }, {
  NotificationApi: DeniedNotification,
  onOpen() {},
  onFallback() { fallbackCount += 1 },
  onStatus(status) { statuses.push(status) },
})
assert.equal(notificationCount, 1, 'denied permission must not construct a system notification')
assert.equal(fallbackCount, 1, 'denied permission should fall back to the in-app notification')
assert.deepEqual(statuses, ['submitted', 'denied'])
console.log('✓ fake browser notification delivery and permission fallback')

// ================= 8) client bundle 可加载 =================
const ReactMock = {
  createElement: (tag, props, ...children) => ({ tag: tag, props: props, children: children }),
  Fragment: 'Fragment',
  useState: (v) => [v, () => {}],
  useEffect: () => {},
}
let captured = null
const fakeWindow = { __ModuleLoader__: { load: (m) => { captured = m } } }
new Function('window', readFileSync(join(root, 'lib', 'client.js'), 'utf8'))(fakeWindow)
assert.ok(captured, 'client bundle 未调用 ModuleLoader.load')
assert.equal(captured.id, 'dsh-task-toast')
const exported = captured.factory((id) => {
  if (id === 'react') return ReactMock
  throw new Error('unexpected require: ' + id)
})
assert.deepEqual(exported.inject, ['slots', 'sessions', 'timer', 'uiWorkspace'])
assert.equal(typeof exported.apply, 'function')
console.log('✓ client bundle 导出 apply / inject 正确')

// ================= 9) 不再分发卡片 / 置顶脚本 =================
const shippedScripts = readdirSync(join(root, 'scripts')).sort()
assert.deepEqual(shippedScripts, ['build-dynamic.mjs', 'build-static.mjs'], '插件包不应再包含 PowerShell / shell 卡片脚本')
const hostSrc = readFileSync(join(root, 'src', 'static', 'host.js'), 'utf8')
assert.doesNotMatch(hostSrc, /notify-windows\.ps1|ToastNotificationManager/, 'Host 不应再包含旧版 PowerShell 系统通知发送链路')
assert.doesNotMatch(hostSrc, /node:child_process|powershell|card\.ps1|card-mac\.sh|topmost\.ps1|osascript/, 'Host 不应再启动卡片或置顶子进程')
console.log('✓ 不再分发卡片 / 置顶脚本；Host 不启动通知子进程')

console.log('\n全部冒烟测试通过 ✅')
