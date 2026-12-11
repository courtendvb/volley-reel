#!/usr/bin/env node
// rally-cut: keeps each rally of a match video plus a margin before the serve and after the last play,
// cuts the rest, and writes a copy of the scout (.dvw or .vsm) whose video times point into the cut video.
// Never writes to the source video or scout. Run with --help for the options. The work itself is the
// app's (src/shared/rallyCut.ts, src/main/rallyCut.ts), loaded as TypeScript: Node 23.6 or later.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { hms, isVsmText, parseCompare, parseVideoArg, rallies, remap, rewriteScout, rewriteVsm, scoutEntries, secondGrid, segments, vsmContacts, vsmRallies } from '../src/shared/rallyCut.ts'
import { cutCopy, cutEncode, measureStarts, packets, planCut, probeCut, runTool, startPoints } from '../src/main/rallyCut.ts'

// A scout file of either kind, read alike: its rallies, its contacts (for checking frames), and a
// rewrite into the cut video's time.
function loadScout(path) {
  const buf = readFileSync(path)
  const utf8 = buf.toString('utf8')
  if (isVsmText(utf8)) {
    const v = JSON.parse(utf8)
    return { kind: 'vsm', ext: '.vsm', rallies: vsmRallies(v), contacts: vsmContacts(v), rewrite: (segs, offset, video) => ({ ...rewriteVsm(utf8, segs, offset, video), encoding: 'utf8' }) }
  }
  const text = buf.toString('latin1') // byte for byte: whatever the file's code page
  const entries = scoutEntries(text)
  return {
    kind: 'dvw', ext: '.dvw', rallies: rallies(entries),
    contacts: entries.filter(e => e.time !== null && /^[*a]\d{2}[SRABDEF]/.test(e.code)).map(e => ({ label: String(e.index + 1), code: e.code, time: e.time })),
    rewrite: (segs, offset) => ({ ...rewriteScout(text, segs, offset), encoding: 'latin1' }),
  }
}

const HERE = dirname(fileURLToPath(import.meta.url))

const HELP = `rally-cut — ラリー前後に余白をつけて試合動画をカットし、スカウトの時刻を書き換える

使い方:
  node scripts/rally-cut.mjs --scout <.dvw|.vsm> --video <動画>[@オフセット] [オプション]

入力(どちらも読むだけ):
  --scout <path>        スカウト: DataVolley の .dvw か VolleyStation の .vsm(中身で見分ける)
  --video <path[@秒]>   動画。繰り返し指定できる(複数ファイル・別カメラ)。@秒 でその動画だけのオフセット
  --offset <秒>         動画時刻 = スカウトの時刻 + オフセット(既定 0)

区間:
  --pre <秒>            サーブ前の余白(既定 5)
  --post <秒>           ラリーの最後のプレー後の余白(既定 7)。ラリーエンドキー(ポイント行)の時刻は使わない
  --merge-gap <秒>      この秒数以下の隙間はつなげる(既定 0 = 重なる/接する区間だけ)

カット:
  --mode copy|encode    copy: 再エンコードなし、キーフレーム位置に外側へ丸める(既定)
                        encode: 再エンコード、フレーム精度、固定フレームレート
  --out-dir <dir>       出力先(既定: 動画の隣の rally-cut フォルダ)。元ファイルと同じフォルダは不可
  --force               出力先に同名ファイルがあれば上書きする
  encode モードのみ:
  --vcodec <名前>       既定 libx264
  --crf <n>             既定 20
  --preset <名前>       既定 veryfast
  --scale <W:H>         例 1280:720(既定: 元のまま)
  --fps <n>             出力 fps(既定: 元の fps)
  --acodec <名前>       既定 aac
  --abitrate <rate>     既定 128k

見積もり・検証:
  --dry-run             カットせず、ラリー数・区間数・長さ・削減率を表示
  --compare <list>      余白ごとの比較表。例 3,5,7,10(前後同じ)や 3:5,4:6(前:後)
  --verify              カット後に検証する(コンタクトのフレーム比較、固定 fps、音声と映像の長さ)
  --verify-only         カットせず、既存の出力を検証する(同じ引数で実行)
  --verify-points <n>   比較するコンタクトの数(既定 5: 最初・中間・最後を含む)

その他:
  --ffmpeg-dir <dir>    ffmpeg / ffprobe の場所(既定: PATH、なければ vendor/ffmpeg/bin)
  -h, --help

出力(動画ごと、<名前> = 動画のファイル名 + .rallycut-<mode>):
  <名前>.mp4            結合済みの動画
  <名前>.dvw / .vsm     時刻を書き換えたスカウト(元と同じ形式)。時刻はカット後の動画の時刻(オフセット 0 で読む)。
                        .vsm は各プレーの time(0.1 秒単位)だけを書き換え、scout.video.path をカット後の動画にする
  <名前>.segments.json  残した区間(元時刻・新時刻)、設定、警告
  <名前>.segments.csv   残した区間の表
`

