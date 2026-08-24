import { describe, expect, it } from 'vitest'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import { allCells, type Cell, DIRECTIONS, inBounds, manhattan, translate } from '../grid'
import { createGame, type GameState } from '../state'
import { resolveShockwave } from './shockwave'

function bare(seed = 1): GameState {
  const state = createGame(seed)
  state.obstacles = []
  return state
}

function put(state: GameState, id: number, cell: Cell): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias: 0 })
}

function shockwaveOf(events: SimEvent[]) {
  const found = events.find((e) => e.t === 'shockwave')
  if (found === undefined || found.t !== 'shockwave') {
    throw new Error('aucun événement shockwave')
  }
  return found
}

describe('onde de choc', () => {
  it("repousse les quatre voisins d'une case, en s'éloignant du mort", () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    const dead = { x: 4, y: 4 }
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 3, y: 4 })
    put(state, 3, { x: 4, y: 5 })
    put(state, 4, { x: 4, y: 3 })
    const events: SimEvent[] = []
    resolveShockwave(state, dead, events)

    expect(state.enemies.map((e) => e.cell)).toEqual([
      { x: 6, y: 4 },
      { x: 2, y: 4 },
      { x: 4, y: 6 },
      { x: 4, y: 2 },
    ])
    for (const e of state.enemies) {
      expect(manhattan(e.cell, dead)).toBe(2)
    }
  })

  it("ne touche pas un gobelin qui n'est pas voisin du mort", () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    put(state, 1, { x: 6, y: 4 })
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 4, y: 4 }, events)
    expect(state.enemies[0]?.cell).toEqual({ x: 6, y: 4 })
    expect(shockwaveOf(events).pushed).toEqual([])
  })

  it('laisse sur place, vivant, un voisin bloqué par un obstacle', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    state.obstacles = [{ x: 6, y: 4 }]
    put(state, 1, { x: 5, y: 4 })
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 4, y: 4 }, events)
    expect(state.enemies).toHaveLength(1)
    expect(state.enemies[0]?.cell).toEqual({ x: 5, y: 4 })
    expect(shockwaveOf(events).blocked).toEqual([1])
    expect(shockwaveOf(events).pushed).toEqual([])
  })

  it('laisse sur place un voisin bloqué par le bord du plateau', () => {
    const state = bare()
    state.player = { x: 4, y: 4 }
    put(state, 1, { x: 0, y: 4 })
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 1, y: 4 }, events)
    expect(state.enemies[0]?.cell).toEqual({ x: 0, y: 4 })
    expect(shockwaveOf(events).blocked).toEqual([1])
  })

  it('laisse sur place un voisin bloqué par un autre gobelin ou une braise', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 6, y: 4 })
    state.embers.push({ id: 3, cell: { x: 4, y: 2 }, bias: 0 })
    put(state, 4, { x: 4, y: 3 })
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 4, y: 4 }, events)
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 5, y: 4 })
    expect(state.enemies.find((e) => e.id === 4)?.cell).toEqual({ x: 4, y: 3 })
    expect(shockwaveOf(events).blocked).toEqual([1, 4])
  })

  it('ne se propage pas en chaîne : une seule passe sur les voisins immédiats', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 7, y: 4 }) // à distance 3 du mort : hors de portée
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 4, y: 4 }, events)
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 6, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 7, y: 4 })
  })

  it('ne tue jamais personne', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    state.obstacles = [{ x: 6, y: 4 }]
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 3, y: 4 })
    const before = state.enemies.length
    resolveShockwave(state, { x: 4, y: 4 }, [])
    expect(state.enemies).toHaveLength(before)
  })

  it('émet toujours un shockwave, même quand il ne pousse rien', () => {
    const events: SimEvent[] = []
    resolveShockwave(bare(), { x: 4, y: 4 }, events)
    expect(shockwaveOf(events)).toEqual({
      t: 'shockwave',
      at: { x: 4, y: 4 },
      pushed: [],
      blocked: [],
    })
  })

  // La preuve du §3.5, pas une illustration : 81 cases × 4 directions.
  it("aucune poussée n'atteint jamais le joueur, sur les 324 configurations", () => {
    for (const dead of allCells()) {
      for (const v of DIRECTIONS) {
        const player = translate(dead, v)
        if (!inBounds(player)) {
          continue
        }
        const state = bare()
        state.player = player
        // Un gobelin sur chacun des quatre voisins du mort.
        DIRECTIONS.forEach((w, i) => {
          const cell = translate(dead, w)
          if (inBounds(cell) && manhattan(cell, player) > 0) {
            put(state, i + 1, cell)
          }
        })
        state.enemies.sort((a, b) => a.id - b.id)
        const events: SimEvent[] = []
        resolveShockwave(state, dead, events)
        for (const e of state.enemies) {
          expect(e.cell).not.toEqual(player)
        }
        for (const p of shockwaveOf(events).pushed) {
          expect(p.to).not.toEqual(player)
        }
      }
    }
  })
})
