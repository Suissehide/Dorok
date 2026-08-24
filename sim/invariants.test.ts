import { describe, expect, it } from 'vitest'
import { type Action, decodeAction } from './action'
import { applyAction, newGame } from './apply'
import { ARDEUR_MAX } from './data/difficulty'
import { allCells, sameCell } from './grid'
import { rngInt } from './rng'
import type { GameState } from './state'

/** Joue au hasard parmi les 243 actions encodables, en ignorant les refus. */
function playRandomly(seed: number, turns: number): GameState[] {
  const { state } = newGame(seed)
  const seen: GameState[] = [structuredClone(state)]
  let rng = seed ^ 0x9e3779b9
  for (let i = 0; i < turns && !state.over; i += 1) {
    const roll = rngInt(rng, 3 * 81)
    rng = roll.state
    let action: Action
    try {
      action = decodeAction(roll.value)
    } catch {
      continue
    }
    applyAction(state, action)
    seen.push(structuredClone(state))
  }
  return seen
}

const RUNS = [1, 2, 3, 7, 42, 1337].flatMap((seed) => playRandomly(seed, 300))

describe('invariants', () => {
  it('a bien traversé des états variés', () => {
    expect(RUNS.length).toBeGreaterThan(500)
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
