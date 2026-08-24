/**
 * L'état de jeu et les questions qu'on lui pose sur l'occupation des cases.
 *
 * `GameState` est une structure de données **ordinaire** : pas de classe, pas
 * d'ECS, pas de référence croisée. C'est ce qui rend `structuredClone(state)`
 * suffisant pour prévisualiser exactement une action (§5.4) — la fonctionnalité
 * dont l'UI du lot 5 dépend entièrement.
 */
import { arenaForLevel, arenaIndexForLevel } from './data/arenas'
import type { EnemyKind } from './data/enemies'
import type { Cell } from './grid'
import { inBounds, START, sameCell } from './grid'

export interface Enemy {
  id: number
  kind: EnemyKind
  cell: Cell
  /** 0 = axe horizontal préféré, 1 = vertical. Tiré à l'apparition, jamais changé. */
  bias: 0 | 1
}

export interface Ember {
  id: number
  cell: Cell
  /** Porté dès la braise : l'éclosion le recopie tel quel sur le gobelin (§3.4). */
  bias: 0 | 1
}

export interface GameState {
  seed: number
  level: number
  wave: number
  /** Depuis le début de la partie. */
  turn: number
  turnInWave: number
  par: number
  score: number
  /** Borné à [0, ARDEUR_MAX]. */
  ardeur: number
  /** Index dans `ARENAS`. */
  arena: number
  /** Figé pour la durée du niveau. */
  obstacles: readonly Cell[]
  player: Cell
  cooldowns: { leap: number; vortex: number }
  /** Invariant : trié par `id` croissant. */
  enemies: Enemy[]
  embers: Ember[]
  nextId: number
  /**
   * L'état du RNG vit **dans** l'état, pas à côté : c'est ce qui rend un clone
   * exact, y compris pour une action qui consomme du hasard (§6.4).
   */
  rngState: number
  over: boolean
  stats: { kills: number; bestArdeur: number; reinforcements: number }
}

export type Occupant = 'outside' | 'obstacle' | 'enemy' | 'ember' | 'player' | 'free'

/**
 * **L'ordre des tests est normatif.** `enemy` passe avant `player` : à l'étape 5
 * d'un tour, un gobelin qui entre sur la case du joueur signe la défaite (§3.2
 * étape 6), et la case doit dès cet instant être vue comme prise — sans quoi un
 * second gobelin y entrerait dans la même boucle et deux gobelins partageraient
 * une case, ce qu'aucune règle n'autorise.
 */
export function occupantAt(state: GameState, c: Cell): Occupant {
  if (!inBounds(c)) {
    return 'outside'
  }
  if (state.obstacles.some((o) => sameCell(o, c))) {
    return 'obstacle'
  }
  if (state.enemies.some((e) => sameCell(e.cell, c))) {
    return 'enemy'
  }
  if (state.embers.some((b) => sameCell(b.cell, c))) {
    return 'ember'
  }
  if (sameCell(state.player, c)) {
    return 'player'
  }
  return 'free'
}

/** « Libre » au sens strict du §3.9 : ni bord, ni obstacle, ni braise, ni gobelin, ni joueur. */
export function isFree(state: GameState, c: Cell): boolean {
  return occupantAt(state, c) === 'free'
}

export function enemyAt(state: GameState, c: Cell): Enemy | undefined {
  return state.enemies.find((e) => sameCell(e.cell, c))
}

/**
 * L'état **d'avant la première vague** : `wave: 0`, plateau vide. C'est
 * `newGame` (apply.ts) qui appelle ensuite `beginWave`. Séparer les deux évite
 * un cycle d'import entre `state.ts` et `rules/waves.ts`, et donne aux tests de
 * règles un état nu sur lequel poser exactement la configuration qu'ils veulent.
 */
export function createGame(seed: number): GameState {
  const level = 1
  return {
    seed,
    level,
    wave: 0,
    turn: 0,
    turnInWave: 0,
    par: 0,
    score: 0,
    ardeur: 0,
    arena: arenaIndexForLevel(seed, level),
    obstacles: arenaForLevel(seed, level).obstacles,
    player: START,
    cooldowns: { leap: 0, vortex: 0 },
    enemies: [],
    embers: [],
    nextId: 1,
    rngState: seed >>> 0,
    over: false,
    stats: { kills: 0, bestArdeur: 0, reinforcements: 0 },
  }
}
