import { describe, expect, it } from 'vitest'
import { LEAP_COOLDOWN } from '../data/difficulty'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import { createGame, type GameState } from '../state'
import { resolveLeap } from './leap'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  return state
}

describe('Bond', () => {
  it('déplace le joueur de deux cases en ligne droite', () => {
    for (const to of [
      { x: 6, y: 4 },
      { x: 2, y: 4 },
      { x: 4, y: 6 },
      { x: 4, y: 2 },
    ]) {
      const state = bare()
      expect(resolveLeap(state, to, [])).toBe(true)
      expect(state.player).toEqual(to)
    }
  })

  it('émet un player-move de genre leap', () => {
    const state = bare()
    const events: SimEvent[] = []
    resolveLeap(state, { x: 6, y: 4 }, events)
    expect(events).toEqual([
      { t: 'player-move', from: { x: 4, y: 4 }, to: { x: 6, y: 4 }, kind: 'leap' },
    ])
  })

  it('saute par-dessus un gobelin, un obstacle ou une braise', () => {
    const overEnemy = bare()
    overEnemy.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    expect(resolveLeap(overEnemy, { x: 6, y: 4 }, [])).toBe(true)
    expect(overEnemy.enemies).toHaveLength(1)

    const overObstacle = bare()
    overObstacle.obstacles = [{ x: 5, y: 4 }]
    expect(resolveLeap(overObstacle, { x: 6, y: 4 }, [])).toBe(true)

    const overEmber = bare()
    overEmber.embers.push({ id: 1, cell: { x: 5, y: 4 }, bias: 0 })
    expect(resolveLeap(overEmber, { x: 6, y: 4 }, [])).toBe(true)
  })

  it('ne frappe pas et ne provoque rien : il déplace, point', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    const events: SimEvent[] = []
    resolveLeap(state, { x: 6, y: 4 }, events)
    expect(state.enemies).toHaveLength(1)
    expect(state.ardeur).toBe(0)
    expect(state.score).toBe(0)
    expect(events.some((e) => e.t === 'strike' || e.t === 'enemy-die')).toBe(false)
  })

  it('refuse une arrivée occupée par un gobelin, un obstacle, une braise ou le bord', () => {
    const ontoEnemy = bare()
    ontoEnemy.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 6, y: 4 }, bias: 0 })
    expect(resolveLeap(ontoEnemy, { x: 6, y: 4 }, [])).toBe(false)

    const ontoObstacle = bare()
    ontoObstacle.obstacles = [{ x: 6, y: 4 }]
    expect(resolveLeap(ontoObstacle, { x: 6, y: 4 }, [])).toBe(false)

    const ontoEmber = bare()
    ontoEmber.embers.push({ id: 1, cell: { x: 6, y: 4 }, bias: 0 })
    expect(resolveLeap(ontoEmber, { x: 6, y: 4 }, [])).toBe(false)

    const offBoard = bare()
    offBoard.player = { x: 1, y: 4 }
    expect(resolveLeap(offBoard, { x: -1, y: 4 }, [])).toBe(false)
  })

  it("refuse une distance qui n'est pas deux en ligne droite", () => {
    for (const to of [
      { x: 5, y: 4 },
      { x: 7, y: 4 },
      { x: 5, y: 5 },
      { x: 6, y: 6 },
      { x: 4, y: 4 },
    ]) {
      expect(resolveLeap(bare(), to, [])).toBe(false)
    }
  })

  it('pose le cooldown à COOLDOWN + 1 pour survivre au décrément du même tour', () => {
    const state = bare()
    resolveLeap(state, { x: 6, y: 4 }, [])
    expect(state.cooldowns.leap).toBe(LEAP_COOLDOWN + 1)
  })

  it('est refusé tant que le cooldown court, sans rien émettre', () => {
    const state = bare()
    state.cooldowns.leap = 1
    const events: SimEvent[] = []
    expect(resolveLeap(state, { x: 6, y: 4 }, events)).toBe(false)
    expect(state.player).toEqual({ x: 4, y: 4 })
    expect(events).toEqual([])
  })
})
