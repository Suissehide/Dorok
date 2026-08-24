/**
 * Le Bond : deux cases en ligne droite, cooldown 3 tours (§3.3).
 *
 * C'est l'outil de rupture. Quand deux gobelins ont refermé la nasse et qu'aucun
 * Pas ne sort de la zone menacée, le Bond passe au-dessus.
 *
 * La case **survolée** peut contenir n'importe quoi — on saute par-dessus. Le
 * Bond **ne frappe pas** et ne provoque rien : il déplace, point.
 */
import { LEAP_COOLDOWN, LEAP_DISTANCE } from '../data/difficulty'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { type GameState, isFree } from '../state'

export function resolveLeap(state: GameState, to: Cell, events: SimEvent[]): boolean {
  if (state.cooldowns.leap > 0) {
    return false
  }

  const from = state.player
  const dx = to.x - from.x
  const dy = to.y - from.y
  const straight =
    (Math.abs(dx) === LEAP_DISTANCE && dy === 0) || (Math.abs(dy) === LEAP_DISTANCE && dx === 0)
  if (!straight) {
    return false
  }

  // `isFree` couvre d'un coup le bord, l'obstacle, la braise, le gobelin et le
  // joueur — la définition de « bloqué » du §3.9, sans en réécrire la liste.
  if (!isFree(state, to)) {
    return false
  }

  state.player = to
  // +1 parce que le décrément a lieu à l'étape 4 du même tour (§3.2) : sans lui,
  // le nombre affiché sur le bouton mentirait d'une unité pendant tout le tour
  // où il compte le plus.
  state.cooldowns.leap = LEAP_COOLDOWN + 1
  events.push({ t: 'player-move', from, to, kind: 'leap' })
  return true
}
