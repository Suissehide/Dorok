import { describe, expect, it } from 'vitest'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { createGame, type GameState } from '../state'
import { resolveStep } from './step'

function bare(seed = 1): GameState {
  const state = createGame(seed)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  return state
}

function put(state: GameState, id: number, cell: Cell): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias: 0 })
}

describe('Pas', () => {
  it('déplace le joueur sur une case libre adjacente', () => {
    const state = bare()
    const events: SimEvent[] = []
    const out = resolveStep(state, { x: 5, y: 4 }, events)
    expect(out).toEqual({ ok: true, killedAt: null })
    expect(state.player).toEqual({ x: 5, y: 4 })
    expect(events).toEqual([
      { t: 'player-move', from: { x: 4, y: 4 }, to: { x: 5, y: 4 }, kind: 'step' },
    ])
  })

  it("refuse une case à plus d'une case, ou en diagonale", () => {
    for (const to of [
      { x: 6, y: 4 },
      { x: 5, y: 5 },
      { x: 4, y: 1 },
    ]) {
      const state = bare()
      const out = resolveStep(state, to, [])
      expect(out.ok).toBe(false)
      expect(state.player).toEqual({ x: 4, y: 4 })
    }
  })

  it('refuse un obstacle, une braise et le hors-plateau', () => {
    const withObstacle = bare()
    withObstacle.obstacles = [{ x: 5, y: 4 }]
    expect(resolveStep(withObstacle, { x: 5, y: 4 }, []).ok).toBe(false)

    const withEmber = bare()
    withEmber.embers.push({ id: 1, cell: { x: 5, y: 4 }, bias: 0 })
    expect(resolveStep(withEmber, { x: 5, y: 4 }, []).ok).toBe(false)

    const atEdge = bare()
    atEdge.player = { x: 0, y: 4 }
    expect(resolveStep(atEdge, { x: -1, y: 4 }, []).ok).toBe(false)
  })

  it("n'émet aucun événement quand l'action est refusée", () => {
    const state = bare()
    state.obstacles = [{ x: 5, y: 4 }]
    const events: SimEvent[] = []
    resolveStep(state, { x: 5, y: 4 }, events)
    expect(events).toEqual([])
  })
})

describe('Attendre', () => {
  it('est un Pas de zéro case : légal, sans effet, sans coût', () => {
    const state = bare()
    const events: SimEvent[] = []
    const out = resolveStep(state, { x: 4, y: 4 }, events)
    expect(out).toEqual({ ok: true, killedAt: null })
    expect(state.player).toEqual({ x: 4, y: 4 })
    expect(events).toEqual([
      { t: 'player-move', from: { x: 4, y: 4 }, to: { x: 4, y: 4 }, kind: 'wait' },
    ])
  })
})

describe('Frapper', () => {
  it('tue un gobelin adjacent sans que le joueur bouge', () => {
    const state = bare()
    put(state, 7, { x: 5, y: 4 })
    const events: SimEvent[] = []
    const out = resolveStep(state, { x: 5, y: 4 }, events)
    expect(out).toEqual({ ok: true, killedAt: { x: 5, y: 4 } })
    expect(state.player).toEqual({ x: 4, y: 4 })
    expect(state.enemies).toEqual([])
  })

  it('raconte la frappe puis la mort, dans cet ordre', () => {
    const state = bare()
    put(state, 7, { x: 5, y: 4 })
    const events: SimEvent[] = []
    resolveStep(state, { x: 5, y: 4 }, events)
    expect(events.slice(0, 2)).toEqual([
      { t: 'strike', target: { x: 5, y: 4 } },
      { t: 'enemy-die', id: 7, at: { x: 5, y: 4 } },
    ])
  })

  it("monte l'Ardeur puis paie 10 × Ardeur, calculée après l'incrément", () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    resolveStep(state, { x: 5, y: 4 }, [])
    expect(state.ardeur).toBe(1)
    expect(state.score).toBe(10)

    put(state, 2, { x: 3, y: 4 })
    resolveStep(state, { x: 3, y: 4 }, [])
    expect(state.ardeur).toBe(2)
    expect(state.score).toBe(30)
  })

  it('compte les meurtres', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    resolveStep(state, { x: 5, y: 4 }, [])
    expect(state.stats.kills).toBe(1)
  })

  it('laisse la liste des gobelins triée par id', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 3, y: 4 })
    put(state, 3, { x: 4, y: 5 })
    resolveStep(state, { x: 3, y: 4 }, [])
    expect(state.enemies.map((e) => e.id)).toEqual([1, 3])
  })
})
