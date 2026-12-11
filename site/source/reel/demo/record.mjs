// Records a scripted walk through the app for the YouTube demo: the page's own frames (DevTools
// screencast, so no desktop or window frame shows) plus a log of every click and zoom, which
// make_demo.py turns into the camera moves, the drawn cursor and the captions.
//
// Usage: node record.mjs <outDir>   (env DEMO_USERDATA, DEMO_PROJECT: a COPY of a project, as the
// script edits its scenes; DEMO_LANG: ja (default) or en). Writes <outDir>/frames/*.jpg and <outDir>/events.json.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, launch } from './cdp.mjs'

// The app's language, and what the script looks for and says in it. UI labels are found by their
// Japanese source text, turned into English with the app's own tables.
const LANG = process.env.DEMO_LANG || 'ja'
const EN = LANG === 'en' ? Object.assign({}, ...(await Promise.all(['src/shared/i18n-en.ts', 'src/internal/i18n-en.ts']
  .map(f => import(pathToFileURL(join(ROOT, f)).href)))).flatMap(m => Object.values(m).filter(v => typeof v === 'object'))) : {}
const L = ja => (LANG === 'en' ? EN[ja] ?? ja : ja)
const SAY = {
  ja: { intro: ['試合の動画と、スカウトデータ', 'DVW も VSM も、読み込むだけで全プレーが一覧に'], filter: ['見たいプレーを、ワンクリックで絞り込み'],
    auto: ['スコア・選手名は自動で表示'], headline: ['見出しを入れて'], headlineText: '#14 Chinchilla F. のスパイク',
    ring: ['白い〇で囲って、'], pulse: ['パルスをつけて、'], anim: ['図形にアニメーションも'], court: ['ヒートマップや落下点も', 'チェックを入れるだけ'] },
  en: { intro: ['Match video + scout data', 'DVW or VSM: load it and every play is listed'], filter: ['Find the plays you want in one click'],
    auto: ['Score and player names, automatically'], headline: ['Add a headline'], headlineText: '#14 Chinchilla F. spike',
    ring: ['Circle it in white,'], pulse: ['add a pulse,'], anim: ['and animate your shapes'], court: ['Heatmaps and landing dots too', 'just tick the boxes'] },
}[LANG]

const out = process.argv[2]
const W = 1600, H = 900, SCALE = 2 // CSS px; frames come out 3200x1800, sharp enough to zoom into
rmSync(join(out, 'frames'), { recursive: true, force: true })
mkdirSync(join(out, 'frames'), { recursive: true })

const c = await launch({
  userData: process.env.DEMO_USERDATA,
  env: { VR_LIBRARY: 'C:\\video', VR_LANG: LANG, VR_PROJECT: process.env.DEMO_PROJECT },
  args: ['--force-device-scale-factor=2'], // else the screencast stays at CSS size
})
await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: false })
await sleep(3000)

// ---- capture ----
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

