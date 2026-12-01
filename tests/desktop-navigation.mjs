import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { EventEmitter } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const originalSpawn = childProcess.spawn
const oldProfile = process.env.DSH_PROFILE
const oldExecutable = process.env.DSH_NODE_EXECUTABLE
process.env.DSH_PROFILE = 'desktop'
process.env.DSH_NODE_EXECUTABLE = process.execPath // spawn is mocked; no real Desktop or Node is launched.
process.env.LOCALAPPDATA = mkdtempSync(join(tmpdir(), 'dsh-tt-navigation-'))
const launches = []
childProcess.spawn = (file, args) => {
  const child = new EventEmitter()
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  child.kill = () => { child.killed = true; return true }
  launches.push({ file, args, child })
  queueMicrotask(() => child.emit('exit', 0))
  return child
}
syncBuiltinESMExports()
const routes = new Map()
const disposers = []
const ctx = {
  timer: { timeout: () => () => {} },
  webServer: { register: (spec) => routes.set(spec.path, spec), port: 1234 },
  connection: { requestRejection: () => undefined },
  on() {}, get(name) { return name === 'connection' ? ctx.connection : undefined },
  effect(fn) { const stop = fn(); if (typeof stop === 'function') disposers.push(stop) },
}
const headers = { host: '127.0.0.1:1234', 'content-type': 'application/json', 'x-dsh-task-toast': 'activate' }
function request(method, url, body, override = {}) {
  const req = new EventEmitter()
  Object.assign(req, { method, url, headers: { ...headers, ...override }, socket: { remoteAddress: '127.0.0.1', localPort: 1234 } })
  req.destroy = () => {}
  const on = req.on
  req.on = function(event, handler) {
    on.call(this, event, handler)
    if (event === 'end') queueMicrotask(() => { if (body) this.emit('data', Buffer.from(JSON.stringify(body))); this.emit('end') })
    return this
  }
  return req
}
function response() {
  let done
  const completion = new Promise((resolve) => { done = resolve })
  return { code: null, value: null, completion, writeHead(code) { this.code = code }, end(text) { this.value = JSON.parse(text); done(this.value) } }
}
async function call(path, body, override = {}, method = 'POST') {
  const res = response()
  await routes.get('/dsh-task-toast/' + path).handler(request(method, '/dsh-task-toast/' + path, body, override), res)
  return res
}
try {
  const { default: host } = await import('../lib/index.js')
  host.apply(ctx)
  const denied = await call('activate', {}, { origin: 'https://example.com' })
  assert.equal(denied.code, 403)
  assert.equal(launches.length, 0)
  const accepted = await call('activate', {})
  assert.equal(accepted.code, 200)
  assert.equal(accepted.value.ok, true, 'Desktop-proxied loopback request without Origin must activate')
  assert.equal(launches.at(-1).file, process.env.DSH_NODE_EXECUTABLE)
  assert.deepEqual(launches.at(-1).args, ['dsh://open'])
  for (const retired of ['card-action', 'card', 'topmost']) {
    assert.equal(routes.has('/dsh-task-toast/' + retired), false, 'standalone card and window-raise routes are removed: ' + retired)
  }
  const legacy = await call('config', { config: { topmost: { mode: 'card' }, accent: '#123456', categories: { task: 'app', error: 'app' } } })
  assert.deepEqual(legacy.value.config.categories, { task: 'system', error: 'system', update: 'off' }, 'legacy in-app levels migrate to system notifications')
  assert.equal('topmost' in legacy.value.config, false)
  assert.equal('accent' in legacy.value.config, false)
  const launchesBeforeTest = launches.length
  const test = await call('test', { sessionId: 'notification-target' })
  assert.deepEqual(test.value, { ok: true, mode: 'system', queued: true })
  const poll = response()
  routes.get('/dsh-task-toast/poll').handler(request('GET', '/dsh-task-toast/poll?since=0'), poll)
  await poll.completion
  const queued = poll.value.items.at(-1)
  assert.equal(queued.delivery, 'system', 'test notifications use the real system-notification path')
  assert.equal(queued.sessionId, 'notification-target')
  assert.equal(launches.length, launchesBeforeTest, 'delivering a notification starts no child process')
  assert.ok(launches.every((entry) => entry.file === process.env.DSH_NODE_EXECUTABLE), 'only Desktop activation may start a process')
  console.log('PASS Host navigation: DSH route admission, retired card routes, legacy migration, system-only delivery without child processes')
} finally {
  for (const stop of disposers) stop()
  childProcess.spawn = originalSpawn
  syncBuiltinESMExports()
  if (oldProfile === undefined) delete process.env.DSH_PROFILE
  else process.env.DSH_PROFILE = oldProfile
  if (oldExecutable === undefined) delete process.env.DSH_NODE_EXECUTABLE
  else process.env.DSH_NODE_EXECUTABLE = oldExecutable
}
