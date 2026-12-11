// Records a scripted walk through the app for the vertical (9:16) reel of the newer features: the sub court's
// area pick (the list keeps to the plays in a box, a click plays one) and オート・ズーム. Same capture as
// record.mjs (the page's own frames plus a log of clicks, zooms and captions); make_vertical.py lays it out.
//
// Usage: node record_vertical.mjs <outDir>   (env DEMO_USERDATA, DEMO_PROJECT: a COPY of a project; DEMO_LANG ja|en)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, launch } from './cdp.mjs'

const LANG = process.env.DEMO_LANG || 'ja'
const EN = LANG === 'en' ? Object.assign({}, ...(await Promise.all(['src/shared/i18n-en.ts', 'src/internal/i18n-en.ts']
  .map(f => import(pathToFileURL(join(ROOT, f)).href)))).flatMap(m => Object.values(m).filter(v => typeof v === 'object'))) : {}
const L = ja => (LANG === 'en' ? EN[ja] ?? ja : ja)
const SAY = {
  ja: { area: ['コートで範囲を囲むだけ', 'そこに打ったアタックだけが一覧に'], list: (a, b) => [`${a}本 → ${b}本`, 'クリックすれば、すぐその映像へ'],
    zoom: ['オート・ズーム', 'ボールに触る瞬間、その選手に寄る'], next: ['次のプレーも、自動で', 'スコアボードと字幕はそのまま'] },
  en: { area: ['Draw a box on the court', 'only the attacks hit there stay in the list'], list: (a, b) => [`${a} plays → ${b}`, 'click one and its video plays'],
    zoom: ['Auto zoom', 'closes in on the player at the touch'], next: ['Every play, automatically', 'scoreboard and captions stay put'] },
}[LANG]

const out = process.argv[2]
const W = 1600, H = 900, SCALE = 2
rmSync(join(out, 'frames'), { recursive: true, force: true })
mkdirSync(join(out, 'frames'), { recursive: true })

const c = await launch({
  userData: process.env.DEMO_USERDATA,
  env: { VR_LIBRARY: 'C:\\video', VR_LANG: LANG, VR_PROJECT: process.env.DEMO_PROJECT },
  args: ['--force-device-scale-factor=2'],
})
await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: false })
await sleep(3000)

const frames = [], events = []
let t0 = 0
const now = () => (Date.now() - t0) / 1000
c.on('Page.screencastFrame', ({ data, sessionId, metadata }) => {
  const i = frames.length
  writeFileSync(join(out, 'frames', `${String(i).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'))
  frames.push({ i, t: metadata.timestamp })
  c.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await c.send('Page.enable')

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }
let slowF = 1
const wait = ms => sleep(ms * slowF)
const HOOK = `(() => { if (window.__demo) return
  const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate')
  window.__demo = { slow: 1 }
  Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', { configurable: true,
    get() { return d.get.call(this) * window.__demo.slow }, set(v) { d.set.call(this, v / window.__demo.slow) } })
  window.__demoSlow = f => { const vs = [...document.querySelectorAll('video')], rates = vs.map(v => v.playbackRate)
    window.__demo.slow = f; vs.forEach((v, i) => { v.playbackRate = rates[i] }) }
})()`
async function slow(f) { await c.evaluate(`__demoSlow(${f})`); slowF = f; log({ type: 'warp', factor: f }) }
async function box(expr) {
  const r = await c.evaluate(`(() => { const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height] })()`)
  if (!r) throw new Error('not found: ' + expr)
  return r
}
const byText = (text, sel = 'button') => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.offsetParent && e.textContent.trim() === ${JSON.stringify(text)})`
const log = e => { events.push({ t: now(), ...e }); console.log(JSON.stringify(events.at(-1))) }
async function click(expr, { move = 0.7, after = 900 } = {}) {
  const [x, y, w, h] = await box(expr)
  const cx = x + w / 2, cy = y + h / 2
  log({ type: 'move', x: cx, y: cy, dur: move * slowF })
  await wait(move * 1000)
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy })
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 })
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 })
  log({ type: 'click', x: cx, y: cy })
  await wait(after)
}
async function drag(pts, { dur = 0.9, after = 600 } = {}) {
  log({ type: 'move', x: pts[0][0], y: pts[0][1], dur: 0.6 * slowF })
  await wait(600)
  const ev = (type, [x, y], extra = {}) => c.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1, ...extra })
  await ev('mouseMoved', pts[0], { buttons: 0, button: 'none' })
  await ev('mousePressed', pts[0])
  log({ type: 'drag', path: pts, dur: dur * slowF })
  const steps = 18
  for (let i = 1; i <= steps; i++) {
    const u = i / steps, seg = u * (pts.length - 1), j = Math.min(Math.floor(seg), pts.length - 2), f = seg - j
    await ev('mouseMoved', [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f])
    await wait(dur * 1000 / steps)
  }
  await ev('mouseReleased', pts.at(-1))
  await wait(after)
}
// The lower pane's camera: the part of the app the hand works in (CSS px).
const ui = rect => log({ type: 'ui', rect })
const uiOn = async (expr, pad = 12) => { const [x, y, w, h] = await box(expr); ui([x - pad, y - pad, w + 2 * pad, h + 2 * pad]) }
const say = (head, sub = '') => log({ type: 'caption', head, sub })