let BIN = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' }

function findFfmpeg(dir) {
  const exe = n => (process.platform === 'win32' ? `${n}.exe` : n)
  const works = p => spawnSync(p, ['-version'], { stdio: 'ignore' }).status === 0
  const dirs = dir ? [dir] : [null, join(HERE, '..', 'vendor', 'ffmpeg', 'bin')]
  for (const d of dirs) {
    const b = { ffmpeg: d ? join(d, exe('ffmpeg')) : 'ffmpeg', ffprobe: d ? join(d, exe('ffprobe')) : 'ffprobe' }
    if (works(b.ffmpeg) && works(b.ffprobe)) return b
  }
  throw new Error('ffmpeg / ffprobe が見つかりません。PATH に入れるか --ffmpeg-dir で指定してください')
}

// ---- verification ---------------------------------------------------------------------------------

async function grayFrame(path, t) {
  const buf = await runTool(BIN.ffmpeg, ['-v', 'error', '-ss', Math.max(0, t).toFixed(4), '-i', path, '-frames:v', '1',
    '-vf', 'scale=160:90,format=gray', '-f', 'rawvideo', '-'], { binary: true })
  return buf.length === 160 * 90 ? buf : null
}

const meanDiff = (a, b) => { if (!a || !b) return NaN; let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length }

async function verify(src, out, meta, scoutContacts) {
  const segs = meta.segments
  const info = await probeCut(BIN, src), outInfo = await probeCut(BIN, out)
  const half = 0.5 / info.fps
  const contacts = scoutContacts
    .map(e => ({ ...e, video: e.time + meta.offset, r: remap(e.time + meta.offset, segs) }))
    .filter(e => !e.r.inside)
  const n = Math.min(meta.verifyPoints, contacts.length)
  const picks = n <= 1 ? contacts.slice(0, 1) : Array.from({ length: n }, (_, i) => contacts[Math.round(i * (contacts.length - 1) / (n - 1))])
  console.log(`\n検証: ${basename(out)}`)
  console.log('  行     コード               元動画     カット後    差分(0)  差分(-1s)  差分(+1s)  判定')
  let ok = true
  for (const c of picks) {
    const a = await grayFrame(src, c.video + half)
    const d0 = meanDiff(a, await grayFrame(out, c.r.time + half))
    const dm = meanDiff(a, await grayFrame(out, c.r.time - 1 + half))
    const dp = meanDiff(a, await grayFrame(out, c.r.time + 1 + half))
    const pass = d0 < 8 && d0 <= Math.min(dm, dp) + 0.5
    ok &&= pass
    console.log(`  ${c.label.padEnd(6)} ${c.code.slice(0, 20).padEnd(20)} ${c.video.toFixed(2).padStart(9)}  ${c.r.time.toFixed(2).padStart(9)}  ${d0.toFixed(2).padStart(7)}  ${dm.toFixed(2).padStart(8)}  ${dp.toFixed(2).padStart(8)}   ${pass ? 'OK' : 'NG'}`)
  }
  const pk = await packets(BIN, out)
  let mn = Infinity, mx = 0
  for (let i = 1; i < pk.length; i++) { const d = pk[i].pts - pk[i - 1].pts; mn = Math.min(mn, d); mx = Math.max(mx, d) }
  const cfr = pk.length > 1 && mx - mn < 1e-3
  console.log(`  フレーム間隔: 最小 ${mn.toFixed(6)} / 最大 ${mx.toFixed(6)} 秒 → ${cfr ? '固定' : '可変またはずれあり'}${cfr ? '' : ' (copy モードは元動画の間隔を引き継ぐ)'}`)
  const expect = segs.length ? segs[segs.length - 1].outEnd : 0
  console.log(`  映像の長さ ${outInfo.vDuration.toFixed(3)} 秒(区間表の合計 ${expect.toFixed(3)} 秒、差 ${(outInfo.vDuration - expect).toFixed(3)})`)
  let avOk = true
  if (outInfo.audio) {
    const d = outInfo.audio.duration - outInfo.vDuration
    avOk = Math.abs(d) < 0.1
    console.log(`  音声の長さ ${outInfo.audio.duration.toFixed(3)} 秒(映像との差 ${d.toFixed(3)} 秒)→ ${avOk ? 'OK' : 'NG'}`)
  } else console.log('  音声なし')
  const lenOk = Math.abs(outInfo.vDuration - expect) < 2 / info.fps + 0.05
  const all = ok && avOk && lenOk && (cfr || meta.mode === 'copy')
  console.log(`  → ${all ? '合格' : '要確認'}`)
  return all
}

