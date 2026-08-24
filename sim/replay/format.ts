/**
 * Le format d'une partie enregistrée : quelques dizaines d'entiers, plus de quoi
 * savoir sous quelles règles ils ont été produits (§10.7).
 *
 * L'empreinte est là parce que le lot 10 va changer `data/difficulty.ts` — c'est
 * son objet. Sans elle, un replay enregistré avant ce changement se rejouerait
 * **sans erreur** et annoncerait un autre score.
 */
import type { Action } from '../action'
import { encodeAction } from '../action'
import { SIM_VERSION } from '../version.generated'

export const REPLAY_FORMAT_VERSION = 1

export interface Replay {
  /** Version du format lui-même, indépendante des règles. */
  readonly v: number
  /** Empreinte de `sim/` au moment de l'enregistrement. */
  readonly rules: string
  readonly seed: number
  readonly actions: readonly number[]
}

export function makeReplay(seed: number): Replay {
  return { v: REPLAY_FORMAT_VERSION, rules: SIM_VERSION, seed, actions: [] }
}

export function withAction(replay: Replay, action: Action): Replay {
  return { ...replay, actions: [...replay.actions, encodeAction(action)] }
}

export function assertCompatible(replay: Replay): void {
  if (replay.v !== REPLAY_FORMAT_VERSION) {
    throw new Error(
      `format d'enregistrement incompatible : v${replay.v}, attendu v${REPLAY_FORMAT_VERSION}`,
    )
  }
  if (replay.rules !== SIM_VERSION) {
    throw new Error(
      `enregistrement produit sous d'autres règles : ${replay.rules}, ` +
        `les règles courantes sont ${SIM_VERSION}`,
    )
  }
}
