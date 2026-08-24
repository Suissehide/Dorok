import { describe, expect, it } from 'vitest'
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
import type { Cell } from '../grid'
import { allCells, manhattan, START, sameCell } from '../grid'
import { createGame, type GameState } from '../state'
import { advanceIfCleared, beginWave, hatchEmbers, maybeReinforce, spawnEmber } from './waves'

function bare(seed = 1): GameState {
  const state = createGame(seed)
  state.obstacles = []
  return state
}

describe('spawnEmber', () => {
  it('pose une braise entre 3 et 5 cases du joueur, sur une case libre', () => {
    const state = bare()
    const events: SimEvent[] = []
    expect(spawnEmber(state, 'wave', events)).toBe(true)
    const ember = state.embers[0]
    expect(ember).toBeDefined()
    if (ember !== undefined) {
      const d = manhattan(ember.cell, state.player)
      expect(d).toBeGreaterThanOrEqual(3)
      expect(d).toBeLessThanOrEqual(5)
    }
    expect(events).toEqual([{ t: 'ember', id: 1, at: state.embers[0]?.cell, reason: 'wave' }])
  })

  it('consomme du hasard et fait avancer rngState', () => {
    const state = bare()
    const before = state.rngState
    spawnEmber(state, 'wave', [])
    expect(state.rngState).not.toBe(before)
  })

  it('est reproductible pour une même graine', () => {
    const a = bare(99)
    const b = bare(99)
    spawnEmber(a, 'wave', [])
    spawnEmber(b, 'wave', [])
    expect(a.embers).toEqual(b.embers)
    expect(a.rngState).toBe(b.rngState)
  })

  it('donne un bias de 0 ou 1, et un id unique croissant', () => {
    const state = bare()
    spawnEmber(state, 'wave', [])
    spawnEmber(state, 'wave', [])
    expect(state.embers.map((e) => e.id)).toEqual([1, 2])
    expect(state.nextId).toBe(3)
    for (const ember of state.embers) {
      expect([0, 1]).toContain(ember.bias)
    }
  })

  it('ne pose jamais deux braises sur la même case', () => {
    const state = bare()
    for (let i = 0; i < 12; i += 1) {
      spawnEmber(state, 'wave', [])
    }
    const cells = state.embers.map((e) => `${e.cell.x},${e.cell.y}`)
    expect(new Set(cells).size).toBe(cells.length)
  })

  it('élargit à « toute case libre à distance ≥ 3 » quand la couronne 3-5 est pleine', () => {
    const state = bare()
    // On bouche toute la couronne 3 à 5 avec des obstacles.
    state.obstacles = allCells().filter((c) => {
      const d = manhattan(c, state.player)
      return d >= 3 && d <= 5
    })
    const events: SimEvent[] = []
    expect(spawnEmber(state, 'wave', events)).toBe(true)
    const ember = state.embers[0]
    if (ember !== undefined) {
      expect(manhattan(ember.cell, state.player)).toBeGreaterThan(5)
    }
  })

  it('consigne no-spawn-room quand il ne reste aucune case, sans lancer', () => {
    const state = bare()
    state.obstacles = allCells().filter((c) => manhattan(c, state.player) >= 3)
    const events: SimEvent[] = []
    expect(spawnEmber(state, 'wave', events)).toBe(false)
    expect(events).toEqual([{ t: 'no-spawn-room', wanted: 1 }])
    expect(state.embers).toEqual([])
  })
})

describe('beginWave', () => {
  it('incrémente la vague, remet le compteur de tours et calcule le par', () => {
    const state = bare()
    beginWave(state, [])
    expect(state.wave).toBe(1)
    expect(state.turnInWave).toBe(0)
    expect(state.par).toBe(parForWave(enemiesInWave(1, 1)))
  })

  it('pose une braise par gobelin annoncé, et aucun gobelin', () => {
    const state = bare()
    beginWave(state, [])
    expect(state.embers).toHaveLength(enemiesInWave(1, 1))
    expect(state.enemies).toEqual([])
  })
})

describe('hatchEmbers', () => {
  it('transforme chaque braise en gobelin, au même endroit, avec le même id et le même bias', () => {
    const state = bare()
    state.embers.push({ id: 4, cell: { x: 1, y: 1 }, bias: 1 })
    const events: SimEvent[] = []
    hatchEmbers(state, events)
    expect(state.embers).toEqual([])
    expect(state.enemies).toEqual([{ id: 4, kind: DEFAULT_KIND, cell: { x: 1, y: 1 }, bias: 1 }])
    expect(events).toEqual([{ t: 'hatch', id: 4, at: { x: 1, y: 1 } }])
  })

  it('laisse la liste des gobelins triée par id', () => {
    const state = bare()
    state.enemies.push({ id: 5, kind: DEFAULT_KIND, cell: { x: 0, y: 0 }, bias: 0 })
    state.embers.push({ id: 2, cell: { x: 1, y: 1 }, bias: 0 })
    hatchEmbers(state, [])
    expect(state.enemies.map((e) => e.id)).toEqual([2, 5])
  })
})

