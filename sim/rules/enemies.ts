/**
 * Le déplacement des gobelins : une case vers le joueur, à l'étape 5 du tour,
 * **dans l'ordre croissant des identifiants** — donc d'ancienneté (§3.4).
 *
 * Toute la difficulté du jeu tient dans un corollaire : terminer son tour à
 * distance 1 d'un gobelin vivant, c'est mourir, sauf si le chemin lui est bloqué.
 * On ne joue pas contre les gobelins présents, on joue contre leur position au
 * tour suivant.
 *
 * Corollaire du corollaire, tout aussi important : avoir un gobelin adjacent au
 * **début** de son tour est une occasion, pas un danger. C'est quand ils sont
 * deux que ça devient mortel — on n'en tue qu'un par tour, et l'autre entre.
 */
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import type { Enemy, GameState } from '../state'
import { occupantAt } from '../state'

/**
 * Le joueur n'est **pas** un obstacle pour un gobelin : le §3.4 énumère ce qui
 * bloque — bord, obstacle, gobelin, braise — et n'y met pas le joueur. Entrer sur
 * sa case est la défaite, pas un mouvement illégal.
 */
function passableForEnemy(state: GameState, c: Cell): boolean {
  const occupant = occupantAt(state, c)
  return occupant === 'free' || occupant === 'player'
}

export function enemyDestination(state: GameState, enemy: Enemy): Cell | null {
  const dx = state.player.x - enemy.cell.x
  const dy = state.player.y - enemy.cell.y

  const horizontal: Cell = { x: enemy.cell.x + Math.sign(dx), y: enemy.cell.y }
  const vertical: Cell = { x: enemy.cell.x, y: enemy.cell.y + Math.sign(dy) }

  // `bias` est tiré une fois par la graine à l'apparition et ne change jamais.
  // Sans lui, tous les gobelins à distance égale en diagonale se comporteraient
  // identiquement et arriveraient en file indienne — plus facile *et* plus
  // artificiel.
  const preferHorizontal =
    Math.abs(dx) > Math.abs(dy) || (Math.abs(dx) === Math.abs(dy) && enemy.bias === 0)

  // Seuls les axes d'écart non nul sont candidats : un écart nul ne désigne
  // aucune direction, il ne peut donc pas servir de repli. Un gobelin aligné avec
  // le joueur et bloqué reste sur place.
  const candidates: Cell[] = []
  if (preferHorizontal) {
    if (dx !== 0) candidates.push(horizontal)
    if (dy !== 0) candidates.push(vertical)
  } else {
    if (dy !== 0) candidates.push(vertical)
    if (dx !== 0) candidates.push(horizontal)
  }

  for (const candidate of candidates) {
    if (passableForEnemy(state, candidate)) {
      return candidate
    }
  }
  return null
}

export function moveEnemies(state: GameState, events: SimEvent[]): void {
  // `state.enemies` est trié par id croissant (invariant du §6.4), donc l'itérer
  // dans l'ordre suffit. L'ordre est observable : un gobelin qui bouge libère sa
  // case pour celui qui le suit, et deux ordres différents donnent deux plateaux
  // différents.
  for (const enemy of state.enemies) {
    const to = enemyDestination(state, enemy)
    if (to === null) {
      continue
    }
    const from = enemy.cell
    enemy.cell = to
    events.push({ t: 'enemy-move', id: enemy.id, from, to })
  }
}
