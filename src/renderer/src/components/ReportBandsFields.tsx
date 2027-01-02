import { useEffect, useRef, useState } from 'react'
import { t } from '../../../shared/i18n'
import { BAND_COLOR, BAND_PX, BANDS, LOGO_MM, LOGO_SIDES, lookOf, usualBold, type BandId, type BandLook, type ReportBands } from '../../../shared/reportBands'
import { FONTS, type FontId } from '../../../shared/reportFonts'

export const fontNames = (): Record<FontId, string> => ({ '': t('標準の書体'), meiryo: 'メイリオ', yugothic: '游ゴシック', mincho: '游明朝', biz: 'BIZ UDPゴシック', udkyokasho: 'UD デジタル 教科書体', soei: 'HGP創英角ゴシックUB', arial: 'Arial', georgia: 'Georgia', bahnschrift: 'Bahnschrift', impact: 'Impact' })

// A logo as it is kept in the report: enough dots for LOGO_MM.max on paper, its transparency kept.
// Through an <img>, so that an SVG can be read too, and as a data: URL, the only kind the app's pictures may have.
const LOGO_PX = 1000
async function logoPicture(file: File): Promise<string> {
  const img = new Image()
  img.src = await new Promise<string>((done, fail) => {
    const r = new FileReader()
    r.onload = () => done(r.result as string)
    r.onerror = () => fail(r.error)
    r.readAsDataURL(file)
  })
  await img.decode()
  const longest = Math.max(img.naturalWidth, img.naturalHeight)
  if (!longest) throw new Error('no size')
  const k = file.type === 'image/svg+xml' ? LOGO_PX / longest : Math.min(1, LOGO_PX / longest)
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/webp', 0.92)
}

// The header and footer shared by the project's reports, shown at once and saved a moment later: a
// colour being dragged would save the project at every step.
export function useReportBands(saved: ReportBands, onSave: (bands: ReportBands) => void): [ReportBands, (patch: Partial<ReportBands>) => void] {
  const [bands, setBands] = useState(saved)
  const now = useRef(bands), save = useRef(onSave), timer = useRef<number | null>(null)
  save.current = onSave
  const flush = () => { if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; save.current(now.current) } }
  useEffect(() => flush, []) // eslint-disable-line react-hooks/exhaustive-deps
  return [bands, patch => {
    now.current = { ...now.current, ...patch }
    setBands(now.current)
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 400)
  }]
}

