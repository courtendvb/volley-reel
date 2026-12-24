// Skill / evaluation names (design §3.7). The same effect means different things per skill.
// The Japanese and English screens use the English scout words; the Spanish, Portuguese and Italian
// screens use their own.
// Will move to project.json so it can be edited by hand.
import { getLang, type Lang } from './i18n'

export const SKILL_CODES = ['S', 'R', 'A', 'B', 'D', 'E'] as const

const SKILLS: Record<string, string> = {
  S: 'Serve', R: 'Reception', A: 'Attack', B: 'Block', D: 'Dig', E: 'Set',
}
const SKILLS_ES: Record<string, string> = {
  S: 'Saque', R: 'Recepción', A: 'Ataque', B: 'Bloqueo', D: 'Defensa', E: 'Armado',
}

const EFFECTS: Record<string, Record<string, string>> = {
  S: { '#': 'Ace', '+': 'Positive', '!': 'OK', '-': 'Negative', '/': 'Overpass', '=': 'Error' },
  R: { '#': 'Perfect', '+': 'Positive', '!': 'OK', '-': 'Negative', '/': 'Overpass', '=': 'Error' },
  A: { '#': 'Kill', '+': 'Positive', '!': 'Recovered', '-': 'Negative', '/': 'Blocked', '=': 'Error' },
  B: { '#': 'Kill block', '+': 'Positive', '!': 'Poor', '-': 'Negative', '/': 'Invasion', '=': 'Error' },
  D: { '#': 'Perfect', '+': 'Positive', '!': 'OK', '-': 'Negative', '/': 'Overpass', '=': 'Error' },
  E: { '#': 'Perfect', '+': 'Positive', '!': 'OK', '-': 'Negative', '/': 'Poor', '=': 'Error' },
}
// Agreeing with the skill: la recepción / la defensa are feminine, the rest masculine.
const EFFECTS_ES: Record<string, Record<string, string>> = {
  S: { '#': 'Ace', '+': 'Positivo', '!': 'OK', '-': 'Negativo', '/': 'Devuelta', '=': 'Error' },
  R: { '#': 'Perfecta', '+': 'Positiva', '!': 'OK', '-': 'Negativa', '/': 'Devuelta', '=': 'Error' },
  A: { '#': 'Punto', '+': 'Positivo', '!': 'Recuperado', '-': 'Negativo', '/': 'Bloqueado', '=': 'Error' },
  B: { '#': 'Punto', '+': 'Positivo', '!': 'Malo', '-': 'Negativo', '/': 'Invasión', '=': 'Error' },
  D: { '#': 'Perfecta', '+': 'Positiva', '!': 'OK', '-': 'Negativa', '/': 'Devuelta', '=': 'Error' },
  E: { '#': 'Perfecto', '+': 'Positivo', '!': 'OK', '-': 'Negativo', '/': 'Malo', '=': 'Error' },
}
const SKILLS_PT: Record<string, string> = {
  S: 'Saque', R: 'Recepção', A: 'Ataque', B: 'Bloqueio', D: 'Defesa', E: 'Levantamento',
}
const SKILLS_IT: Record<string, string> = {
  S: 'Battuta', R: 'Ricezione', A: 'Attacco', B: 'Muro', D: 'Difesa', E: 'Alzata',
}
// a recepção / a defesa are feminine, the rest masculine.
const EFFECTS_PT: Record<string, Record<string, string>> = {
  S: { '#': 'Ace', '+': 'Positivo', '!': 'OK', '-': 'Negativo', '/': 'Devolvida', '=': 'Erro' },
  R: { '#': 'Perfeita', '+': 'Positiva', '!': 'OK', '-': 'Negativa', '/': 'Devolvida', '=': 'Erro' },
  A: { '#': 'Ponto', '+': 'Positivo', '!': 'Recuperado', '-': 'Negativo', '/': 'Bloqueado', '=': 'Erro' },
  B: { '#': 'Ponto', '+': 'Positivo', '!': 'Ruim', '-': 'Negativo', '/': 'Invasão', '=': 'Erro' },
  D: { '#': 'Perfeita', '+': 'Positiva', '!': 'OK', '-': 'Negativa', '/': 'Devolvida', '=': 'Erro' },
  E: { '#': 'Perfeito', '+': 'Positivo', '!': 'OK', '-': 'Negativo', '/': 'Ruim', '=': 'Erro' },
}
// la battuta / ricezione / difesa / alzata are feminine, l'attacco and il muro masculine.
const EFFECTS_IT: Record<string, Record<string, string>> = {
  S: { '#': 'Ace', '+': 'Positiva', '!': 'OK', '-': 'Negativa', '/': 'Di là', '=': 'Errore' },
  R: { '#': 'Perfetta', '+': 'Positiva', '!': 'OK', '-': 'Negativa', '/': 'Di là', '=': 'Errore' },
  A: { '#': 'Punto', '+': 'Positivo', '!': 'Recuperato', '-': 'Negativo', '/': 'Murato', '=': 'Errore' },
  B: { '#': 'Punto', '+': 'Positivo', '!': 'Scarso', '-': 'Negativo', '/': 'Invasione', '=': 'Errore' },
  D: { '#': 'Perfetta', '+': 'Positiva', '!': 'OK', '-': 'Negativa', '/': 'Di là', '=': 'Errore' },
  E: { '#': 'Perfetta', '+': 'Positiva', '!': 'OK', '-': 'Negativa', '/': 'Scarsa', '=': 'Errore' },
}

