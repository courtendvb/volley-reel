// Puts what the installers carry to find people in the video (レセプション位置, src/internal) into
// vendor/detector/<platform>-<arch>/, laid out as receptionDetect.ts reads it: the YOLOX-S model and
// ONNX Runtime with that platform's binaries only. vendor/ is not in the repository.
//   node scripts/fetch-detector.mjs
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ORT = '1.31.1'
const MODEL_URL = 'https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_s.onnx'
const MODEL_SHA256 = 'c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063'
// ONNX Runtime has no binary for Intel Macs, so their build carries no detector and does not offer it.
const TARGETS = process.platform === 'darwin' ? ['darwin-arm64'] : ['win32-x64']

const out = join('vendor', 'detector')
const sha = data => createHash('sha256').update(data).digest('hex')

mkdirSync(join('vendor', 'dl'), { recursive: true })
const model = join('vendor', 'dl', 'yolox_s.onnx')
if (!existsSync(model) || sha(readFileSync(model)) !== MODEL_SHA256) {
  const res = await fetch(MODEL_URL)
  if (!res.ok) throw new Error(`model: HTTP ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  if (sha(data) !== MODEL_SHA256) throw new Error(`model: sha256 does not match (${sha(data)})`)
  writeFileSync(model, data)
}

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
    `- ONNX Runtime ${ORT} (https://github.com/microsoft/onnxruntime), MIT License, Copyright (c) Microsoft Corporation`,
    '',
  ].join('\n'))
  console.log(`vendor/detector/${target} ready`)
}
rmSync(tmp, { recursive: true, force: true })