// ---- main -----------------------------------------------------------------------------------------

function options(argv) {
  const { values } = parseArgs({ args: argv, allowPositionals: false, options: {
    scout: { type: 'string' }, video: { type: 'string', multiple: true }, offset: { type: 'string' },
    pre: { type: 'string', default: '5' }, post: { type: 'string', default: '7' }, 'merge-gap': { type: 'string', default: '0' },
    mode: { type: 'string', default: 'copy' }, 'out-dir': { type: 'string' }, force: { type: 'boolean', default: false },
    vcodec: { type: 'string', default: 'libx264' }, crf: { type: 'string', default: '20' }, preset: { type: 'string', default: 'veryfast' },
    scale: { type: 'string' }, fps: { type: 'string' }, acodec: { type: 'string', default: 'aac' }, abitrate: { type: 'string', default: '128k' },
    'dry-run': { type: 'boolean', default: false }, compare: { type: 'string' }, verify: { type: 'boolean', default: false },
    'verify-only': { type: 'boolean', default: false }, 'verify-points': { type: 'string', default: '5' },
    'ffmpeg-dir': { type: 'string' }, help: { type: 'boolean', short: 'h', default: false },
  } })
  const num = k => { const n = Number(values[k]); if (isNaN(n)) throw new Error(`--${k}: 数値ではありません: ${values[k]}`); return n }
  if (!['copy', 'encode'].includes(values.mode)) throw new Error(`--mode は copy か encode: ${values.mode}`)
  return { ...values, offset: values.offset === undefined ? undefined : num('offset'), pre: num('pre'), post: num('post'), mergeGap: num('merge-gap'), crf: num('crf'), verifyPoints: num('verify-points') }
}

const plan = (rs, info, o, pre, post, grid) => planCut(rs, info.duration, { offset: o.videoOffset, pre, post, mergeGap: o.mergeGap }, grid)

// Progress on one line: what is going on and how far.
const bar = label => r => process.stdout.write(`\r  ${label} ${Math.round(r * 100)}%   `)

