import { describe, expect, it } from 'vitest'
import { type Action, decodeAction } from './action'
import { applyAction, newGame } from './apply'
import { ARDEUR_MAX } from './data/difficulty'
import { allCells, inBounds, manhattan, SIZE, sameCell } from './grid'
import { rngInt } from './rng'
import { type GameState, isFree } from './state'

/**
 * Politique minimale de survie : frapper un gobelin adjacent, sinon s'éloigner
 * du plus proche, sinon jouer au hasard.
 *
 * Un pilote **purement** aléatoire ne convient pas, et ça a été mesuré : sur ces
 * graines il meurt aux tours 1 à 4 sans jamais tuer un gobelin, et les invariants
 * n'observent alors qu'une poignée de positions d'ouverture — répétées des
 * centaines de fois, parce qu'une action refusée ne change rien à l'état. Il faut
 * au minimum survivre pour traverser un meurtre, une onde de choc, un renfort et
 * un passage de vague, c'est-à-dire les situations que ces invariants existent
 * pour surveiller.
 *
 * Cette politique est délibérément dupliquée avec celle de
 * `sim/scripts/gen-golden.ts`, et les deux ne doivent pas être factorisées
 * derrière un même utilitaire : un tel utilitaire devrait vivre dans `sim/`
 * proprement dit, alors que `sim/scripts/**` est exclu à la fois du filet de
 * pureté (`purity.test.ts`) et du hash de source (`sim-source-hash.ts`) — y
 * loger ce pilote ferait qu'une simple retouche de bot change `SIM_VERSION` et
 * invalide tous les rejeux enregistrés, pour une modification qui ne touche
 * aucune règle. Les deux politiques veulent d'ailleurs des choses opposées : le
 * bot du golden veut UNE partie plausible et figée, la promenade des invariants
 * veut de la variété et garde, pour cela, une branche aléatoire que le bot du
 * golden ne doit jamais avoir.
 */
function choose(state: GameState, rng: number): { action: Action; rng: number } {
  const adjacent = state.enemies.find((e) => manhattan(e.cell, state.player) === 1)
  if (adjacent !== undefined) {
    return { action: { t: 'step', to: adjacent.cell }, rng }
  }

  const nearest = [...state.enemies].sort(
    (a, b) => manhattan(a.cell, state.player) - manhattan(b.cell, state.player),
  )[0]
  if (nearest !== undefined) {
    const away = [
      { x: state.player.x + 1, y: state.player.y },
      { x: state.player.x - 1, y: state.player.y },
      { x: state.player.x, y: state.player.y + 1 },
      { x: state.player.x, y: state.player.y - 1 },
    ]
      .filter((c) => inBounds(c) && isFree(state, c))
      .sort((a, b) => manhattan(b, nearest.cell) - manhattan(a, nearest.cell))[0]
    if (away !== undefined) {
      return { action: { t: 'step', to: away }, rng }
    }
  }

  // Plateau vide : une action au hasard, pour que la promenade explore aussi les
  // Bonds et les aspirations plutôt que de seulement fuir et frapper.
  const roll = rngInt(rng, 3 * SIZE * SIZE)
  return { action: decodeAction(roll.value), rng: roll.state }
}

function playGame(seed: number, turns: number): GameState[] {
  const { state } = newGame(seed)
  const seen: GameState[] = [structuredClone(state)]
  let rng = seed ^ 0x9e3779b9
  let attempts = 0
  // Une action refusée ne consomme pas de tour ; elle ne doit donc pas consommer
  // le budget non plus. Le garde-fou sur `attempts` empêche une politique qui ne
  // proposerait que des coups illégaux de boucler indéfiniment.
  while (seen.length <= turns && !state.over && attempts < turns * 50) {
    attempts += 1
    const chosen = choose(state, rng)
    rng = chosen.rng
    if (applyAction(state, chosen.action).ok) {
      seen.push(structuredClone(state))
    }
  }
  return seen
}

const SEEDS = [1, 2, 3, 7, 11, 17, 42, 99, 123, 404, 1337, 2024, 5150, 8080, 9001, 31337]
const RUNS = SEEDS.flatMap((seed) => playGame(seed, 300))