process.on('uncaughtException', e => { console.error(e); c.proc.kill(); process.exit(1) })
process.on('unhandledRejection', e => { console.error(e); c.proc.kill(); process.exit(1) })

// ---- the script ----
const VIDEO = `document.querySelector('video')`
const COURT = `document.querySelector('svg.analysis-court-svg')`
// a row of the play list on the left, by its text
const ROW = re => `[...document.querySelectorAll('div,li')].find(e => e.offsetParent && e.offsetHeight < 40 && e.offsetHeight > 20 && e.getBoundingClientRect().x < 20 && ${re}.test(e.textContent))`
const AUTOZOOM = `[...document.querySelectorAll('.court-bar label')].find(l => l.offsetParent && l.textContent.trim() === ${JSON.stringify(L('オート・ズーム'))})`
const SLOW = 4
// the sub court's count, "16 / 269"
const COUNT = `[...document.querySelectorAll('span,strong,div')].filter(e => e.offsetParent && e.getBoundingClientRect().y > 330 && /^[0-9]+ *[/] *[0-9]+$/.test(e.textContent.trim())).map(e => e.textContent.trim().split('/').map(Number)).at(-1)`
// both first set (the second set has a ZUIDBERG kill at 08-06 too)
const PLAY1 = ROW(`/S1\\s*06-05.*RYCHLICKI.*Kill/`), PLAY2 = ROW(`/S1\\s*08-06.*ZUIDBERG.*Kill/`)

// Setup, before the camera rolls: the grid off (it stays on the picture otherwise)
await c.evaluate(`(() => { const i = [...document.querySelectorAll('label')].find(l => l.offsetParent && l.textContent.trim() === ${JSON.stringify(L('グリッド'))})?.querySelector('input'); if (i && i.checked) i.click() })()`)
await sleep(500)
await c.evaluate(HOOK)
await c.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W * SCALE, maxHeight: H * SCALE })
t0 = Date.now()
log({ type: 'video', rect: await box(VIDEO) })

// 1. the sub court: attacks, the analysis mode, a box in the far right corner
say(...SAY.area)
ui([0, 120, 430, 360])
await wait(1200)
await click(byText('Attack'), { after: 500 })
// the sub court's mode switch (in English its "Analysis" shares its name with the top bar's)
await click(`[...document.querySelectorAll('[role=radiogroup] button')].find(e => e.offsetParent && e.textContent.trim() === ${JSON.stringify(L('詳細分析'))})`, { move: 0.6, after: 700 })
{ const [x, y, w, h] = await box(COURT); ui([x - 20, y - 30, w + 40, h * 0.45]) } // the far half, where the box goes
await wait(800)
{
  const [x, y, w, h] = await box(COURT)
  // a small box in the far court's back left, just taking in both kills' landings
  const P = (u, v) => [x + w * u, y + h * v]
  await drag([P(0.247, 0.162), P(0.432, 0.230)], { dur: 1.0, after: 1400 })
}
const [kept, all] = await c.evaluate(COUNT)
console.log('count', kept, all)
// 2. the list: 16 plays; click a kill and it plays
say(...SAY.list(all, kept))
ui([0, 185, 430, 300])
await wait(1300)
await click(PLAY1, { after: 300 })
await slow(SLOW)
await wait(3600)
await slow(1)

// 3. オート・ズーム on the 表示 tab
say(...SAY.zoom)
{ const [x, y] = await box(byText(L('表示'))); ui([x - 200, y - 80, 420, 200]) }
await wait(500)
await click(byText(L('表示')), { after: 500 })
{ const [x, y, w, h] = await box(AUTOZOOM); ui([x + w / 2 - 170, y + h / 2 - 90, 420, 180]) }
await wait(700)
if (await c.evaluate(`!document.querySelector('video').paused`)) await c.evaluate(`document.querySelector('.transport button').click()`)
await click(AUTOZOOM, { after: 600 })
// the zoom from 1.4 s before the touch, for 2.7 s: it closes in during the clip, not from its first frame
for (const [label, v] of [['ズームを触る何秒前から始めるか', '1.4'], ['ズームを何秒間出すか', '2.7']])
  await c.evaluate(`(() => { const e = document.querySelector('input[aria-label="${L(label)}"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '${v}'); e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
await wait(700)
ui([0, 185, 430, 300])
await click(PLAY1, { after: 100 })
await slow(SLOW)
await wait(5200)
await slow(1)

// 4. the next play, zoomed too
say(...SAY.next)
await click(PLAY2, { after: 100 })
await slow(SLOW)
await wait(5200)
await slow(1)

await c.send('Page.stopScreencast')
const end = now()
await sleep(300)
writeFileSync(join(out, 'events.json'), JSON.stringify({ lang: LANG, size: [W, H], scale: SCALE, end, wallStart: t0 / 1000, frames, events }, null, 1))
console.log(`${frames.length} frames, ${end.toFixed(1)} s`)
c.proc.kill()
process.exit(0)
