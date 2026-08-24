/**
 * Ce qui fait arriver les gobelins, et ce qui fait avancer la partie : les
 * braises, les vagues, les niveaux, le par et les renforts (§3.7).
 *
 * **Le par est ce qui fait exister le jeu**, pas la difficulté des ennemis. Le
 * §3.10 l'a mesuré : sans lui, avec des vagues finies et des vitesses égales, le
 * joueur n'est jamais obligé d'engager — il tourne, les gobelins le suivent à
 * distance 2, et rien ne se passe pendant 400 tours.
 */
import { arenaForLevel, arenaIndexForLevel } from '../data/arenas'
import {
  enemiesInWave,
  parForWave,
  REINFORCEMENT_PERIOD,
  SPAWN_MAX_DISTANCE,
  SPAWN_MIN_DISTANCE,
  wavesInLevel,
} from '../data/difficulty'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import { allCells, manhattan, START } from '../grid'
import { rngInt, rngPick } from '../rng'
import type { GameState } from '../state'
import { isFree } from '../state'
import { award, levelClearScore, waveClearScore } from './scoring'

/**
 * Aucun gobelin n'apparaît directement : chaque apparition passe par une braise,
 * qui **occupe la case** pendant un tour (§3.4). Sans cela, un gobelin pourrait
 * éclore sous un autre — ou sous le joueur.
 */
export function spawnEmber(
  state: GameState,
  reason: 'wave' | 'reinforcement',
  events: SimEvent[],
): boolean {
  const near = allCells().filter((c) => {
    const d = manhattan(c, state.player)
    return d >= SPAWN_MIN_DISTANCE && d <= SPAWN_MAX_DISTANCE && isFree(state, c)
  })
  const pool =
    near.length > 0
      ? near
      : allCells().filter(
          (c) => manhattan(c, state.player) >= SPAWN_MIN_DISTANCE && isFree(state, c),
        )

  if (pool.length === 0) {
    // Consigné plutôt que tu : ce cas doit se voir en test, pas disparaître.
    events.push({ t: 'no-spawn-room', wanted: 1 })
    return false
  }

  const cell = rngPick(state.rngState, pool)
  const bias = rngInt(cell.state, 2)
  state.rngState = bias.state

  const ember = {
    id: state.nextId,
    cell: cell.value,
    bias: bias.value === 0 ? (0 as const) : (1 as const),
  }
  state.nextId += 1
  state.embers.push(ember)
  events.push({ t: 'ember', id: ember.id, at: ember.cell, reason })
  return true
}

export function beginWave(state: GameState, events: SimEvent[]): void {
  state.wave += 1
  state.turnInWave = 0
  const count = enemiesInWave(state.level, state.wave)
  state.par = parForWave(count)
  for (let i = 0; i < count; i += 1) {
    spawnEmber(state, 'wave', events)
  }
}

/**
 * L'éclosion a lieu à l'étape 7, **après** le déplacement : un gobelin qui éclôt
 * ne joue pas le tour de son éclosion. Il apparaît, immobile, et le joueur a un
 * tour plein pour en tenir compte (§3.2).
 */
export function hatchEmbers(state: GameState, events: SimEvent[]): void {
  for (const ember of state.embers) {
    state.enemies.push({ id: ember.id, kind: DEFAULT_KIND, cell: ember.cell, bias: ember.bias })
    events.push({ t: 'hatch', id: ember.id, at: ember.cell })
  }
  state.embers = []
  // L'invariant « trié par id » est ce qui rend l'ordre de l'étape 5 déterministe.
  state.enemies.sort((a, b) => a.id - b.id)
}

/**
 * Tant que la vague n'est pas nettoyée au-delà du par, un renfort tous les six
 * tours. Il n'y a donc pas de plateau où camper : un joueur qui fuit sans jamais
 * frapper ne « perd » pas, il gagne 0 point et meurt quand le plateau se referme.
 */
export function maybeReinforce(state: GameState, events: SimEvent[]): void {
  if (state.turnInWave <= state.par) {
    return
  }
  if ((state.turnInWave - state.par) % REINFORCEMENT_PERIOD !== 0) {
    return
  }
  if (spawnEmber(state, 'reinforcement', events)) {
    state.stats.reinforcements += 1
  }
}

export function advanceIfCleared(state: GameState, events: SimEvent[]): void {
  // Nettoyée = ni gobelin, ni braise.
  if (state.enemies.length > 0 || state.embers.length > 0) {
    return
  }

  events.push({ t: 'wave-clear', wave: state.wave, turnsUsed: state.turnInWave, par: state.par })
  award(state, waveClearScore(state.par, state.turnInWave), null, 'wave-clear', events)

  if (state.wave < wavesInLevel(state.level)) {
    beginWave(state, events)
    return
  }

  events.push({ t: 'level-clear', level: state.level })
  award(state, levelClearScore(state.level), null, 'level-clear', events)

  state.level += 1
  state.wave = 0
  state.arena = arenaIndexForLevel(state.seed, state.level)
  state.obstacles = arenaForLevel(state.seed, state.level).obstacles
  state.player = START
  state.cooldowns = { leap: 0, vortex: 0 }
  // L'Ardeur est **conservée** : c'est le seul fil qui traverse un changement de
  // niveau, et ça récompense d'enchaîner la première vague du niveau suivant.
  // Le joueur est replacé avant `beginWave`, dont les distances d'apparition en
  // dépendent.
  beginWave(state, events)
}
