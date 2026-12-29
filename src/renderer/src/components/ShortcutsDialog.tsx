import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { t } from '../../../shared/i18n'
import { IS_MAC, keyName } from '../../../shared/keys'
import { arrowSec, ctrlArrowSec, setArrowSec, setCtrlArrowSec } from '../keys'

// Every keyboard shortcut in one place, by what they are for. Keep in sync with useShortcuts (and AttackDialog's own).
const groups = (): { title: string; keys: [string, ReactNode][] }[] => [
  {
    title: t('再生'),
    keys: [
      ['Space', t('再生 / 一時停止')],
      ['← / →', <Seconds label={keyName('← / →')} read={arrowSec} write={setArrowSec} step={0.1} />],
      ['Ctrl + ← / →', <Seconds label={keyName('Ctrl + ← / →')} read={ctrlArrowSec} write={setCtrlArrowSec} step={0.5} />],
      ['Shift + ← / →', t('1 フレーム戻る / 進む')],
      ['M', t('動画を最大化 / 元に戻す')],
      ['Ctrl + B', t('右の欄をたたむ / 開く')],
      ['Esc', t('ウィンドウを閉じる・全画面を抜ける・通し再生を止める')],
    ],
  },
  {
    title: t('プレー・クリップの移動'),
    keys: [
      ['↑ / ↓', t('前 / 次のプレーへ（通しで見るで検索していないときは、前 / 次のサーブへ）')],
      ['D / F', t('シーンの前 / 次のクリップへ')],
      ['Enter', t('選んでいるプレーのコードを直す')],
    ],
  },
  {
    title: t('クリップの整理'),
    keys: [
      [t('1 〜 6'), t('マーカーを付ける / 外す')],
      ['0', t('マーカーをすべて外す')],
      [t('1 〜 9'), t('動画の構成を開いているとき: 選んだプレーをその番号のシーンのマーカー 1 に入れる / 外す')],
      [t('Shift + 1 〜 6'), t('メモを付ける / 外す')],
      ['Shift + 0', t('メモを外す')],
      ['[ / ]', t('再生位置を IN / OUT にする')],
    ],
  },
  {
    title: t('サーブ・アタックのピックアップ'), // AttackDialog: the keys above, on the clip looked at there
    keys: [
      ['↑ / ↓', t('前 / 次の候補へ')],
      ['D / F', t('前 / 次の選んだ映像へ')],
      [t('1 〜 6'), t('選定中のマーカーの番号: 映像を選定に入れる / 外す。ほかの番号: そのマーカーも付ける / 外す')],
    ],
  },
  {
    title: t('編集'),
    keys: [
      ['Ctrl + Z', t('直前の操作を元に戻す')],
      [IS_MAC ? '⌘⇧Z' : 'Ctrl + Y', t('やり直す')],
      ['Ctrl + C / Ctrl + V', t('図形をコピー / 貼り付け')],
      ['Delete', t('選択中の図形を削除')],
      ['← / ↑ / → / ↓', t('選択中の図形を少し動かす（Shift で大きく）')],
      ['?', t('この一覧を開く / 閉じる')],
    ],
  },
  {
    title: t('図形の道具'),
    keys: [
      ['V', t('選択・移動')],
      ['T', t('テキスト')],
      ['A', t('矢印')],
      ['C', t('円')],
      ['R', t('四角')],
      ['G', t('三角形')],
      ['L / P', t('折れ線 / 多角形')],
    ],
  },
  {
    title: t('図形の細かい操作'),
    keys: [
      ['Alt + Enter', t('テキストの改行')],
      ['Enter', t('折れ線・多角形を確定')],
      ['Backspace', t('折れ線・多角形の頂点を 1 つ戻す')],
      ['Shift', t('つまみのドラッグで縦横比を保つ（画像は比率を外す）')],
      ['Shift', t('矢印・折れ線を描くとき、まっすぐ縦か横に引く')],
    ],
  },
]

// How far an arrow key moves the video: changed where the key is listed or in 設定 → 再生, and kept at once.
export function Seconds({ label, read, write, step }: { label: string; read: () => number; write: (sec: number) => void; step: number }) {
  const [sec, setSec] = useState(() => String(read()))
  return <>
    <input type="number" aria-label={label} min={0.1} max={60} step={step} value={sec} style={{ width: 64 }}
      onChange={e => { setSec(e.target.value); const n = +e.target.value; if (n > 0 && n <= 60) write(n) }}
      onBlur={() => setSec(String(read()))} />
    {' '}{t('秒戻る / 進む')}
  </>
}

// A key name as key caps: "Ctrl + Z" → [Ctrl] + [Z], "← / →" → [←] / [→].
function Keys({ text }: { text: string }) {
  return <>{keyName(text).split(/( \+ | \/ )/).map((part, i) => (i % 2 ? <Fragment key={i}>{part}</Fragment> : <kbd key={i}>{part}</kbd>))}</>
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => { close.current?.focus() }, [])
  return (
    <div className="modal-backdrop" onClick={onClose} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === '?' && !(e.target instanceof HTMLInputElement))) { e.preventDefault(); onClose() } }}>
      <div className="modal shortcuts" role="dialog" aria-modal="true" aria-label={t('ショートカット一覧')} onClick={e => e.stopPropagation()}>
        <h2>{t('ショートカット一覧')}</h2>
        <div className="shortcut-groups">
          {groups().map(g => (
            <section key={g.title}>
              <h3>{g.title}</h3>
              <dl>
                {g.keys.map(([k, what], i) => <Fragment key={`${g.title}-${i}`}><dt><Keys text={k} /></dt><dd>{what}</dd></Fragment>)}
              </dl>
            </section>
          ))}
        </div>
        <p className="hint">{t('文字を入力している間は、キー操作は入力欄に送られます。← → の秒数はここで変えられます（このパソコンのすべてのプロジェクトに使い、すぐ保存されます）。')}</p>
        <div className="modal-actions"><button ref={close} className="primary" onClick={onClose}>{t('閉じる')}</button></div>
      </div>
    </div>
  )
}
