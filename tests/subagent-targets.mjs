import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import staticHost from '../lib/index.js'

const savedLocal = process.env.LOCALAPPDATA
const directory = mkdtempSync(join(tmpdir(), 'dsh-tt-parent-targets-'))
process.env.LOCALAPPDATA = directory
const dynamicSource = readFileSync(new URL('../dynamic/host.body.js', import.meta.url), 'utf8')

async function verify(label, isStatic) {
  const routes = new Map()
  const handlers = new Map()
  const events = new Map()
  const disposers = []
  const connection = { requestRejection: () => undefined }
  const ctx = {
    connection,
    timer: { timeout: () => () => {} },
    webServer: { register(spec) { routes.set(spec.path, spec); return () => routes.delete(spec.path) } },
    get(name) { return name === 'connection' ? connection : undefined },
    on(name, handler) { events.set(name, handler) },
    effect(action) { const stop = action(); if (typeof stop === 'function') disposers.push(stop) },
  }
  async function call(name, body) {
    if (!isStatic) return handlers.get('tt/' + name)(name === 'poll' ? { since: 0 } : body)
    const req = new EventEmitter()
    req.url = '/dsh-task-toast/' + name
    req.method = body ? 'POST' : 'GET'
    req.headers = { host: '127.0.0.1:1234', 'content-type': 'application/json' }
    req.socket = { remoteAddress: '127.0.0.1' }
    req.destroy = () => {}
    const on = req.on
    req.on = function(event, handler) {
      on.call(this, event, handler)
      if (event === 'end') queueMicrotask(() => { this.emit('data', Buffer.from(JSON.stringify(body))); this.emit('end') })
      return this
    }
    let result
    const res = { writeHead(code) { assert.equal(code, 200) }, end(text) { result = JSON.parse(text) } }
    await routes.get('/dsh-task-toast/' + name).handler(req, res)
    return result
  }
  try {
    const host = isStatic ? staticHost : new Function('harness', dynamicSource)({ handle(name, handler) { handlers.set(name, handler) } })
    host.apply(ctx)
    await call('config', { config: { showSummary: false, onlyOtherSessions: false, categories: { task: 'system', error: 'app', update: 'off' }, topmost: { mode: 'off' } } })
    for (const info of [
      { id: label + '-child', parentSessionId: 'direct-parent', local: true, stopReason: 'completed' },
      { id: label + '-failed-child', parentSessionId: 'direct-parent', local: true, stopReason: 'error' },
      { id: label + '-external', parentSessionId: 'external-parent', local: false, stopReason: 'completed' },
      { id: label + '-missing-parent', local: true, stopReason: 'completed' },
    ]) events.get('subagent/end')(info)
    await new Promise((resolve) => setImmediate(resolve))
    const polled = await call('poll')
    const history = await call('history')
    for (const items of [polled.items, history.items]) {
      for (const suffix of ['-child', '-failed-child']) {
        const item = items.find((entry) => entry.sessionId === label + suffix)
        assert.ok(item, label + ': source must survive through queue/history')
        assert.deepEqual(item.sessionTarget, { parentSessionId: 'direct-parent', childSessionId: label + suffix, mode: 'unknown' })
      }
      for (const suffix of ['-external', '-missing-parent']) {
        const item = items.find((entry) => entry.sessionId === label + suffix)
        assert.ok(item)
        assert.equal(item.sessionTarget, undefined, label + ': never manufacture a local child address')
      }
    }
    console.log('PASS ' + label + ': trusted local parent address reaches poll/history; external or missing parents are not guessed')
  } finally { for (const stop of disposers.reverse()) stop() }
}
try { await verify('static', true); await verify('dynamic', false) }
finally {
  if (savedLocal === undefined) delete process.env.LOCALAPPDATA
  else process.env.LOCALAPPDATA = savedLocal
  assert.ok(directory.startsWith(join(tmpdir(), 'dsh-tt-parent-targets-')))
  rmSync(directory, { recursive: true, force: true })
}