// ---- helpers ----
function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }
// Slow motion while recording: the match video runs `slowF` times slower, so the screencast catches
// that many more frames of it; make_demo.py speeds those stretches back up (the 'warp' events).
// Script waits are in film time, so they stretch with it.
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
// A visible element's box (CSS px) by a JS expression that returns the element.
async function box(expr) {
  const r = await c.evaluate(`(() => { const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height] })()`)
  if (!r) throw new Error('not found: ' + expr)
  return r
}
const byText = (text, sel = 'button') => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.offsetParent && e.textContent.trim() === ${JSON.stringify(text)})`
const byTextLast = (text, sel = 'button') => `[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.offsetParent && e.textContent.trim() === ${JSON.stringify(text)}).at(-1)`
const byStart = (text, sel) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.offsetParent && e.textContent.trim().startsWith(${JSON.stringify(text)}))`
const log = e => { events.push({ t: now(), ...e }); console.log(events.at(-1)) }
// Moves the (drawn) cursor there, then clicks: the move takes `move` seconds in the film.
async function click(expr, { move = 0.7, after = 900, label } = {}) {
  const [x, y, w, h] = await box(expr)
  const cx = x + w / 2, cy = y + h / 2
  log({ type: 'move', x: cx, y: cy, dur: move * slowF, label })
  await wait(move * 1000)
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy })
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 })
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 })
  log({ type: 'click', x: cx, y: cy, rect: [x, y, w, h] })
  await wait(after)
}
// Drags along points (CSS px) over `dur` film seconds, e.g. drawing a shape on the video.
async function drag(pts, { dur = 0.8, after = 600 } = {}) {
  log({ type: 'move', x: pts[0][0], y: pts[0][1], dur: 0.6 * slowF })
  await wait(600)
  const ev = (type, [x, y], extra = {}) => c.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1, ...extra })
  await ev('mouseMoved', pts[0], { buttons: 0, button: 'none' })
  await ev('mousePressed', pts[0])
  log({ type: 'drag', path: pts, dur: dur * slowF })
  const steps = 16
  for (let i = 1; i <= steps; i++) {
    const u = i / steps, seg = u * (pts.length - 1), j = Math.min(Math.floor(seg), pts.length - 2), f = seg - j
    await ev('mouseMoved', [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f])
    await wait(dur * 1000 / steps)
  }
  await ev('mouseReleased', pts.at(-1))
  await wait(after)
}
// Types into the focused field a character at a time.
async function type(text, { per = 90 } = {}) {
  for (const ch of text) { await c.send('Input.insertText', { text: ch }); await wait(per) }
}
const VK = { Enter: 13, Escape: 27 }
const key = async k => {
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: VK[k] })
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: VK[k] })
}
// A spot on the video, as fractions of its width and height -> CSS px.
const onVideo = async (fx, fy) => { const [x, y, w, h] = await box(`document.querySelector('video')`); return [x + w * fx, y + h * fy] }
// Glides the cursor to a field and ripples there without a real click (a <select> would open a native
// popup the screencast doesn't show), then sets the value the way React hears it.
async function point(expr) {
  const [x, y, w, h] = await box(expr)
  log({ type: 'move', x: x + w / 2, y: y + h / 2, dur: 0.6 * slowF }); await wait(600)
  log({ type: 'click', x: x + w / 2, y: y + h / 2, rect: [x, y, w, h] })
}
const setValue = (expr, v) => c.evaluate(`(() => { const e = (${expr}); const proto = e instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })()`)
const DRAW_IN = `document.querySelector('input[aria-label="${L('描くアニメーション')}"]')`
const EMPHASIS = `document.querySelector('select[aria-label="${L('目立たせる')}"]')`
async function clickAt([x, y], { move = 0.5, after = 200 } = {}) {
  log({ type: 'move', x, y, dur: move * slowF }); await wait(move * 1000)
  for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 })
  log({ type: 'click', x, y }); await wait(after)
}
const zoomRect = rect => log({ type: 'zoom', rect })
const zoom = async (expr, { pad = 24 } = {}) => { const [x, y, w, h] = await box(expr); log({ type: 'zoom', rect: [x - pad, y - pad, w + 2 * pad, h + 2 * pad] }) }
const unzoom = () => log({ type: 'unzoom' })
const say = (head, sub = '') => log({ type: 'caption', head, sub })
const hush = () => log({ type: 'caption', head: '' })

process.on('uncaughtException', e => { console.error(e); c.proc.kill(); process.exit(1) })
process.on('unhandledRejection', e => { console.error(e); c.proc.kill(); process.exit(1) })

// ---- the script ----
const VIDEO = `document.querySelector('video')`
// the sample attack (S1 0-0, GUA #14 Chinchilla F., kill): its first row in the scene, wherever it sits
const CLIP = `[...document.querySelectorAll('.clip-row:not(.slide-row)')].find(r => r.offsetParent && r.textContent.includes('00-00') && r.textContent.includes('Chinchilla') && /A.#/.test(r.textContent))`
const SLOW = 4
// the play/pause button
const PLAY = `document.querySelector('.transport button')`
const HEADLINE = `[...document.querySelectorAll('input')].find(i => i.offsetParent && i.placeholder === ${JSON.stringify(L('ここに入力すると、動画の中央上部に表示します'))})`
// Setup, before the camera rolls: the landing ripple comes 2 s before the (estimated) landing.
// Its fields only show with a clip picked, so pick the scene's first, set them, and go back to 編集.
await c.evaluate(`${CLIP}.click()`)
await sleep(600)
await c.evaluate(`${byText(L('表示'))}.click()`)
await sleep(600)
await setValue(`document.querySelector('select[aria-label="${L('着弾の演出の種類')}"]')`, 'ripple')
await setValue(`document.querySelector('input[aria-label="${L('波紋を着弾の何秒前に出すか')}"]')`, '2')
await sleep(300)
console.log('ripple:', await c.evaluate(`document.querySelector('select[aria-label="${L('着弾の演出の種類')}"]').value + ' / ' + document.querySelector('input[aria-label="${L('波紋を着弾の何秒前に出すか')}"]').value`))
if (!(await c.evaluate(`document.querySelector('video').paused`))) await c.evaluate(`document.querySelector('.transport button').click()`)
await c.evaluate(`${byText(L('編集'))}.click()`)
await sleep(800)
await c.evaluate(HOOK)
await c.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: W * SCALE, maxHeight: H * SCALE })
t0 = Date.now()

// 1. what goes in
say(...SAY.intro)
await wait(3500)
hush()

