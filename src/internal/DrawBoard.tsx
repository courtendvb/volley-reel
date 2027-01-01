import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { errorText } from '../renderer/src/format'
import { UiIcon } from '../renderer/src/components/UiIcon'
import { t } from '../shared/i18n'
import type { ReportMatch } from '../shared/report'
import { COURT_VIEW } from '../shared/reportBoard'
import type { Match, Play } from '../shared/types'
import { matchCam } from './eyeCam.ts'
import type { EyeLook } from './eyeJob.ts'
import { aspectOf } from './eyeMake.ts'
import { dollsOf, posed, stoodAt, type Act, type Fixed, type TrackedBoard } from './toBoard.ts'

// 「トラッキング」 › 図を描く: the button that goes from what is on screen to the report's court drawing, with the players of that moment
// already standing on it.

export const BoardWay = createContext<((b: TrackedBoard) => void) | null>(null) // how the page goes there

export const teamOf = (m: ReportMatch) => m.d.teams[m.side === '*' ? 0 : 1].code.toUpperCase()
export const boardTitle = (p: Pick<Play, 'setNum' | 'score'>, what: string) => `${t('第{0}セット', p.setNum)} ${p.score.home}-${p.score.away} ${what}`.trim()

// what: which moment, for the drawing's caption. look: what was read of this moment already.
export interface Drawn { m: ReportMatch; title: string; acts: Act[]; fixed?: Fixed[]; look?: EyeLook | null }
async function read(match: Match, time: number, d: Drawn): Promise<TrackedBoard> {
  const aspect = aspectOf(match), cam = match.court ? matchCam(match.court.corners, aspect, true) : null
  if (!cam) throw new Error(t('四隅からカメラの位置が分かりません。コートの四隅を合わせ直してください'))
  const look = d.look ?? await window.api.eyeLook(match.id, time)
  const stood = look.around ? stoodAt(look.around, cam, aspect, d.acts, time) : []
  if (!stood.length) throw new Error(t('この瞬間の選手を読み取れませんでした'))
  const balls = look.ball.filter(b => Math.abs(b.sec) < 0.02).flatMap(b => b.at.filter(p => p.sure > 0.3)).sort((a, b) => b.sure - a.sure)
  return { title: d.title, team: teamOf(d.m), matches: [match.id], list: dollsOf(posed({ stood, acts: d.acts, time, balls, cam, aspect, fixed: d.fixed })), view: COURT_VIEW }
}

// time: the frame on screen, asked when the button is pressed.
export function DrawBoard({ match, time, drawn, disabled }: { match: Match; time: () => number; drawn: Drawn; disabled?: boolean }) {
  const go = useContext(BoardWay), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null)
  const turn = useRef(0)
  useEffect(() => { setBusy(false); setError(null); return () => { turn.current++ } }, [match.id, drawn.title]) // another play: no longer wanted
  if (!go || !match.court) return null
  const start = async () => {
    const mine = ++turn.current
    setBusy(true); setError(null)
    try {
      const board = await read(match, time(), drawn)
      if (mine === turn.current) go(board)
    } catch (e) { if (mine === turn.current) setError(errorText(e)) } finally { if (mine === turn.current) setBusy(false) }
  }
  return <>
    <button className="to-board" disabled={busy || disabled} onClick={() => void start()} title={t('この瞬間の選手とボールをマネキンで置いて、図を描く画面を開きます')}><UiIcon name="doll" />{busy ? t('選手を読み取り中…') : t('図を描く')}</button>
    {error && <span className="error">{error}</span>}
  </>
}