describe('invariants', () => {
  it('a bien traversé des états variés', () => {
    // Compter les états ne suffit pas, et c'est l'erreur que faisait la version
    // précédente : elle en comptait 559, dont environ 540 étaient des doublons
    // produits par des actions refusées, pour six parties mortes au tour 4 sans
    // un seul meurtre. On assure donc que la promenade atteint réellement les
    // situations que les invariants ci-dessous surveillent.
    //
    // Seuils posés sous des valeurs mesurées : 16 graines donnent 256 états,
    // jusqu'au tour 43, avec meurtres, Ardeur, renforts et passage de vague.
    // (214 états, tour 29, avant que `choose` filtre aussi par `isFree` : les
    // graines 404 et 5150 s'y bloquaient sur un même Pas illégal proposé
    // indéfiniment, jusqu'à épuiser leur budget `attempts` sans jamais mourir.)
    expect(RUNS.length).toBeGreaterThan(150)
    expect(RUNS.some((s) => s.enemies.length > 0)).toBe(true)
    expect(RUNS.some((s) => s.stats.kills > 0)).toBe(true)
    expect(RUNS.some((s) => s.ardeur > 0)).toBe(true)
    expect(RUNS.some((s) => s.wave > 1)).toBe(true)
    expect(RUNS.some((s) => s.turn > 20)).toBe(true)
    expect(RUNS.some((s) => s.over)).toBe(true)
    // Le commentaire de couverture au-dessus revendique que la promenade
    // atteint les renforts ; rien ne le vérifiait. Satisfait aujourd'hui par la
    // graine 7, qui atteint 1 renfort au tour 29.
    expect(RUNS.some((s) => s.stats.reinforcements > 0)).toBe(true)
  })

  it('ne met jamais deux gobelins sur la même case', () => {
    for (const state of RUNS) {
      const cells = state.enemies.map((e) => `${e.cell.x},${e.cell.y}`)
      expect(new Set(cells).size).toBe(cells.length)
    }
  })

  it('garde la liste des gobelins triée par id', () => {
    for (const state of RUNS) {
      const ids = state.enemies.map((e) => e.id)
      expect([...ids].sort((a, b) => a - b)).toEqual(ids)
    }
  })

  it('n’attribue jamais deux fois le même id', () => {
    for (const state of RUNS) {
      const ids = [...state.enemies.map((e) => e.id), ...state.embers.map((e) => e.id)]
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('ne pose jamais le joueur sur un obstacle', () => {
    for (const state of RUNS) {
      expect(state.obstacles.some((o) => sameCell(o, state.player))).toBe(false)
    }
  })

  it('ne pose jamais de braise sur une case occupée', () => {
    for (const state of RUNS) {
      for (const ember of state.embers) {
        expect(state.obstacles.some((o) => sameCell(o, ember.cell))).toBe(false)
        expect(state.enemies.some((e) => sameCell(e.cell, ember.cell))).toBe(false)
        // Le §3.4 le nomme explicitement : « un gobelin pourrait éclore sous un
        // autre — ou sous le joueur ». La case du joueur est le cas que ce test
        // ne couvrait pas.
        expect(sameCell(state.player, ember.cell)).toBe(false)
        expect(state.embers.filter((b) => sameCell(b.cell, ember.cell))).toHaveLength(1)
      }
    }
  })

  it('garde tout le monde sur le plateau', () => {
    const board = new Set(allCells().map((c) => `${c.x},${c.y}`))
    for (const state of RUNS) {
      expect(board.has(`${state.player.x},${state.player.y}`)).toBe(true)
      for (const e of state.enemies) {
        expect(board.has(`${e.cell.x},${e.cell.y}`)).toBe(true)
      }
    }
  })

  it('garde l’Ardeur dans [0, 9] et le score positif', () => {
    for (const state of RUNS) {
      expect(state.ardeur).toBeGreaterThanOrEqual(0)
      expect(state.ardeur).toBeLessThanOrEqual(ARDEUR_MAX)
      expect(state.score).toBeGreaterThanOrEqual(0)
    }
  })

  it('garde les cooldowns positifs et bornés', () => {
    for (const state of RUNS) {
      expect(state.cooldowns.leap).toBeGreaterThanOrEqual(0)
      expect(state.cooldowns.leap).toBeLessThanOrEqual(4)
      expect(state.cooldowns.vortex).toBeGreaterThanOrEqual(0)
      expect(state.cooldowns.vortex).toBeLessThanOrEqual(4)
    }
  })

  it('ne fait jamais reculer le tour ni le niveau', () => {
    for (let i = 1; i < RUNS.length; i += 1) {
      const previous = RUNS[i - 1]
      const current = RUNS[i]
      if (previous === undefined || current === undefined) continue
      if (current.turn === 0) continue // début d'une autre partie
      expect(current.turn).toBeGreaterThanOrEqual(previous.turn)
      expect(current.level).toBeGreaterThanOrEqual(previous.level)
    }
  })
})
