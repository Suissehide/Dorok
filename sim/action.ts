/**
 * Les trois actions du joueur, et leur encodage en un entier pour le rejeu.
 *
 * Une action porte une **case**, pas une direction : le §5.1 exige que clavier et
 * souris pilotent une seule sélection, et la case est leur dénominateur commun.
 */
import type { Cell } from './grid'
import { cellKey, SIZE } from './grid'

export type Action =
  | { readonly t: 'step'; readonly to: Cell }
  | { readonly t: 'leap'; readonly to: Cell }
  | { readonly t: 'vortex'; readonly target: Cell }

const KINDS = ['step', 'leap', 'vortex'] as const
const CELLS = SIZE * SIZE

export function actionCell(a: Action): Cell {
  return a.t === 'vortex' ? a.target : a.to
}

export function encodeAction(a: Action): number {
  return KINDS.indexOf(a.t) * CELLS + cellKey(actionCell(a))
}

export function decodeAction(n: number): Action {
  if (!Number.isInteger(n) || n < 0 || n >= KINDS.length * CELLS) {
    throw new Error(`action encodée invalide : ${n}`)
  }
  const kind = KINDS[Math.floor(n / CELLS)]
  const key = n % CELLS
  const cell: Cell = { x: key % SIZE, y: Math.floor(key / SIZE) }
  switch (kind) {
    case 'step':
      return { t: 'step', to: cell }
    case 'leap':
      return { t: 'leap', to: cell }
    case 'vortex':
      return { t: 'vortex', target: cell }
    default:
      throw new Error(`action encodée invalide : ${n}`)
  }
}
