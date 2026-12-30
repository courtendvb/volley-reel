// Puts what the installers carry to find people in the video (レセプション位置, src/internal) into
// vendor/detector/<platform>-<arch>/, laid out as receptionDetect.ts reads it: the YOLOX-S model and
// ONNX Runtime with that platform's binaries only. vendor/ is not in the repository.
//   node scripts/fetch-detector.mjs
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { halfModel } from './half-model.mjs'

const ORT = '1.31.1'
const MODEL_URL = 'https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_s.onnx'
const MODEL_SHA256 = 'c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063'
// The ball in the frames round a serve (src/main/serveSides.ts): VballNet FastV1.
const BALL_URL = 'https://raw.githubusercontent.com/asigatchov/fast-volleyball-tracking-inference/c3864156a4dfbd5af3f00f427ab0fc4bfe7af5b5/models/VballNetFastV1_seq9_grayscale_233_h288_w512.onnx'
const BALL_SHA256 = 'a37d2f082c1821c31da10b4d3356788ed8ec0e1ba1c7d4fcbaf69f76925b0ff8'
// The ball in every frame of a rally (セットのタイミング, src/internal/ballDetect.ts): VballNet GridV2b.
const GRID_URL = 'https://raw.githubusercontent.com/asigatchov/fast-volleyball-tracking-inference/c3864156a4dfbd5af3f00f427ab0fc4bfe7af5b5/models/VballNetGridV2b_seq9_grayscale_20260909_001145.onnx'
const GRID_SHA256 = '59529e8f40891eb689e103b97713c4c2c6eaa674fd625618e73c4354c7a8dc27'
const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`
// ONNX Runtime has no binary for Intel Macs, so their build carries no detector and does not offer it.
const TARGETS = process.platform === 'darwin' ? ['darwin-arm64'] : ['win32-x64']

const out = join('vendor', 'detector')
const sha = data => createHash('sha256').update(data).digest('hex')

mkdirSync(join('vendor', 'dl'), { recursive: true })
// The file in vendor/dl, downloaded when it is not there; anything but the expected bytes is refused.
async function download(url, sha256, name) {
  const file = join('vendor', 'dl', name)
  if (existsSync(file) && sha(readFileSync(file)) === sha256) return file
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  if (sha(data) !== sha256) throw new Error(`${name}: sha256 does not match (${sha(data)})`)
  writeFileSync(file, data)
  return file
}
const model = await download(MODEL_URL, MODEL_SHA256, 'yolox_s.onnx')
const ball = await download(BALL_URL, BALL_SHA256, 'ball.onnx')
const grid = await download(GRID_URL, GRID_SHA256, 'ball-grid.onnx')
// The half-precision copies, for the graphics chip (DirectML, Windows only). The plain ones go along for PCs without.
const halves = process.platform === 'win32' ? [model, grid].map(file => {
  const half = file.replace(/\.onnx$/, '_fp16.onnx')
  writeFileSync(half, halfModel(readFileSync(file)))
  return half
}) : []

const tmp = mkdtempSync(join(tmpdir(), 'detector-'))
writeFileSync(join(tmp, 'package.json'), '{"private":true}')
execSync(`npm install --ignore-scripts --no-audit --no-fund onnxruntime-node@${ORT}`, { cwd: tmp, stdio: 'inherit' })
const from = join(tmp, 'node_modules')

for (const target of TARGETS) {
  const [platform, arch] = target.split('-')
  const dir = join(out, target)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(join(dir, 'model'), { recursive: true })
  cpSync(model, join(dir, 'model', 'yolox_s.onnx'))
  cpSync(ball, join(dir, 'model', 'ball.onnx'))
  cpSync(grid, join(dir, 'model', 'ball-grid.onnx'))
  for (const half of halves) cpSync(half, join(dir, 'model', basename(half)))
  const modules = join(dir, 'runtime', 'node_modules')
  mkdirSync(join(dir, 'runtime'), { recursive: true })
  writeFileSync(join(dir, 'runtime', 'package.json'), '{"private":true}')
  const binaries = join(from, 'onnxruntime-node', 'bin', 'napi-v6')
  cpSync(join(from, 'onnxruntime-node'), join(modules, 'onnxruntime-node'), { recursive: true, filter: src => !src.startsWith(binaries) })
  cpSync(join(binaries, platform, arch), join(modules, 'onnxruntime-node', 'bin', 'napi-v6', platform, arch), { recursive: true })
  cpSync(join(from, 'onnxruntime-common'), join(modules, 'onnxruntime-common'), { recursive: true })
  writeFileSync(join(dir, 'NOTICE.txt'), [
    'People in the video are found with:',
    '- YOLOX-S (https://github.com/Megvii-BaseDetection/YOLOX), Apache License 2.0, Copyright (c) 2021-2022 Megvii Inc.',
    '  https://www.apache.org/licenses/LICENSE-2.0',
    '- VballNet (https://github.com/asigatchov/fast-volleyball-tracking-inference), for the ball, MIT License, Copyright (c) 2025 Alexander Sigatchov',
    `- ONNX Runtime ${ORT} (https://github.com/microsoft/onnxruntime), MIT License, Copyright (c) Microsoft Corporation`,
    '', 'MIT License', '', MIT, '',
  ].join('\n'))
  console.log(`vendor/detector/${target} ready`)
}
rmSync(tmp, { recursive: true, force: true })
