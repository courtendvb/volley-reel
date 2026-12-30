// npm run check:start (CI runs it on every push and pull request): packs the built out/ the way a release is
// packed, starts that app and looks at it. What it is there to catch is an app that doesn't start: 1.0.7 went out
// with modules missing from its asar, and the copies that updated to it could not even update again.
//
// It never reaches anyone: the app is packed without the update source (it can't find, fetch or install one),
// with a settings folder of its own and the start record off. An app that has an update source is refused, as
// it could put an update in place of the copy installed on this computer.
//
// node scripts/start-check.mjs [folder of an unpacked app]: that one, instead of packing.
import { fork, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { missingInAsar } from './asar-deps.mjs'
import { faults } from './start-check-log.mjs'

const START_MS = 60_000, CLOSE_MS = 20_000
const wait = ms => new Promise(r => setTimeout(r, ms))
const say = m => console.log(`[start-check] ${m}`)

async function pack() {
  const { build, Arch, Platform } = await import('electron-builder')
  const output = 'release/start-check'
  rmSync(output, { recursive: true, force: true })
  await build({ targets: Platform.WINDOWS.createTarget('dir', Arch.x64), publish: 'never', config: { extends: 'electron-builder.yml', publish: null, directories: { output } } })
  return join(output, 'win-unpacked')
}

// What the page shows, over the debugging port the app was started with (0: a free one, written in `dir`).
async function look(dir) {
  const file = join(dir, 'DevToolsActivePort')
  if (!existsSync(file)) return null
  const port = readFileSync(file, 'utf8').split('\n')[0].trim()
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(3000) })).json()).find(t => t.type === 'page' && t.url.includes('index.html'))
  if (!target) return null
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, fail) => { ws.onopen = done; ws.onerror = () => fail(new Error('no answer from the page')) })
  const ask = expression => new Promise((done, fail) => {
    ws.onmessage = e => done(JSON.parse(e.data).result?.result?.value)
    setTimeout(() => fail(new Error('no answer from the page')), 3000).unref()
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }))
  })
  return { ask, close: () => ws.close() }
}

// The app started as a user would, looked at, and closed with its window. Returns what is wrong with it.
async function start(exe) {
  const dir = mkdtempSync(join(tmpdir(), 'vr-start-check-')), wrong = []
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ usagePing: false, lang: 'en' }))
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const app = spawn(exe, [`--user-data-dir=${dir}`, '--remote-debugging-port=0'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = '', code
  for (const s of [app.stdout, app.stderr]) s.on('data', b => { out = (out + b).slice(-8000) })
  const ended = new Promise(done => { app.on('exit', c => { code = c; done() }); app.on('error', e => { code = String(e); done() }) })
  const log = () => { const f = join(dir, 'logs', 'error.log'); return existsSync(f) ? readFileSync(f, 'utf8') : '' }
  try {
    let page = null, text = '', shown = false
    for (const until = Date.now() + START_MS; Date.now() < until && code === undefined && !shown; await wait(500)) {
      try {
        page ??= await look(dir)
        text = (await page?.ask('document.getElementById("root")?.innerText ?? ""')) ?? ''
        shown = text.trim().length > 50
      } catch { page = null } // not up yet
    }
    if (!shown) wrong.push(code === undefined ? `nothing on the screen after ${START_MS / 1000} s` : `ended by itself while starting (${code})`)
    else {
      await wait(2000) // what goes wrong right after
      if (await page.ask('!!document.querySelector("#root > [role=alert]")')) wrong.push(`the error screen: ${text.slice(0, 300)}`)
      say(`the screen is up: ${text.trim().split('\n').slice(0, 3).join(' / ')}`)
      await page.ask('setTimeout(() => window.close(), 0), true')
      page.close()
      await Promise.race([ended, wait(CLOSE_MS)])
      if (code !== 0) wrong.push(code === undefined ? `still running ${CLOSE_MS / 1000} s after its window was closed` : `ended with ${code}`)
    }
    if (!log()) wrong.push('no error.log was written')
    wrong.push(...faults(log()))
    if (wrong.length) say(`what the app said:\n${out.trim() || '(nothing)'}\n--- error.log\n${log().trim() || '(none)'}`)
  } finally {
    if (code === undefined) { spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F']); await Promise.race([ended, wait(5000)]) }
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }) } catch { /* the system's temporary folder */ }
  }
  return wrong
}

// The process that reads the video (src/main/modelProcess.ts) loads from inside the asar and answers. There is no
// model to open here, so what it answers is that. (In plain JSON: Node here and Electron's differ in the other form.)
async function readingProcess(exe, asar) {
  if (!existsSync('src/main/modelHost.ts')) return []
  const p = fork(join(asar, 'out', 'main', 'modelHost.js'), [], { execPath: exe, execArgv: [], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] })
  let err = ''
  p.stderr.on('data', b => { err += b })
  p.send({ id: 1, setup: { kind: 'people', from: join(asar, 'package.json'), model: 'none', plain: 'none', threads: 1, cpu: true } }, () => {})
  const answer = await Promise.race([new Promise(done => p.on('message', done)), new Promise(done => p.on('exit', c => done(`ended (${c}) ${err.slice(0, 500)}`))), wait(20_000).then(() => 'no answer')])
    .finally(() => p.kill('SIGKILL'))
  if (answer?.id === 1 && /onnxruntime-node/.test(answer.error)) { say('the reading process answers'); return [] }
  return [`the reading process: ${typeof answer === 'string' ? answer : JSON.stringify(answer)}`]
}

const app = resolve(process.argv[2] ?? await pack()), exe = join(app, 'volley-reel.exe'), asar = join(app, 'resources', 'app.asar')
if (existsSync(join(app, 'resources', 'app-update.yml'))) {
  console.error(`${app} has an update source (app-update.yml): started here, it could replace the app installed on this computer. Not started.`)
  process.exit(2)
}
const missing = missingInAsar(asar), wrong = missing.length ? [`modules missing from the app: ${missing.join(', ')}`] : []
wrong.push(...await start(exe), ...await readingProcess(exe, asar))
if (wrong.length) { console.error(`[start-check] FAILED\n- ${wrong.join('\n- ')}`); process.exit(1) }
say('ok')
process.exit(0)
