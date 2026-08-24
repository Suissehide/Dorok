/**
 * L'onde de choc : la mort d'un gobelin repousse ses quatre voisins orthogonaux
 * d'une case, en s'éloignant de lui (§3.5).
 *
 * Elle **ne se propage pas en chaîne** — une seule passe, sur les voisins
 * immédiats du mort et eux seuls — et elle **ne tue personne**. Un gobelin dont
 * la case d'arrivée est occupée par quoi que ce soit ne bouge pas : il n'est ni
 * blessé, ni étourdi.
 *
 * Elle **ne peut pas atteindre le joueur** : toute case atteinte est à distance 2
 * du mort, or le joueur est à distance 1 puisqu'il vient de frapper au contact.
 * Ce n'est pas une coïncidence à surveiller mais une décision (§10.1), et
 * `shockwave.test.ts` en fait la preuve exhaustive.
 */
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { DIRECTIONS, translate } from '../grid'
import { enemyAt, type GameState, isFree } from '../state'

export function resolveShockwave(state: GameState, at: Cell, events: SimEvent[]): void {
  const pushed: { id: number; from: Cell; to: Cell }[] = []
  const blocked: number[] = []

  // Les quatre résolutions sont indépendantes : les sources sont à distance 1 de
  // `at`, les destinations à distance 2, et deux directions distinctes donnent
  // deux destinations distinctes. Aucun poussé ne peut donc bloquer un autre, et
  // l'ordre de DIRECTIONS ne fixe que l'ordre d'animation.
  for (const v of DIRECTIONS) {
    const enemy = enemyAt(state, translate(at, v))
    if (enemy === undefined) {
      continue
    }
    const to = translate(at, v, 2)
    if (isFree(state, to)) {
      pushed.push({ id: enemy.id, from: enemy.cell, to })
      enemy.cell = to
    } else {
      blocked.push(enemy.id)
    }
  }

  // Émis même vide : le rendu doit pouvoir jouer l'anneau de poussière d'une
  // mort qui n'a repoussé personne.
  events.push({ t: 'shockwave', at, pushed, blocked })
}
