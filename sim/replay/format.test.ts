import { describe, expect, it } from 'vitest'
import { SIM_VERSION } from '../version.generated'
import { assertCompatible, makeReplay, REPLAY_FORMAT_VERSION, withAction } from './format'

describe('format', () => {
  it('grave la version du format, l’empreinte des règles et la graine', () => {
    const replay = makeReplay(42)
    expect(replay).toEqual({
      v: REPLAY_FORMAT_VERSION,
      rules: SIM_VERSION,
      seed: 42,
      actions: [],
    })
  })

  it('ajoute une action sans muter l’enregistrement précédent', () => {
    const empty = makeReplay(42)
    const one = withAction(empty, { t: 'step', to: { x: 4, y: 4 } })
    expect(empty.actions).toEqual([])
    expect(one.actions).toHaveLength(1)
  })

  it('survit à un aller-retour JSON', () => {
    const replay = withAction(makeReplay(42), { t: 'vortex', target: { x: 6, y: 4 } })
    expect(JSON.parse(JSON.stringify(replay))).toEqual(replay)
  })

  it('accepte un enregistrement de la version et des règles courantes', () => {
    expect(() => assertCompatible(makeReplay(42))).not.toThrow()
  })

  it('refuse un enregistrement d’une autre version de format', () => {
    expect(() => assertCompatible({ ...makeReplay(42), v: 99 })).toThrow(/format/)
  })

  it('refuse un enregistrement produit sous d’autres règles', () => {
    // C'est le cas que le lot 10 va provoquer en changeant difficulty.ts.
    expect(() => assertCompatible({ ...makeReplay(42), rules: 'deadbeefdeadbeef' })).toThrow(
      /règles/,
    )
  })
})
