import { describe, expect, it } from 'vitest'
import { rngInt, rngNext, rngPick } from './rng'

describe('rng', () => {
  it('produit des valeurs dans [0, 1)', () => {
    let state = 12345
    for (let i = 0; i < 1000; i += 1) {
      const roll = rngNext(state)
      expect(roll.value).toBeGreaterThanOrEqual(0)
      expect(roll.value).toBeLessThan(1)
      state = roll.state
    }
  })

  it('est déterministe : même état, même tirage', () => {
    expect(rngNext(42)).toEqual(rngNext(42))
    expect(rngInt(42, 100)).toEqual(rngInt(42, 100))
  })

  it("avance l'état à chaque tirage", () => {
    const first = rngNext(42)
    expect(first.state).not.toBe(42)
    expect(rngNext(first.state).value).not.toBe(first.value)
  })

  it("ne mémorise rien entre deux appels : l'état est la seule mémoire", () => {
    const a = rngNext(7)
    rngNext(999) // ne doit avoir aucun effet sur ce qui suit
    const b = rngNext(7)
    expect(b).toEqual(a)
  })

  it('tire des entiers dans [0, max)', () => {
    let state = 1
    const counts = new Array<number>(6).fill(0)
    for (let i = 0; i < 6000; i += 1) {
      const roll = rngInt(state, 6)
      expect(Number.isInteger(roll.value)).toBe(true)
      expect(roll.value).toBeGreaterThanOrEqual(0)
      expect(roll.value).toBeLessThan(6)
      counts[roll.value] = (counts[roll.value] ?? 0) + 1
      state = roll.state
    }
    // Pas un test de qualité statistique : juste la preuve qu'aucune face n'est
    // structurellement inatteignable.
    for (const c of counts) {
      expect(c).toBeGreaterThan(0)
    }
  })

  it('choisit dans une liste et refuse une liste vide', () => {
    const items = ['a', 'b', 'c'] as const
    const roll = rngPick(1234, items)
    expect(items).toContain(roll.value)
    expect(() => rngPick(1, [])).toThrow(/vide/)
  })
})
