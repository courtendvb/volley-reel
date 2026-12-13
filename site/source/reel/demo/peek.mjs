// Opens the app (demo settings folder) and saves a screenshot + the visible buttons, to plan a script.
// Usage: node peek.mjs <out.png> [js to run first]
import { writeFileSync } from 'node:fs'
import { launch } from './cdp.mjs'

const [out, pre] = process.argv.slice(2)
const c = await launch({ userData: process.env.DEMO_USERDATA, env: { VR_LIBRARY: 'C:\\video', VR_LANG: 'ja', ...(process.env.DEMO_PROJECT ? { VR_PROJECT: process.env.DEMO_PROJECT } : {}) } })
await new Promise(r => setTimeout(r, 2500))
if (pre) { console.log(await c.evaluate(pre)); await new Promise(r => setTimeout(r, 1500)) }
const { data } = await c.send('Page.captureScreenshot', { format: 'png' })
writeFileSync(out, Buffer.from(data, 'base64'))
console.log(await c.evaluate(`[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim()).filter(Boolean).slice(0,60).join(' | ')`))
c.proc.kill()
process.exit(0)