// 2. filter
say(...SAY.filter)
await zoom(`document.querySelector('.filters')`, { pad: 10 })
await click(byText('Attack'))
await click(byStart('#', '.filters button'))
await wait(900)
unzoom()
await click(byText(L('結果をシーンに追加')), { after: 1200 })
hush()

// 3. play: score and name come on by themselves
await click(CLIP, { after: 200 })
await slow(SLOW)
say(...SAY.auto)
await zoom(VIDEO, { pad: 8 })
await wait(3200)
await slow(1)
hush()

// 4. a headline
say(...SAY.headline)
{
  const [vx, vy, vw, vh] = await box(VIDEO), [ix, iy, iw, ih] = await box(HEADLINE)
  zoomRect([Math.min(vx, ix) - 10, vy - 10, Math.max(vx + vw, ix + iw) - Math.min(vx, ix) + 20, iy + ih - vy + 20])
}
await click(HEADLINE, { after: 200 })
await type(SAY.headlineText)
await key('Enter')
await wait(1800)
hush()

// 5. shapes: pause on the hit, ring the hitter in white, make it draw itself in and pulse
await click(byText(L('図形・コメント')), { after: 400 })
if (!(await c.evaluate(`document.querySelector('video').paused`))) await click(PLAY, { after: 200 })
// seek through the transport's range input (the app keeps its own playhead), checked against the
// time it shows: the hitter in the air
const SEEK = sec => `(() => { const r = document.querySelector('.transport input[type=range]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, String(${sec})); r.dispatchEvent(new Event('input', { bubbles: true })) })()`
const shown = async () => c.evaluate(`(() => { const [h, m, s] = document.querySelector('.transport .time').textContent.split('/')[0].trim().split(':').map(Number); return h * 3600 + m * 60 + s })()`)
async function seekTo(want) {
  let at = want
  for (let i = 0; i < 3; i++) { await c.evaluate(SEEK(at)); await sleep(250); const d = (await shown()) - want; console.log('seek', at, 'shows off by', d.toFixed(2)); if (Math.abs(d) < 0.15) break; at -= d }
}
const HIT = 211.3
await seekTo(HIT)
await wait(500)
say(...SAY.ring)
{
  const [vx, vy, vw] = await box(VIDEO), [, ty, , th] = await box(byText('○'))
  zoomRect([vx - 10, vy - 10, vw + 20, ty + th - vy + 20])
}
await wait(600)
await click(`document.querySelectorAll('.ann-swatches')[0].querySelectorAll('button')[1]`, { move: 0.5, after: 200 }) // white: red vanishes on the court
await click(byText('○'), { after: 300 })
await drag([await onVideo(0.555, 0.30), await onVideo(0.665, 0.56)])
// the circle is selected now: its 表示 fields sit lower down, so widen the shot to take them in
say(...SAY.pulse)
{
  const [vx, vy, vw] = await box(VIDEO), [ex, ey, ew, eh] = await box(EMPHASIS), [dx] = await box(DRAW_IN)
  const x0 = Math.min(vx, dx) - 10, x1 = Math.max(vx + vw, ex + ew) + 10
  zoomRect([x0, vy - 10, x1 - x0, ey + eh - vy + 20])
}
await point(DRAW_IN)
await setValue(DRAW_IN, '0.8')
await point(EMPHASIS)
await setValue(EMPHASIS, 'pulse')
await wait(900)
await click(byText(L('選択')), { move: 0.5, after: 100 })
await clickAt(await onVideo(0.12, 0.86)) // an empty spot: drops the selection handles
// play the clip again from its start: the circle draws itself in there, then pulses through the hit
await slow(SLOW)
say(...SAY.anim)
await zoom(VIDEO, { pad: 8 })
await click(CLIP, { after: 100 })
if (await c.evaluate(`document.querySelector('video').paused`)) { console.log('clip did not start; pressing play in the page'); await c.evaluate(`document.querySelector('.transport button').click()`) }
await wait(4800)
await slow(1)
unzoom()
hush()

// 6. the court: heatmap + landing points
await click(byText(L('表示')), { after: 500 })
await click(byTextLast(L('アタック')), { after: 500 }) // the last: in English the filter's Attack comes first
say(...SAY.court)
await click(byText(L('ヒートマップ'), 'label'), { after: 300 })
await click(byText(L('落下点'), 'label'), { after: 200 })
await slow(SLOW)
await zoom(VIDEO, { pad: 8 })
await wait(4200)
await slow(1)
hush()
await wait(300)

await c.send('Page.stopScreencast')
const end = now()
await sleep(300)
writeFileSync(join(out, 'events.json'), JSON.stringify({ lang: LANG, size: [W, H], scale: SCALE, end, wallStart: t0 / 1000, frames, events }, null, 1))
console.log(`${frames.length} frames, ${end.toFixed(1)} s`)
c.proc.kill()
process.exit(0)