// The "type" letter after the skill: the tempo of the ball.
export const TEMPO_CODES = ['H', 'M', 'Q', 'T', 'U', 'N', 'O']
const TEMPOS: Record<string, string> = {
  H: 'High', M: 'Half', Q: 'Quick', T: 'Tense', U: 'Super', N: 'Fast', O: 'Other',
}
const TEMPOS_ES: Record<string, string> = {
  H: 'Alta', M: 'Media', Q: 'Rápida', T: 'Tensa', U: 'Súper', N: 'Veloz', O: 'Otra',
}
const TEMPOS_PT: Record<string, string> = {
  H: 'Alta', M: 'Meia', Q: 'Rápida', T: 'Tensa', U: 'Super', N: 'Veloz', O: 'Outra',
}
const TEMPOS_IT: Record<string, string> = {
  H: 'Alta', M: 'Mezza', Q: 'Veloce', T: 'Tesa', U: 'Super', N: 'Rapida', O: 'Altra',
}
// Attacks: how the ball was hit (the letter after the zones).
export const HIT_CODES = ['H', 'P', 'T']
const HITS: Record<string, string> = { H: 'Hard', P: 'Soft', T: 'Tip' }
const HITS_ES: Record<string, string> = { H: 'Potente', P: 'Suave', T: 'Finta' }

const HITS_PT: Record<string, string> = { H: 'Forte', P: 'Fraco', T: 'Largada' }
const HITS_IT: Record<string, string> = { H: 'Forte', P: 'Piazzata', T: 'Pallonetto' }

// The interface language's words; Japanese and English screens share the English ones.
const words = <T>(en: T, own: Record<Exclude<Lang, 'ja' | 'en'>, T>): T => {
  const l = getLang()
  return l === 'ja' || l === 'en' ? en : own[l]
}
const skills = () => words(SKILLS, { es: SKILLS_ES, pt: SKILLS_PT, it: SKILLS_IT })

export const skillName = (skill: string): string => skills()[skill] ?? skill
// All six evaluations of a skill by their code, or undefined for an unknown skill.
export const effectNames = (skill: string): Record<string, string> | undefined => words(EFFECTS, { es: EFFECTS_ES, pt: EFFECTS_PT, it: EFFECTS_IT })[skill]
export const effectName = (skill: string, effect: string): string => effectNames(skill)?.[effect] ?? effect
export const tempoName = (tempo: string): string => words(TEMPOS, { es: TEMPOS_ES, pt: TEMPOS_PT, it: TEMPOS_IT })[tempo] ?? tempo
export const hitName = (hit: string): string => words(HITS, { es: HITS_ES, pt: HITS_PT, it: HITS_IT })[hit] ?? hit
// The free ball, a skill of its own only in the "plays around" search.
export const freeballName = (): string => words('Freeball', { es: 'Pelota fácil', pt: 'Bola de graça', it: 'Free ball' })

// The play list's narrower words, where the full ones crowd the row.
const SHORT: Record<string, string> = {
  Reception: 'Rec', Positive: 'Pos', Negative: 'Neg', Recovered: 'Recov',
  Recepción: 'Rec', Positivo: 'Pos', Positiva: 'Pos', Negativo: 'Neg', Negativa: 'Neg', Recuperado: 'Recup',
  Perfecto: 'Perf', Perfecta: 'Perf', // "Armado · Perfecto" pushed the combination (KM…) out of the row
  Recepção: 'Rec', Levantamento: 'Lev', Perfeito: 'Perf', Perfeita: 'Perf',
  Ricezione: 'Ric', Recuperato: 'Recup', Perfetta: 'Perf',
}
const short = (name: string): string => SHORT[name] ?? name
export const shortSkillName = (skill: string): string => short(skillName(skill))
export const shortEffectName = (skill: string, effect: string): string => short(effectName(skill, effect))

export function playLabel(skill: string, effect: string): string {
  return `${skillName(skill)} · ${effectName(skill, effect)}`
}
