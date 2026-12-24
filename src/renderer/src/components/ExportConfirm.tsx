// The last look before an export is written: which title cards will appear (video, scene, marker) and
// what they say, and how many clips each part holds. confirmExport() opens it and resolves true on
// "Export", false on Cancel / Esc. One ExportConfirmHost, mounted once in App, shows it.
import { useEffect, useRef, useState } from 'react'
import { t } from '../../../shared/i18n'
import type { Marker } from '../../../shared/reel'
import type { ExportOutline } from '../../../shared/exportOutline'
import { formatLength } from '../format'

// build reads the app's state each time it is called, so the list follows a switch made here.
export interface CardSwitches { video: (on: boolean) => void; scene: (id: string, on: boolean) => void; marker: (id: string, m: Marker, on: boolean) => void
  title: (at: { scene?: string; marker?: Marker }, value: string) => void } // at: none = the video's card
export interface ConfirmInfo { title: string; build: () => { outline: ExportOutline; sec: number }; switches: CardSwitches; files?: boolean; scene?: boolean }
type Open = ConfirmInfo & { done: (ok: boolean) => void }
let show: ((o: Open | null) => void) | null = null
let pending: Open | null = null

export function confirmExport(info: ConfirmInfo): Promise<boolean> {
  return new Promise(resolve => {
    pending?.done(false)
    pending = { ...info, done: ok => { pending = null; show?.(null); resolve(ok) } }
    show?.(pending)
  })
}

// Keeps the title being typed. Export calls it itself: a field is not always told it was left (a window
// without the focus), and what was typed must be in the video all the same.
let keepTyped: (() => void) | null = null

// The title is typed in place and kept on Enter or when the field is left; an empty one goes back to the name.
// A title of several lines keeps them (Shift+Enter adds one).
// A scene's or marker's title becomes its name as well (nameByCard).
const Card = ({ on, title, set, rename }: { on: boolean; title: string; set?: (on: boolean) => void; rename?: (v: string) => void }) => (
  <label className={`xc-card ${on ? 'on' : 'off'}`} title={on ? t('タイトルカードを入れます') : t('タイトルカードは入りません')}>
    <input type="checkbox" checked={on} disabled={!set} onChange={e => set?.(e.target.checked)} />
    {on ? t('カード') : t('カードなし')}
    {on && <textarea className="xc-title" rows={title.split('\n').length} key={title} defaultValue={title} disabled={!rename} aria-label={t('カードのタイトル')}
      onClick={e => e.preventDefault()}
      onChange={e => { const el = e.target; keepTyped = () => { keepTyped = null; if (el.value !== title) rename?.(el.value.trim()) } }}
      onBlur={() => keepTyped?.()}
      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur() } }} />}
  </label>
)

export function ExportConfirmHost() {
  const [open, setOpen] = useState<Open | null>(pending)
  useEffect(() => { show = setOpen; return () => { show = null } }, [])
  const ok = useRef<HTMLButtonElement>(null)
  useEffect(() => { ok.current?.focus() }, [open])
  if (!open) return null
  const { outline: o, sec } = open.build()
  const cancel = () => { keepTyped = null; open.done(false) }
  const go = () => { keepTyped?.(); open.done(true) }
  return (
    <div className="modal-backdrop ask-backdrop" onClick={cancel} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') cancel() }}>
      <div className="modal export-confirm" role="dialog" aria-modal="true" aria-labelledby="xc-title" onClick={e => e.stopPropagation()}>
        <h2 id="xc-title">{t('この内容で書き出しますか？')}</h2>
        <p className="xc-sum">{open.title} — {t('{0} クリップ・タイトルカード {1} 枚・{2}', o.clips, o.cards, formatLength(sec))}{open.files ? t('（{0} 本のファイル）', o.scenes.length) : ''}</p>
        {!!o.omitted && <p className="warning" role="alert">{t('{0} クリップは元のプレーまたは時刻範囲が見つからないため書き出されません。', o.omitted)}</p>}
        <div className="xc-list">
          {o.videoCard && <div className="xc-row xc-video"><b>{t('動画')}</b><Card {...o.videoCard} set={open.switches.video} rename={v => open.switches.title({}, v)} /></div>}
          {o.scenes.map((s, i) => (
            <div key={i} className="xc-scene">
              <div className="xc-row"><b>{t('シーン')} {s.name}</b>{open.scene === false ? <span /> : <Card on={s.cardOn} title={s.cardTitle} set={on => open.switches.scene(s.id, on)} rename={v => open.switches.title({ scene: s.id }, v)} />}<span className="xc-n">{t('{0} クリップ', s.clips)}{s.slides ? t('・スライド {0}', s.slides) : ''}</span></div>
              {s.markers.map((m, j) => (
                <div key={j} className={`xc-row xc-marker${m.off ? ' off' : ''}`}>
                  <span>{m.label}</span>
                  {m.off ? <span className="xc-card off">{t('外してあります（書き出さない）')}</span> : !m.other ? <Card on={m.cardOn} title={m.cardTitle} set={on => m.g !== undefined && open.switches.marker(s.id, m.g, on)} rename={v => m.g !== undefined && open.switches.title({ scene: s.id, marker: m.g }, v)} /> : <span />}
                  <span className="xc-n">{m.off ? '' : t('{0} クリップ', m.clips)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="modal-actions">
          <button onClick={cancel}>{t('キャンセル')}</button>
          <button ref={ok} className="primary" onClick={go}>{t('書き出す')}</button>
        </div>
      </div>
    </div>
  )
}
