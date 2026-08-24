/**
 * mulberry32, écrit en fonction **pure** : l'état entre en argument et ressort
 * avec la valeur. Il n'y a pas de générateur-objet dans ce jeu.
 *
 * C'est la condition du §5.4 : `rngState` vit dans `GameState`, donc
 * `structuredClone(state)` capture aussi le hasard, et prévisualiser une action
 * qui tire au sort n'avance pas le hasard de la partie réelle.
 */

export interface Roll<T> {
  readonly value: T
  readonly state: number
}

export function rngNext(state: number): Roll<number> {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next }
}

export function rngInt(state: number, maxExclusive: number): Roll<number> {
  const roll = rngNext(state)
  return { value: Math.floor(roll.value * maxExclusive), state: roll.state }
}

export function rngPick<T>(state: number, items: readonly T[]): Roll<T> {
  const roll = rngInt(state, items.length)
  const item = items[roll.value]
  if (item === undefined) {
    throw new Error('rngPick() sur une liste vide')
  }
  return { value: item, state: roll.state }
}
