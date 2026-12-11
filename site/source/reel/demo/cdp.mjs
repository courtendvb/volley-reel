// Minimal Chrome DevTools Protocol client for driving the built app (no extra packages: Node's
// own fetch and WebSocket). launch() starts out/ with a debugging port and a separate settings
// folder, so a demo run never touches the everyday settings or recent-project list.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const PORT = 9333
const sleep = ms => new Promise(r => setTimeout(r, ms))

export async function launch({ userData, env = {}, args = [] }) {
  const electron = createRequire(join(ROOT, 'package.json'))('electron')
  const proc = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir=${userData}`, ...args], {
    cwd: ROOT, env: { ...process.env, ELECTRON_RENDERER_URL: '', ...env }, stdio: 'ignore',
  })
  let page
  for (let i = 0; i < 100 && !page; i++) {
    await sleep(300)
    try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page') } catch {}
  }
  if (!page) throw new Error('the app did not open a debugging port')
  const c = await connect(page.webSocketDebuggerUrl)
  c.proc = proc
  return c
}

async function connect(url) {
  const ws = new WebSocket(url)
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
  let id = 0
  const waiting = new Map(), handlers = new Map()
  ws.onmessage = m => {
    const d = JSON.parse(m.data)
    if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result) }
    else if (d.method) (handlers.get(d.method) || []).forEach(h => h(d.params))
  }
  const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; waiting.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params })) })
  const on = (method, h) => handlers.set(method, [...(handlers.get(method) || []), h])
  const evaluate = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }
  return { send, on, evaluate, close: () => ws.close() }
}
