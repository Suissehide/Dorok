/**
 * Le Pas et la frappe au contact : **une seule action**, qui fait l'un ou l'autre
 * selon ce qu'il y a sur la case orthogonale visée (§3.3). Gratuite, sans
 * cooldown, toujours disponible.
 *
 * Le joueur **ne se déplace pas quand il frappe**. C'est ce qui rend le calcul de
 * survie simple : après une attaque, la seule chose qui a changé autour de vous,
 * c'est qu'un gobelin a disparu.
 *
 * L'onde de choc n'est **pas** déclenchée ici : `killedAt` remonte à `apply.ts`,
 * qui l'appelle à l'étape 2 du tour. Une règle ignore où elle est appelée.
 */
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { manhattan, sameCell } from '../grid'
import { enemyAt, type GameState, occupantAt } from '../state'
import { award, killScore, raiseArdeur } from './scoring'

export interface StepOutcome {
  readonly ok: boolean
  /** La case du gobelin tué, si l'action était une frappe. */
  readonly killedAt: Cell | null
}

const REFUSED: StepOutcome = { ok: false, killedAt: null }

export function resolveStep(state: GameState, to: Cell, events: SimEvent[]): StepOutcome {
  const from = state.player

  // Attendre : un Pas de zéro case (§3.3). Ça ne fait rien gagner — les gobelins
  // avancent quand même — mais ça évite qu'un joueur acculé soit forcé de se
  // jeter sur un gobelin, et ça décale la parité des poursuivants pour qu'ils
  // arrivent un par un plutôt qu'ensemble.
  if (sameCell(to, from)) {
    events.push({ t: 'player-move', from, to, kind: 'wait' })
    return { ok: true, killedAt: null }
  }

  if (manhattan(from, to) !== 1) {
    return REFUSED
  }

  switch (occupantAt(state, to)) {
    case 'free': {
      state.player = to
      events.push({ t: 'player-move', from, to, kind: 'step' })
      return { ok: true, killedAt: null }
    }
    case 'enemy': {
      const enemy = enemyAt(state, to)
      if (enemy === undefined) {
        return REFUSED
      }
      events.push({ t: 'strike', target: to })
      // `filter` plutôt que `splice` : l'invariant « trié par id » se conserve
      // sans y penser, et l'ancien tableau ne fuit vers aucun clone.
      state.enemies = state.enemies.filter((e) => e.id !== enemy.id)
      state.stats.kills += 1
      events.push({ t: 'enemy-die', id: enemy.id, at: to })
      raiseArdeur(state, events)
      award(state, killScore(state.ardeur), to, 'kill', events)
      return { ok: true, killedAt: to }
    }
    // Obstacle, braise, hors plateau — et `player`, qui ne peut pas survenir ici
    // puisque la case du joueur a déjà été traitée en « attendre ».
    default:
      return REFUSED
  }
}
