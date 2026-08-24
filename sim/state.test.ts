import { describe, expect, it } from 'vitest'
import { arenaForLevel } from './data/arenas'
import { DEFAULT_KIND } from './data/enemies'
import { START } from './grid'
import { createGame, enemyAt, isFree, occupantAt } from './state'

describe('createGame', () => {
  it('démarre au niveau 1, avant la première vague, joueur au centre', () => {
    const state = createGame(42)
    expect(state.level).toBe(1)
    expect(state.wave).toBe(0)
    expect(state.turn).toBe(0)
    expect(state.turnInWave).toBe(0)
    expect(state.player).toEqual(START)
    expect(state.enemies).toEqual([])
    expect(state.embers).toEqual([])
    expect(state.over).toBe(false)
  })

  it('part sans score, sans Ardeur et sans cooldown', () => {
    const state = createGame(42)
    expect(state.score).toBe(0)
    expect(state.ardeur).toBe(0)
    expect(state.cooldowns).toEqual({ leap: 0, vortex: 0 })
    expect(state.stats).toEqual({ kills: 0, bestArdeur: 0, reinforcements: 0 })
  })

  it("charge l'arène du niveau 1 pour cette graine", () => {
    const state = createGame(42)
    expect(state.obstacles).toEqual(arenaForLevel(42, 1).obstacles)
  })

  it('sème le rngState avec la graine', () => {
    expect(createGame(42).rngState).toBe(42)
    // Une graine négative doit rester un entier non signé exploitable.
    expect(createGame(-1).rngState).toBe(0xffffffff)
  })

  it('est reproductible : même graine, même état', () => {
    expect(createGame(7)).toEqual(createGame(7))
  })
})

describe('occupantAt', () => {
  it('reconnaît le hors-plateau', () => {
    const state = createGame(42)
    expect(occupantAt(state, { x: -1, y: 4 })).toBe('outside')
    expect(occupantAt(state, { x: 9, y: 4 })).toBe('outside')
  })

  it('reconnaît un obstacle', () => {
    const state = createGame(42)
    const obstacle = state.obstacles[0]
    expect(obstacle).toBeDefined()
    if (obstacle !== undefined) {
      expect(occupantAt(state, obstacle)).toBe('obstacle')
    }
  })

  it('reconnaît le joueur, un gobelin et une braise', () => {
    const state = createGame(42)
    // On vide les obstacles : ce test porte sur l'aiguillage d'`occupantAt`, pas
    // sur la disposition que la graine 42 tire. Les laisser en place ferait
    // dépendre le test de l'arène — et (0,0) comme (8,8) sont justement des
    // obstacles dans « la diagonale », celle que cette graine charge.
    state.obstacles = []
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 0, y: 0 }, bias: 0 })
    state.embers.push({ id: 2, cell: { x: 8, y: 8 }, bias: 1 })
    expect(occupantAt(state, START)).toBe('player')
    expect(occupantAt(state, { x: 0, y: 0 })).toBe('enemy')
    expect(occupantAt(state, { x: 8, y: 8 })).toBe('ember')
  })

  it('répond `enemy` avant `player` quand les deux occupent la case', () => {
    // C'est la configuration de défaite : un gobelin vient d'entrer sur la case
    // du joueur. La case doit être vue comme prise, sans quoi un second gobelin
    // y entrerait dans la même boucle de l'étape 5.
    const state = createGame(42)
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: START, bias: 0 })
    expect(occupantAt(state, START)).toBe('enemy')
  })

  it("ne dit `free` que d'une case réellement vide", () => {
    const state = createGame(42)
    expect(isFree(state, START)).toBe(false)
    expect(isFree(state, { x: -1, y: 0 })).toBe(false)
    const empty = { x: 4, y: 3 }
    expect(occupantAt(state, empty)).toBe('free')
    expect(isFree(state, empty)).toBe(true)
  })
})

describe('enemyAt', () => {
  it('retrouve un gobelin par sa case, et rien sinon', () => {
    const state = createGame(42)
    state.enemies.push({ id: 5, kind: DEFAULT_KIND, cell: { x: 1, y: 1 }, bias: 0 })
    expect(enemyAt(state, { x: 1, y: 1 })?.id).toBe(5)
    expect(enemyAt(state, { x: 2, y: 1 })).toBeUndefined()
  })
})
