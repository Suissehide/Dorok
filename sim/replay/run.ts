/**
 * Rejoue un enregistrement. Le jeu étant entièrement jouable sans rendu (§6.3),
 * c'est un simple pli sur la liste d'actions.
 *
 * Le rejeu **refuse** un enregistrement produit sous d'autres règles au lieu de
 * le rejouer silencieusement et d'annoncer un autre score.
 */
import { decodeAction } from '../action'
import { applyAction, newGame } from '../apply'
import type { SimEvent } from '../events'
import type { GameState } from '../state'
import { assertCompatible, type Replay } from './format'

export interface ReplayResult {
  readonly state: GameState
  /** Les événements, groupés par tour joué. */
  readonly turns: readonly (readonly SimEvent[])[]
  /**
   * Les actions que la simulation a refusées. Comptées et non ignorées : un
   * enregistrement qui en contient est le signe que les règles ont changé sous
   * lui, ou qu'un enregistreur a laissé passer un coup illégal.
   */
  readonly refused: number
}

export function runReplay(replay: Replay): ReplayResult {
  assertCompatible(replay)

  const first = newGame(replay.seed)
  const state = first.state
  const turns: SimEvent[][] = []
  let refused = 0

  for (const encoded of replay.actions) {
    if (state.over) {
      break
    }
    const result = applyAction(state, decodeAction(encoded))
    if (result.ok) {
      turns.push([...result.events])
    } else {
      refused += 1
    }
  }

  return { state, turns, refused }
}
