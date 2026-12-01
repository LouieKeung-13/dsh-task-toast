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
  queueMicrotask(() => {
    if (file === 'powershell') child.stdout.emit('data', '{"stage":"shown"}\n')
    else child.emit('exit', 0)
  })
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
  const deprecated = await call('card-action', { id: 'forged', action: 'view' }, { 'x-dsh-task-toast': 'card-action' })
  assert.equal(deprecated.code, 410, 'native card HTTP callbacks are retired after admission')
  await call('config', { config: { topmost: { mode: 'card' }, categories: { task: 'app', error: 'off' } } })
  const test = await call('test', { sessionId: 'card-target' })
  assert.equal(test.value.carded, true)
  const card = launches.find((entry) => entry.file === 'powershell')
  assert.ok(card, 'the native card child was started')
  assert.equal(card.args.includes('-SessionId'), false, 'session targets remain in the Host process')
  assert.equal(card.args.includes('-CallbackUrl'), false, 'native cards receive no loopback HTTP callback')
  const poll = response()
  const waiting = routes.get('/dsh-task-toast/poll').handler(request('GET', '/dsh-task-toast/poll?since=1'), poll)
  let pollResolved = false
  const pollCompletion = poll.completion.then((value) => { pollResolved = true; return value })
  card.child.stdout.emit('data', '{"type":"card-action","action":')
  await Promise.resolve()
  assert.equal(pollResolved, false, 'a partial JSON line must not trigger a card action')
  card.child.stdout.emit('data', '"spoof","sessionId":"forged-session"}\n{"type":"card-action","action":"view","sessionId":"forged-session"}\n{"type":"card-action","action":"later"}\n')
  const result = await pollCompletion
  await waiting
  assert.ok(Array.isArray(result.items), 'waiting Client requires an array, not a single item')
  assert.equal(result.items[0].kind, 'card-view')
  assert.equal(result.items[0].sessionId, 'card-target')
  assert.equal(result.items[0].activation.ok, true)
  for (const stop of disposers) stop()
  assert.equal(card.child.killed, true, 'disposing Host must also close a card after its shown event')
  console.log('PASS Host navigation: DSH route admission, deprecated callback rejection, split/chained pipe actions, trusted target and card cleanup')
} finally {
  for (const stop of disposers) stop()
  childProcess.spawn = originalSpawn
  syncBuiltinESMExports()
  if (oldProfile === undefined) delete process.env.DSH_PROFILE
  else process.env.DSH_PROFILE = oldProfile
  if (oldExecutable === undefined) delete process.env.DSH_NODE_EXECUTABLE
  else process.env.DSH_NODE_EXECUTABLE = oldExecutable
}
