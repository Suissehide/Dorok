/**
 * L'Aspiration : un vortex qui tire d'une case tout ce qui l'entoure, et **ne tue
 * jamais** (§3.3). Cible à ≤ 3 du joueur, effet à ≤ 2 de la cible — donc portée
 * maximale de 5, de quoi agir bien avant que la menace soit dangereuse.
 *
 * C'est une action de **placement**, et rien d'autre. Elle ne rapporte jamais un
 * point directement ; elle les rapporte tous indirectement, parce qu'elle est le
 * seul moyen de décider **qui arrive, et quand**. C'est la file d'attente que le
 * joueur organise, pas le combat.
 *
 * Elle **peut vous tuer** : rien n'interdit de tirer un gobelin sur la case
 * adjacente à la vôtre, et à l'étape 5 du même tour il vous marche dessus. D'où
 * l'avertissement obligatoire du §5.4, côté rendu.
 */
import { VORTEX_AIM_RANGE, VORTEX_COOLDOWN, VORTEX_EFFECT_RADIUS } from '../data/difficulty'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { inBounds, manhattan, sameCell } from '../grid'
import type { Enemy, GameState } from '../state'
import { isFree } from '../state'

export function resolveVortex(state: GameState, target: Cell, events: SimEvent[]): boolean {
  if (state.cooldowns.vortex > 0) {
    return false
  }
  if (!inBounds(target) || manhattan(state.player, target) > VORTEX_AIM_RANGE) {
    return false
  }

  state.cooldowns.vortex = VORTEX_COOLDOWN + 1
  events.push({ t: 'vortex', target })

  // Un gobelin **sur** la case cible n'est pas concerné : le vortex tire vers
  // lui-même, il n'a nulle part où aller.
  const pulled = state.enemies
    .filter((e) => !sameCell(e.cell, target) && manhattan(e.cell, target) <= VORTEX_EFFECT_RADIUS)
    // Les plus proches d'abord, à distance égale le plus petit identifiant.
    // Sans cet ordre, un gobelin lointain heurterait une case que le gobelin
    // proche allait libérer, et l'ordre de création des entités changerait le
    // résultat — c'est-à-dire que la même situation donnerait deux issues.
    .sort((a, b) => manhattan(a.cell, target) - manhattan(b.cell, target) || a.id - b.id)

  for (const enemy of pulled) {
    const to = pullDestination(enemy, target)
    // Occupée par quoi que ce soit — obstacle, autre gobelin, braise, le joueur,
    // hors plateau : il ne bouge pas. Il ne meurt pas, il n'est pas étourdi, il
    // ne se passe rien.
    if (isFree(state, to)) {
      const from = enemy.cell
      enemy.cell = to
      events.push({ t: 'enemy-pull', id: enemy.id, from, to })
    } else {
      events.push({ t: 'pull-blocked', id: enemy.id, at: enemy.cell })
    }
  }

  return true
}

/**
 * Une case en direction de la cible, sur l'axe où l'écart est le plus grand ; à
 * égalité, sur l'axe donné par le `bias` du gobelin (§3.3).
 *
 * Le cas « les deux écarts nuls » n'existe pas ici : il désignerait un gobelin
 * posé sur la cible, que l'appelant a déjà exclu.
 */
function pullDestination(enemy: Enemy, target: Cell): Cell {
  const dx = target.x - enemy.cell.x
  const dy = target.y - enemy.cell.y
  const horizontal =
    Math.abs(dx) > Math.abs(dy) || (Math.abs(dx) === Math.abs(dy) && enemy.bias === 0)
  return horizontal
    ? { x: enemy.cell.x + Math.sign(dx), y: enemy.cell.y }
    : { x: enemy.cell.x, y: enemy.cell.y + Math.sign(dy) }
}
