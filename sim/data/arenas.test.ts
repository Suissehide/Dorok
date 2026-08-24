import { describe, expect, it } from 'vitest'
import {
  allCells,
  type Cell,
  cellKey,
  DIRECTIONS,
  inBounds,
  manhattan,
  START,
  translate,
} from '../grid'
import { ARENAS, arenaForLevel, arenaIndexForLevel } from './arenas'

function blockedSet(obstacles: readonly Cell[]): Set<number> {
  return new Set(obstacles.map(cellKey))
}

function freeCells(obstacles: readonly Cell[]): Cell[] {
  const blocked = blockedSet(obstacles)
  return allCells().filter((c) => !blocked.has(cellKey(c)))
}

function isFree(obstacles: readonly Cell[], c: Cell): boolean {
  return inBounds(c) && !blockedSet(obstacles).has(cellKey(c))
}

describe('arenas', () => {
  it('en fournit au moins huit', () => {
    expect(ARENAS.length).toBeGreaterThanOrEqual(8)
  })

  it('leur donne des noms distincts', () => {
    expect(new Set(ARENAS.map((a) => a.name)).size).toBe(ARENAS.length)
  })

  it.each(ARENAS)('$name — 4 à 8 obstacles, tous sur le plateau et distincts', (arena) => {
    expect(arena.obstacles.length).toBeGreaterThanOrEqual(4)
    expect(arena.obstacles.length).toBeLessThanOrEqual(8)
    for (const o of arena.obstacles) {
      expect(inBounds(o)).toBe(true)
    }
    expect(new Set(arena.obstacles.map(cellKey)).size).toBe(arena.obstacles.length)
  })

  it.each(ARENAS)('$name — aucun obstacle à distance ≤ 2 du départ', (arena) => {
    const tooClose = arena.obstacles.filter((o) => manhattan(o, START) <= 2)
    expect(tooClose).toEqual([])
  })

  it.each(ARENAS)('$name — les cases libres forment une seule région en 4-connexité', (arena) => {
    const free = freeCells(arena.obstacles)
    const seen = new Set([cellKey(START)])
    const stack: Cell[] = [START]
    while (stack.length > 0) {
      const c = stack.pop()
      if (c === undefined) break
      for (const v of DIRECTIONS) {
        const n = translate(c, v)
        if (isFree(arena.obstacles, n) && !seen.has(cellKey(n))) {
          seen.add(cellKey(n))
          stack.push(n)
        }
      }
    }
    expect(seen.size).toBe(free.length)
  })

  it.each(ARENAS)("$name — aucune case libre n'a ses 4 voisins bloqués", (arena) => {
    const trapped = freeCells(arena.obstacles).filter((c) =>
      DIRECTIONS.every((v) => !isFree(arena.obstacles, translate(c, v))),
    )
    expect(trapped).toEqual([])
  })

  it.each(ARENAS)('$name — au moins 12 cases libres à distance 3 à 5 du centre', (arena) => {
    const spawnable = freeCells(arena.obstacles).filter((c) => {
      const d = manhattan(c, START)
      return d >= 3 && d <= 5
    })
    expect(spawnable.length).toBeGreaterThanOrEqual(12)
  })

  it("parcourt les dispositions dans l'ordre, puis recycle", () => {
    const seed = 0
    const indices = Array.from({ length: ARENAS.length + 2 }, (_, i) =>
      arenaIndexForLevel(seed, i + 1),
    )
    expect(indices.slice(0, ARENAS.length)).toEqual(ARENAS.map((_, i) => i))
    expect(indices[ARENAS.length]).toBe(0)
  })

  it('décale le point de départ du parcours selon la graine', () => {
    expect(arenaIndexForLevel(3, 1)).toBe(3 % ARENAS.length)
    expect(arenaIndexForLevel(3, 2)).toBe(4 % ARENAS.length)
  })

  it('rend toujours une arène, quel que soit le niveau', () => {
    for (const level of [1, 2, 8, 9, 40]) {
      expect(arenaForLevel(7, level).obstacles.length).toBeGreaterThan(0)
    }
  })
})