describe('renforts', () => {
  it("ne renforce pas tant que le par n'est pas dépassé", () => {
    const state = bare()
    state.par = 10
    for (const turnInWave of [1, 9, 10]) {
      state.turnInWave = turnInWave
      const events: SimEvent[] = []
      maybeReinforce(state, events)
      expect(events).toEqual([])
    }
  })

  it('renforce tous les six tours passé le par', () => {
    const state = bare()
    state.par = 10
    const fired: number[] = []
    for (let turnInWave = 11; turnInWave <= 30; turnInWave += 1) {
      state.turnInWave = turnInWave
      const events: SimEvent[] = []
      maybeReinforce(state, events)
      if (events.some((e) => e.t === 'ember')) {
        fired.push(turnInWave)
      }
    }
    expect(fired).toEqual([16, 22, 28])
    expect(fired[1]! - fired[0]!).toBe(REINFORCEMENT_PERIOD)
  })

  it('compte les renforts déclenchés', () => {
    const state = bare()
    state.par = 10
    state.turnInWave = 16
    maybeReinforce(state, [])
    expect(state.stats.reinforcements).toBe(1)
  })
})

describe('advanceIfCleared', () => {
  it("ne fait rien tant qu'il reste un gobelin ou une braise", () => {
    const withEnemy = bare()
    withEnemy.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 0, y: 0 }, bias: 0 })
    const events: SimEvent[] = []
    advanceIfCleared(withEnemy, events)
    expect(events).toEqual([])

    const withEmber = bare()
    withEmber.embers.push({ id: 1, cell: { x: 0, y: 0 }, bias: 0 })
    advanceIfCleared(withEmber, events)
    expect(events).toEqual([])
  })

  it('paie la vague nettoyée et enchaîne sur la suivante', () => {
    const state = bare()
    state.wave = 1
    state.par = 14
    state.turnInWave = 10
    // Le §3.7 dit les cooldowns remis à zéro au changement de *niveau*, pas
    // entre deux vagues d'un même niveau. Sans cooldowns non nuls posés ici, ce
    // test ne distingue pas des cooldowns conservés de cooldowns remis à zéro.
    state.cooldowns = { leap: 2, vortex: 3 }
    const events: SimEvent[] = []
    advanceIfCleared(state, events)
    expect(events).toContainEqual({ t: 'wave-clear', wave: 1, turnsUsed: 10, par: 14 })
    expect(state.score).toBe(25 + 10 * 4)
    expect(state.wave).toBe(2)
    expect(state.embers.length).toBe(enemiesInWave(1, 2))
    expect(state.level).toBe(1)
    expect(state.cooldowns).toEqual({ leap: 2, vortex: 3 })
  })

  it('passe au niveau suivant après la dernière vague', () => {
    const state = bare()
    state.wave = wavesInLevel(1)
    state.par = 10
    state.turnInWave = 10
    state.player = { x: 0, y: 0 }
    state.cooldowns = { leap: 2, vortex: 3 }
    state.ardeur = 5
    const events: SimEvent[] = []
    advanceIfCleared(state, events)

    expect(events).toContainEqual({ t: 'level-clear', level: 1 })
    expect(state.level).toBe(2)
    expect(state.wave).toBe(1)
    expect(state.player).toEqual(START)
    expect(state.cooldowns).toEqual({ leap: 0, vortex: 0 })
    // L'Ardeur est le seul fil qui traverse un changement de niveau (§3.7).
    expect(state.ardeur).toBe(5)
  })

  it('replace le joueur au centre AVANT de poser les braises du niveau suivant', () => {
    // Deux transitions identiques depuis deux positions de départ opposées. Le
    // replacement ayant lieu en premier, les deux vagues sont tirées depuis le
    // centre et tombent donc exactement sur les mêmes cases. Si `beginWave`
    // était appelé avant le replacement, les braises dépendraient de la position
    // d'avant et les deux tirages différeraient — alors que l'assertion
    // `state.player === START` du test voisin passerait dans les deux ordres,
    // puisque le replacement est une simple affectation qui a lieu de toute
    // façon. C'est cette régression-là qu'aucune autre assertion n'attrape.
    const embersAfterTransition = (from: Cell): Cell[] => {
      const state = bare(1234)
      state.wave = wavesInLevel(1)
      state.player = from
      advanceIfCleared(state, [])
      return state.embers.map((e) => e.cell)
    }

    const fromCorner = embersAfterTransition({ x: 0, y: 0 })
    expect(fromCorner.length).toBeGreaterThan(0)
    expect(fromCorner).toEqual(embersAfterTransition({ x: 8, y: 8 }))
    for (const cell of fromCorner) {
      expect(manhattan(cell, START)).toBeGreaterThanOrEqual(SPAWN_MIN_DISTANCE)
      expect(manhattan(cell, START)).toBeLessThanOrEqual(SPAWN_MAX_DISTANCE)
    }
  })

  it("charge une nouvelle disposition d'obstacles au niveau suivant", () => {
    const state = bare()
    state.wave = wavesInLevel(1)
    const before = state.arena
    advanceIfCleared(state, [])
    expect(state.arena).not.toBe(before)
    expect(state.obstacles.length).toBeGreaterThan(0)
    // Le joueur ne doit jamais démarrer sur un obstacle.
    expect(state.obstacles.some((o) => sameCell(o, START))).toBe(false)
  })

  it('paie le niveau 100 × son numéro', () => {
    const state = bare()
    state.wave = wavesInLevel(1)
    state.par = 0
    state.turnInWave = 999
    advanceIfCleared(state, [])
    // La vague ne rapporte rien (bien au-delà du par), le niveau rapporte 100.
    expect(state.score).toBe(100)
  })
})
