import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import host from '../lib/index.js'

const savedLocal = process.env.LOCALAPPDATA
const temp = mkdtempSync(join(tmpdir(), 'dsh-tt-http-access-'))
process.env.LOCALAPPDATA = temp
const routes = new Map()
const disposers = []
const timers = []
let rejectionBehavior = () => undefined
const connection = { requestRejection(request) { return rejectionBehavior(request) } }
const ctx = {
  connection,
  timer: { timeout(fn, ms) { timers.push({ fn, ms }); return () => {} } },
  webServer: { register(spec) { routes.set(spec.path, spec); return () => routes.delete(spec.path) } },
  get(name) { return name === 'connection' ? ctx.connection : undefined },
  on() {},
  effect(fn) { const stop = fn(); if (typeof stop === 'function') disposers.push(stop); return stop },
}

function makeRequest(path, method = 'POST') {
  const req = new EventEmitter()
  Object.assign(req, {
    method,
    url: path,
    headers: { host: '127.0.0.1:43127', origin: 'http://127.0.0.1:43127', 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
    reads: 0,
    destroy() {},
  })
  const on = req.on
  req.on = function(name, handler) { this.reads++; return on.call(this, name, handler) }
  return req
}
function makeResponse() {
  return {
    code: null,
    value: null,
    writeHead(code) { this.code = code },
    end(text) { this.value = JSON.parse(String(text)) },
  }
}
async function invoke(path, method) {
  const route = routes.get(path)
  assert.ok(route, 'missing registered route ' + path)
  const request = makeRequest(path, method)
  const response = makeResponse()
  await route.handler(request, response)
  return { request, response }
}

const methods = new Map([
  ['/dsh-task-toast/state', 'GET'], ['/dsh-task-toast/config', 'POST'],
  ['/dsh-task-toast/activate', 'POST'], ['/dsh-task-toast/active', 'POST'],
  ['/dsh-task-toast/test', 'POST'], ['/dsh-task-toast/poll', 'GET'],
  ['/dsh-task-toast/version', 'GET'], ['/dsh-task-toast/check-update', 'POST'],
  ['/dsh-task-toast/update', 'POST'], ['/dsh-task-toast/topmost', 'POST'],
  ['/dsh-task-toast/card-action', 'POST'], ['/dsh-task-toast/card', 'POST'],
  ['/dsh-task-toast/history', 'GET'], ['/dsh-task-toast/history/clear', 'POST'],
])
try {
  host.apply(ctx)
  assert.deepEqual(new Set(routes.keys()), new Set(methods.keys()), 'all fourteen routes are wrapped')

  for (const status of [401, 403]) {
    rejectionBehavior = () => status
    for (const [path, method] of methods) {
      const { request, response } = await invoke(path, method)
      assert.equal(response.code, status, path + ' must preserve Connection rejection status')
      assert.deepEqual(response.value, { ok: false }, path + ' must not expose internal auth details')
      assert.equal(request.reads, 0, path + ' must reject before reading a body or registering a waiter')
    }
  }

  const failClosed = [
    ['missing connection', () => { ctx.connection = undefined; return undefined }],
    ['missing method', () => { ctx.connection = {}; return undefined }],
    ['throws', () => { ctx.connection = { requestRejection() { throw new Error('private detail') } }; return undefined }],
    ['false is not admission', () => { ctx.connection = { requestRejection() { return false } }; return undefined }],
    ['null is not admission', () => { ctx.connection = { requestRejection() { return null } }; return undefined }],
    ['promise is not admission', () => { ctx.connection = { requestRejection() { return Promise.resolve(undefined) } }; return undefined }],
  ]
  for (const [label, setup] of failClosed) {
    setup()
    for (const [path, method] of methods) {
      const { request, response } = await invoke(path, method)
      assert.equal(response.code, 503, label + ': ' + path + ' must fail closed')
      assert.deepEqual(response.value, { ok: false, error: 'access-check-unavailable' })
      assert.equal(request.reads, 0, label + ': ' + path + ' must not touch the body')
    }
  }

  ctx.connection = connection
  rejectionBehavior = (request) => {
    assert.ok(request.headers.host)
    return undefined
  }
  const version = await invoke('/dsh-task-toast/version', 'GET')
  assert.equal(version.response.code, 200, 'only undefined from the actual DSH admission function allows a route')
  const retired = await invoke('/dsh-task-toast/card-action', 'POST')
  assert.equal(retired.response.code, 410, 'the legacy card callback is unavailable even to authenticated callers')
  assert.equal(retired.request.reads, 0, 'the retired route never parses a caller-supplied body')
  console.log('PASS HTTP admission: all routes require requestRejection; 401/403 and every unavailable or invalid guard fail closed before effects')
} finally {
  for (const stop of disposers.reverse()) { try { stop() } catch {} }
  if (savedLocal === undefined) delete process.env.LOCALAPPDATA
  else process.env.LOCALAPPDATA = savedLocal
  rmSync(temp, { recursive: true, force: true })
}
