import { describe, expect, it } from 'vitest'
import {
  allCells,
  cellKey,
  DIRECTIONS,
  inBounds,
  manhattan,
  neighbors,
  SIZE,
  START,
  sameCell,
  translate,
} from './grid'

describe('grid', () => {
  it('est un plateau 9 × 9 dont le départ est au centre', () => {
    expect(SIZE).toBe(9)
    expect(START).toEqual({ x: 4, y: 4 })
  })

  it('borne le plateau', () => {
    expect(inBounds({ x: 0, y: 0 })).toBe(true)
    expect(inBounds({ x: 8, y: 8 })).toBe(true)
    expect(inBounds({ x: -1, y: 4 })).toBe(false)
    expect(inBounds({ x: 9, y: 4 })).toBe(false)
    expect(inBounds({ x: 4, y: -1 })).toBe(false)
    expect(inBounds({ x: 4, y: 9 })).toBe(false)
  })

  it('mesure en distance de Manhattan, sans diagonale', () => {
    expect(manhattan({ x: 0, y: 0 }, { x: 0, y: 0 })).toBe(0)
    expect(manhattan({ x: 0, y: 0 }, { x: 3, y: 0 })).toBe(3)
    // Une diagonale « d'une case » coûte 2 : c'est tout le jeu.
    expect(manhattan({ x: 0, y: 0 }, { x: 1, y: 1 })).toBe(2)
    expect(manhattan({ x: 8, y: 8 }, { x: 0, y: 0 })).toBe(16)
  })

  it('compare des cases par valeur', () => {
    expect(sameCell({ x: 2, y: 3 }, { x: 2, y: 3 })).toBe(true)
    expect(sameCell({ x: 2, y: 3 }, { x: 3, y: 2 })).toBe(false)
  })

  it("translate le long d'un vecteur, une ou plusieurs fois", () => {
    expect(translate({ x: 4, y: 4 }, { dx: 1, dy: 0 })).toEqual({ x: 5, y: 4 })
    expect(translate({ x: 4, y: 4 }, { dx: 0, dy: -1 }, 2)).toEqual({ x: 4, y: 2 })
  })

  it("n'expose que les quatre directions orthogonales", () => {
    expect(DIRECTIONS).toHaveLength(4)
    for (const v of DIRECTIONS) {
      expect(Math.abs(v.dx) + Math.abs(v.dy)).toBe(1)
    }
    // L'ordre est normatif : l'événement shockwave émet ses ennemis poussés
    // dans cet ordre, et le rendu l'utilise pour animer. Permuter l'ordre
    // casse l'animation sans que les tests le détectent.
    expect(DIRECTIONS).toEqual([
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ])
  })

  it('donne une clé unique par case', () => {
    const keys = allCells().map(cellKey)
    expect(new Set(keys).size).toBe(81)
  })

  it('ne rend que les voisins qui sont sur le plateau', () => {
    expect(neighbors({ x: 4, y: 4 })).toHaveLength(4)
    expect(neighbors({ x: 0, y: 0 })).toHaveLength(2)
    expect(neighbors({ x: 8, y: 8 })).toHaveLength(2)
    expect(neighbors({ x: 0, y: 4 })).toHaveLength(3)
  })

  it("énumère les 81 cases dans l'ordre de lecture", () => {
    const cells = allCells()
    expect(cells).toHaveLength(81)
    expect(cells[0]).toEqual({ x: 0, y: 0 })
    expect(cells[80]).toEqual({ x: 8, y: 8 })
  })
})
