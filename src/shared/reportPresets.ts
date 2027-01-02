import { BY_POSITION, EVERY_ATTACK, PART_GROUPS, newBlock, newId, type Block, type BlockType, type PartGroup, type ReportTemplate } from './customReport'

type Seed = Omit<Partial<Block>, 'id' | 'type'> & { type: BlockType }
const text = (title: string, width: 2 | 4 = 2): Seed => ({ type: 'text', title, width })
const board = (title: string): Seed => ({ type: 'board', title, width: 2 })
const attacks: Seed = { type: 'attack', who: BY_POSITION, groups: { OH: { top: 2, slots: [EVERY_ATTACK] }, OP: { top: 1, slots: [EVERY_ATTACK] }, MB: { top: 2, slots: [EVERY_ATTACK] }, S: { top: 0 } } }

const last = { scope: { recent: 1 } } // the latest match alone, as a score part shows it

interface ReportPreset { id: string; name: string; description: string; pages: Seed[][] }
// Forms contain no team-specific picks, notes, links or statistics. Choosing a form creates a new
// editable copy in the library, never replaces a team's existing template or changes match scope.
export const REPORT_PRESETS: readonly ReportPreset[] = [
  { id: 'opponent', name: '対戦相手分析', description: '相手の全体像、主力選手と攻撃・サーブの傾向を整理します。', pages: [
    [{ type: 'basic' }, { type: 'insights', width: 2, top: 3 }, text('対策のポイント'), { type: 'playerSummary', top: 8 }, { type: 'rotationTable' }, { type: 'attackPie', width: 2, split: 'position' }],
    [{ type: 'heading', title: 'アタックの図' }, attacks, { type: 'heading', title: 'サーブの図' }, { type: 'serve', who: 'most:4' }],
  ] },
  { id: 'team-review', name: '自チーム振り返り', description: '複数試合の推移と技術別成績から継続点・改善点を考えます。', pages: [
    [{ type: 'basic', plain: true }, { type: 'trend', width: 4 }, { type: 'pointShare', width: 2 }, text('継続すること'), { type: 'sideOut' }],
    [{ type: 'reception' }, { type: 'attackTable' }, { type: 'serveTable' }, { type: 'lateGame', width: 2 }, text('次の試合への課題')],
  ] },
  { id: 'attack-defense', name: 'アタック対策', description: '相手の攻撃配分・コースを確認し、ブロックと守備の方針をまとめます。', pages: [
    [{ type: 'lineup', width: 2 }, { type: 'attackPie', width: 2, split: 'place' }, { type: 'rotationSets', width: 4 }, { type: 'recAttack' }, { type: 'attackCombos', top: 5 }],
    [attacks, board('ブロック・守備の配置'), text('ブロック・守備の約束')],
    [{ type: 'heading', title: 'セッターの傾向' }, { type: 'afterFailure', top: 8 }, { type: 'clutchChoices', top: 8 }, { type: 'passDirection', top: 8 }, text('対策のポイント', 4)],
  ] },
  { id: 'serve-strategy', name: 'サーブ戦略', description: '対象チームのレセプションとサーブ傾向を確認し、狙いを記入します。', pages: [
    [{ type: 'reception' }, { type: 'serveTable' }, text('サーブの狙い', 4), board('狙うコース'), text('対策のポイント')],
    [{ type: 'heading', title: 'サーブの図' }, { type: 'serve', who: 'most:8' }],
  ] },
  { id: 'player', name: '選手別分析', description: '選手カードで対象選手を指定し、個人の特徴と課題をまとめます。', pages: [
    [{ type: 'playerCard', width: 4 }, text('選手の特徴'), text('個人の課題'), board('コート図'), text('練習・改善メモ')],
  ] },
  { id: 'briefing', name: '選手配布用', description: '相手のラインナップと試合前に伝えたいポイントを簡潔にまとめます。', pages: [
    [{ type: 'lineup', width: 2 }, { type: 'insights', width: 2, top: 3 }, text('試合前に確認すること', 4), board('コート図'), text('対策のポイント')],
  ] },
  { id: 'post-match', name: '試合後分析', description: '最新の試合について、セットの推移・得失点・改善点を整理します。', pages: [
    [{ type: 'basic', plain: true, ...last }, { type: 'scoreFlow' }, { type: 'pointShare', width: 2, ...last }, { type: 'versus', width: 2, ...last }],
    [{ type: 'rotationTable', ...last }, { type: 'lateGame', width: 2, ...last }, { type: 'attackPie', width: 2, ...last }, text('継続すること'), text('次の試合への課題')],
  ] },
  { id: 'blank', name: '白紙から作成', description: '部品を自由に選び、一からひな形を組み立てます。', pages: [[]] },
]

export function createReportPreset(preset: ReportPreset, translate: (s: string) => string, id = newId): Omit<ReportTemplate, 'id'> {
  const used = new Set<string>()
  return { name: translate(preset.name), pages: preset.pages.map(page => page.map(seed => {
    let key = id()
    while (used.has(key)) key = id()
    used.add(key)
    return { ...newBlock(seed.type), ...structuredClone(seed), id: key, ...(seed.title ? { title: translate(seed.title) } : {}) }
  })) }
}

const ALIASES: Partial<Record<BlockType, string>> = {
  reception: 'レセプ キャッチ パス receive reception pass', serveTable: 'サーブ サービス service serve',
  attackTable: 'スパイク spike kill attack', attack: 'コース スパイク spike chart attack', serve: 'コース サービス service serve chart',
  rotationTable: 'SO BP FBSO sideout break rotation ローテ', sideOut: 'SO BP FBSO sideout break サイドアウト',
  recAttack: 'FBSO reception attack パス', rotationSets: 'setter distribution ローテ トス', setPlaces: 'setter distribution ローテ トス', sets: 'setter distribution トス',
  serveTargets: 'レセプ キャッチ 狙い receiver target break BP', afterFailure: 'トス ミス 被ブロック 次のトス setter error block',
  setRuns: 'セット 連続 setter run', passDirection: 'トス セッター レセプ setter pass zone', clutchChoices: '20点 接戦 デュース クラッチ clutch deuce', courseChanges: 'コース スパイク direction zone',
  lineup: 'starting six ローテ スタメン', board: '作戦盤 戦術 図 tactics court', lateGame: '終盤 接戦 clutch',
  scoreFlow: 'スコア 得点 score', pointShare: '得点 失点 score points', qr: 'URL リンク', video: 'URL リンク video',
}
const norm = (s: string) => s.normalize('NFKC').toLocaleLowerCase()
export function searchReportParts(query: string, names: Record<BlockType, string>, groups: Record<PartGroup, string>) {
  const words = norm(query).trim().split(/\s+/).filter(Boolean)
  return PART_GROUPS.map(g => ({ id: g.id, types: (g.types as readonly BlockType[]).filter(type => {
    const hay = norm(`${names[type]} ${groups[g.id]} ${type} ${ALIASES[type] ?? ''}`)
    return words.every(word => hay.includes(word))
  }) })).filter(g => g.types.length > 0)
}