async function main() {
  const o = options(process.argv.slice(2))
  if (o.help || !o.scout || !o.video?.length) { console.log(HELP); process.exit(o.help ? 0 : 1) }
  BIN = findFfmpeg(o['ffmpeg-dir'])
  const scoutPath = resolve(o.scout)
  const scout = loadScout(scoutPath)
  const rs = scout.rallies
  const defOffset = o.offset ?? 0
  console.log(`スカウト: ${basename(scoutPath)}(${scout.kind})— ラリー ${rs.length}(サーブなし ${rs.filter(r => !r.served).length})`)
  let allOk = true

  for (const vArg of o.video) {
    const { path, offset } = parseVideoArg(vArg, defOffset)
    const src = resolve(path)
    const info = await probeCut(BIN, src)
    info.size = statSync(src).size
    console.log(`\n動画: ${basename(src)} — ${info.codec} ${info.width}x${info.height} ${info.fpsStr} fps, ${hms(info.duration)}, ${(info.bitRate / 1e6).toFixed(2)} Mbps, 音声 ${info.audio ? info.audio.codec : 'なし'}, オフセット ${offset} 秒`)
    if (Math.abs(info.fps - info.avgFps) > 0.01) console.warn(`  警告: 可変フレームレートの可能性(r=${info.fpsStr}, avg=${info.avgFps.toFixed(3)})。encode モードを使ってください`)
    const kf = o.mode === 'copy' ? await startPoints(BIN, src, info.codec) : null
    const grid = kf ? kf.times : secondGrid(info.duration)
    if (o.mode === 'copy') {
      const gaps = grid.slice(1).map((t, i) => t - grid[i])
      console.log(`  切れる位置(${kf.codec === 'h264' ? 'IDR' : kf.codec === 'hevc' ? 'IRAP' : 'キーフレーム'})${grid.length} 個(キーフレームの印 ${kf.flagged} 個)、間隔 最大 ${gaps.reduce((a, b) => Math.max(a, b), 0).toFixed(2)} 秒`)
    }
    const po = { ...o, videoOffset: offset }
    const { iv, sum } = plan(rs, info, po, o.pre, o.post, grid)
    const pct = x => `${(x * 100).toFixed(1)}%`
    console.log(`  余白 前 ${o.pre} / 後 ${o.post} 秒、結合 ${o.mergeGap} 秒: 区間 ${sum.segments}、${hms(sum.duration)} → ${hms(sum.kept)}(残る ${pct(sum.ratio)}、推定削減 ${pct(sum.saved)}、約 ${(info.size * sum.ratio / 1e6).toFixed(0)} MB / 元 ${(info.size / 1e6).toFixed(0)} MB)`)

    if (o.compare) {
      console.log('\n  前   後   区間   残る長さ    残る割合   推定削減   推定サイズ')
      for (const m of parseCompare(o.compare)) {
        const s = plan(rs, info, po, m.pre, m.post, grid).sum
        console.log(`  ${String(m.pre).padStart(3)}  ${String(m.post).padStart(3)}  ${String(s.segments).padStart(5)}   ${hms(s.kept).padStart(8)}   ${pct(s.ratio).padStart(7)}    ${pct(s.saved).padStart(7)}   ${(info.size * s.ratio / 1e6).toFixed(0).padStart(6)} MB`)
      }
    }
    if (o['dry-run']) continue

    const outDir = resolve(o['out-dir'] ?? join(dirname(src), 'rally-cut'))
    if ([dirname(src), dirname(scoutPath)].some(d => resolve(d).toLowerCase() === outDir.toLowerCase())) throw new Error(`出力先は元ファイルと別のフォルダにしてください: ${outDir}`)
    mkdirSync(outDir, { recursive: true })
    const stem = join(outDir, `${basename(src, extname(src))}.rallycut-${o.mode}`)
    const files = { mp4: `${stem}.mp4`, scout: `${stem}${scout.ext}`, json: `${stem}.segments.json`, csv: `${stem}.segments.csv` }

    if (o['verify-only']) {
      const meta = JSON.parse(readFileSync(files.json, 'utf8'))
      allOk &&= await verify(src, files.mp4, { ...meta, verifyPoints: o.verifyPoints }, scout.contacts)
      continue
    }
    for (const f of Object.values(files)) {
      if ([src, scoutPath].some(p => p.toLowerCase() === f.toLowerCase())) throw new Error(`元ファイルを上書きしようとしています: ${f}`)
      if (existsSync(f) && !o.force) throw new Error(`既にあります(上書きするなら --force): ${f}`)
    }

    const tmp = mkdtempSync(join(tmpdir(), 'rally-cut-'))
    let lengths
    try {
      console.log(`  ${o.mode} でカット中 → ${files.mp4}`)
      lengths = o.mode === 'copy'
        ? await cutCopy(BIN, src, iv, info, files.mp4, tmp, kf, { onProgress: bar('copy'), onShift: s => console.log(`\n  映像の先頭が ${s.toFixed(3)} 秒ずれていたので、映像を戻して音声に合わせます`) })
        : await cutEncode(BIN, src, iv, info, files.mp4, tmp, o, { onProgress: bar('encode') })
      process.stdout.write('\n')
    } finally { rmSync(tmp, { recursive: true, force: true }) }

    let segs = segments(iv, lengths)
    if (o.mode === 'copy') {
      const m = await measureStarts(BIN, files.mp4, segs)
      segs = m.segs
      console.log(`  区間の先頭キーフレームを実測: 最大のずれ ${m.worst.toFixed(3)} 秒${m.missing ? `、見つからない区間 ${m.missing}` : ''}(書き換えは実測の位置で行う)`)
    }
    const rw = scout.rewrite(segs, offset, files.mp4)
    writeFileSync(files.scout, rw.text, rw.encoding)
    const meta = {
      source: { video: src, scout: scoutPath }, output: files, mode: o.mode, offset, pre: o.pre, post: o.post, mergeGap: o.mergeGap,
      sourceDuration: info.duration, fps: info.fpsStr, summary: sum, timesRounded: rw.maxRound, scoutLinesRewritten: rw.changed,
      note: 'scout times in the output are seconds of the cut video (read with offset 0)',
      encode: o.mode === 'encode' ? { vcodec: o.vcodec, crf: o.crf, preset: o.preset, scale: o.scale ?? null, fps: o.fps ?? info.fpsStr, acodec: o.acodec, abitrate: o.abitrate } : null,
      segments: segs, scoutWarnings: rw.warnings,
    }
    writeFileSync(files.json, JSON.stringify(meta, null, 2))
    writeFileSync(files.csv, 'index,src_start,src_end,out_start,out_end,length\n' +
      segs.map((g, i) => [i + 1, g.srcStart, g.srcEnd, g.outStart, g.outEnd, g.outEnd - g.outStart].map(x => typeof x === 'number' && !Number.isInteger(x) ? x.toFixed(6) : x).join(',')).join('\n') + '\n')
    console.log(`  スカウト: ${rw.changed} 件の時刻を書き換え(丸め最大 ${rw.maxRound.toFixed(3)} 秒)→ ${files.scout}`)
    const others = rw.warnings.filter(w => !w.contact), plays = rw.warnings.filter(w => w.contact)
    if (others.length) {
      const kinds = {}
      for (const w of others) { const k = /^[*a]p\d/.test(w.code) ? 'ポイント行' : /^[*a]T/.test(w.code) ? 'タイムアウト' : /^[*a]c/.test(w.code) ? '交代' : /^\*\*/.test(w.code) ? 'セット終了' : 'その他'; kinds[k] = (kinds[k] ?? 0) + 1 }
      console.log(`  プレー以外の行 ${others.length} 件が削除区間に入ったので、近い方の区間の端へ寄せた(${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join('、')})`)
    }
    if (plays.length) {
      console.warn(`  警告: 削除区間の中にあるプレー ${plays.length} 件(近い方の区間の端へ寄せた):`)
      for (const w of plays.slice(0, 30)) console.warn(`    ${w.line}  ${w.code.slice(0, 24).padEnd(24)} スカウト ${w.time} (動画 ${w.videoTime}) → ${w.newTime}`)
      if (plays.length > 30) console.warn(`    …ほか ${plays.length - 30} 件(${files.json} に全件)`)
    }
    if (o.verify) allOk &&= await verify(src, files.mp4, { ...meta, verifyPoints: o.verifyPoints }, scout.contacts)
  }
  if (!allOk) process.exitCode = 2
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(`エラー: ${e.message}`); process.exit(1) })
}