// The header and footer of a report: what they say and their logos, and how they look under 詳しい設定.
// numbered: the page numbers can be turned on. epoch: changed when the texts are to be read again (an undo).
export function ReportBandsFields({ bands, onChange, numbered = false, epoch = 0 }: { bands: ReportBands; onChange: (patch: Partial<ReportBands>) => void; numbered?: boolean; epoch?: number }) {
  const [error, setError] = useState<string | null>(null)
  // A logo may finish loading after another edit, or after the report was closed.
  const latest = useRef({ bands, onChange }), alive = useRef(true)
  latest.current = { bands, onChange }
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const putLook = (band: BandId, patch: BandLook) => latest.current.onChange({ [`${band}Look`]: { ...lookOf(latest.current.bands, band), ...patch } })
  const addLogo = async (band: BandId, file: File) => {
    try {
      const url = await logoPicture(file)
      if (!alive.current) return
      const side = LOGO_SIDES.find(s => !lookOf(latest.current.bands, band)[s])
      if (side) putLook(band, { [side]: url })
      setError(null)
    } catch { if (alive.current) setError(t('画像を読み込めませんでした')) }
  }
  return <div className="band-fields">
    {BANDS.map(band => {
      const l = lookOf(bands, band), field = `${band}Text` as const, name = band === 'header' ? t('ヘッダー') : t('フッター')
      const logos = LOGO_SIDES.filter(s => l[s])
      return <div key={band} className="band-field" role="group" aria-label={name}>
        <label className="band-text">{name}
          <textarea data-draft key={epoch} rows={2} defaultValue={bands[field] ?? ''} placeholder={band === 'header' ? t('大会名・日付など') : undefined} onBlur={e => {
            const value = e.target.value.trim() || undefined; e.target.value = value ?? ''
            if (value !== bands[field]) onChange({ [field]: value })
          }} />
        </label>
        <div className="band-logos">
          {logos.map(side => <span key={side} className="band-logo">
            <img src={l[side]} alt="" />
            <button onClick={() => putLook(band, { left: l.right, right: l.left })} title={t('ロゴを反対の端へ移します')}>{side === 'left' ? t('左端') : t('右端')} ⇄</button>
            <button onClick={() => putLook(band, { [side]: undefined })} title={t('ロゴを外す')} aria-label={t('ロゴを外す')}>×</button>
          </span>)}
          {logos.length < LOGO_SIDES.length && <label className="band-add">{logos.length ? t('ロゴをもう1つ入れる…') : t('ロゴを入れる…')}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" aria-label={`${name}: ${t('ロゴを入れる…')}`} onChange={e => {
              const file = e.target.files?.[0]; e.target.value = ''
              if (file) void addLogo(band, file)
            }} />
          </label>}
        </div>
        <details className="band-more">
          <summary>{t('詳しい設定')}</summary>
          <div className="band-grid">
            <label>{t('書体')}
              <select value={l.font ?? ''} onChange={e => putLook(band, { font: (e.target.value || undefined) as FontId | undefined })}>
                {(Object.keys(FONTS) as FontId[]).map(f => <option key={f} value={f}>{fontNames()[f]}</option>)}
              </select>
            </label>
            <label>{t('文字の大きさ')}
              <input key={`size${epoch}`} type="number" min={BAND_PX.min} max={BAND_PX.max} defaultValue={l.size ?? BAND_PX.base} onChange={e => {
                const n = e.target.valueAsNumber
                if (n >= BAND_PX.min && n <= BAND_PX.max) putLook(band, { size: n === BAND_PX.base ? undefined : n })
              }} onBlur={e => { e.target.value = String(l.size ?? BAND_PX.base) }} />
            </label>
            <label>{t('文字の位置')}
              <select value={l.align ?? ''} onChange={e => putLook(band, { align: (e.target.value || undefined) as BandLook['align'] })}>
                <option value="">{t('左寄せ')}</option><option value="center">{t('中央')}</option><option value="right">{t('右寄せ')}</option>
              </select>
            </label>
            <label>{t('ロゴの高さ（mm）')}
              <input key={`logo${epoch}`} type="number" disabled={!logos.length} min={LOGO_MM.min} max={LOGO_MM.max} defaultValue={l.logo ?? LOGO_MM.base} onChange={e => {
                const n = e.target.valueAsNumber
                if (n >= LOGO_MM.min && n <= LOGO_MM.max) putLook(band, { logo: n === LOGO_MM.base ? undefined : n })
              }} onBlur={e => { e.target.value = String(l.logo ?? LOGO_MM.base) }} />
            </label>
            {([['color', t('文字の色'), BAND_COLOR], ['back', t('背景の色'), '#FFFFFF']] as const).map(([k, label, usual]) => <div key={k} className="band-colour">
              <label>{label}<input type="color" value={(l[k] ?? usual).toLowerCase()} onChange={e => putLook(band, { [k]: e.target.value.toUpperCase() })} /></label>
              {l[k] && <button onClick={() => putLook(band, { [k]: undefined })}>{t('元の色に戻す')}</button>}
            </div>)}
            <label className="check"><input type="checkbox" checked={l.bold ?? usualBold(band)} onChange={e => putLook(band, { bold: e.target.checked === usualBold(band) ? undefined : e.target.checked })} /> {t('太字')}</label>
            <label className="check"><input type="checkbox" checked={!l.plain} onChange={e => putLook(band, { plain: e.target.checked ? undefined : true })} /> {t('区切り線')}</label>
          </div>
        </details>
      </div>
    })}
    {numbered && <label className="check"><input type="checkbox" checked={!!bands.numbered} onChange={e => onChange({ numbered: e.target.checked || undefined })} /> {t('ページ番号と総ページ数')}</label>}
    {error && <p className="small" role="alert" style={{ color: 'var(--danger-text)' }}>{error}</p>}
  </div>
}
