/**
 * L'Ardeur et le score — la seule ressource visible du jeu en dehors des
 * cooldowns, et elle est purement offensive.
 *
 * Tout l'écart entre deux joueurs est ici (§3.6) : le premier gobelin d'une série
 * vaut 10, le troisième en vaut 30. C'est ce qui donne à l'aspiration sa raison
 * d'être malgré le fait qu'elle ne tue personne — elle sert à ce que le prochain
 * gobelin soit là au bon moment.
 */
import { ARDEUR_MAX } from '../data/difficulty'
import type { ScoreReason, SimEvent } from '../events'
import type { Cell } from '../grid'
import type { GameState } from '../state'

export function killScore(ardeur: number): number {
  return 10 * ardeur
}

export function waveClearScore(par: number, turnsUsed: number): number {
  return Math.max(0, 25 + 10 * (par - turnsUsed))
}

export function levelClearScore(level: number): number {
  return 100 * level
}

export function raiseArdeur(state: GameState, events: SimEvent[]): void {
  const from = state.ardeur
  state.ardeur = Math.min(ARDEUR_MAX, from + 1)
  state.stats.bestArdeur = Math.max(state.stats.bestArdeur, state.ardeur)
  if (state.ardeur !== from) {
    events.push({ t: 'ardeur', from, to: state.ardeur })
  }
}

/**
 * −1, et non une remise à zéro. C'est délibéré : ça laisse **un tour de manœuvre
 * gratuit** entre deux meurtres — une aspiration, un repositionnement, un Bond
 * coûtent un point d'Ardeur, pas la série. C'est exactement la marge dont le jeu
 * a besoin pour que l'outil de placement reste jouable (§3.6).
 */
export function decayArdeur(state: GameState, events: SimEvent[]): void {
  const from = state.ardeur
  state.ardeur = Math.max(0, from - 1)
  if (state.ardeur !== from) {
    events.push({ t: 'ardeur', from, to: state.ardeur })
  }
}

export function award(
  state: GameState,
  amount: number,
  at: Cell | null,
  reason: ScoreReason,
  events: SimEvent[],
): void {
  state.score += amount
  events.push({ t: 'score', amount, at, reason })
}
