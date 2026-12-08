// アタック詳細 (分析), for the accounts allowed it: attack combinations counted as one. P1 and P2
// (Zone 4 high and high short) go together as P1+P2, P4 and P5 as P4+P5.
export const COMBO_MERGES: string[][] = [['P1', 'P2'], ['P4', 'P5']]

// The combination an attack's code counts under (itself when it is not merged).
export function mergedCombo(code: string): string {
  const group = COMBO_MERGES.find(g => g.includes(code))
  return group ? group.join('+') : code
}
