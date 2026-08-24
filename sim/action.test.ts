import { describe, expect, it } from 'vitest'
import { type Action, actionCell, decodeAction, encodeAction } from './action'
import { allCells } from './grid'

describe('encodage des actions', () => {
  const ACTIONS: Action[] = allCells().flatMap((cell) => [
    { t: 'step', to: cell },
    { t: 'leap', to: cell },
    { t: 'vortex', target: cell },
  ])

  it("fait l'aller-retour sur les 243 actions possibles", () => {
    for (const action of ACTIONS) {
      expect(decodeAction(encodeAction(action))).toEqual(action)
    }
  })

  it("n'attribue jamais le même entier à deux actions", () => {
    expect(new Set(ACTIONS.map(encodeAction)).size).toBe(ACTIONS.length)
  })

  it('tient dans un petit entier positif', () => {
    for (const action of ACTIONS) {
      const n = encodeAction(action)
      expect(Number.isInteger(n)).toBe(true)
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(3 * 81)
    }
  })

  it('refuse un entier hors domaine', () => {
    expect(() => decodeAction(-1)).toThrow(/invalide/)
    expect(() => decodeAction(3 * 81)).toThrow(/invalide/)
    expect(() => decodeAction(1.5)).toThrow(/invalide/)
  })

  it("donne la case visée quelle que soit la forme de l'action", () => {
    expect(actionCell({ t: 'step', to: { x: 1, y: 2 } })).toEqual({ x: 1, y: 2 })
    expect(actionCell({ t: 'leap', to: { x: 3, y: 4 } })).toEqual({ x: 3, y: 4 })
    expect(actionCell({ t: 'vortex', target: { x: 5, y: 6 } })).toEqual({ x: 5, y: 6 })
  })
})
