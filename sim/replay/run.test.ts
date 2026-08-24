import { describe, expect, it } from 'vitest'
import { applyAction, newGame } from '../apply'
import { makeReplay, withAction } from './format'
import { runReplay } from './run'

describe('runReplay', () => {
  it('reproduit exactement l’état d’une partie jouée directement', () => {
    const attendre = { t: 'step', to: { x: 4, y: 4 } } as const

    const direct = newGame(7).state
    let replay = makeReplay(7)
    for (let i = 0; i < 20 && !direct.over; i += 1) {
      applyAction(direct, attendre)
      replay = withAction(replay, attendre)
    }

    expect(runReplay(replay).state).toEqual(direct)
  })

  it('donne toujours le même résultat pour le même enregistrement', () => {
    const replay = withAction(makeReplay(3), { t: 'step', to: { x: 4, y: 4 } })
    expect(runReplay(replay).state).toEqual(runReplay(replay).state)
  })

  it('rend les événements tour par tour', () => {
    const replay = withAction(makeReplay(3), { t: 'step', to: { x: 4, y: 4 } })
    const result = runReplay(replay)
    expect(result.turns).toHaveLength(1)
    expect(result.turns[0]?.some((e) => e.t === 'player-move')).toBe(true)
  })

  it('compte les actions refusées au lieu de les cacher', () => {
    // Un Bond au tour 1 est légal ; deux d'affilée, non (cooldown).
    let replay = makeReplay(3)
    replay = withAction(replay, { t: 'leap', to: { x: 6, y: 4 } })
    replay = withAction(replay, { t: 'leap', to: { x: 8, y: 4 } })
    expect(runReplay(replay).refused).toBe(1)
  })

  it('s’arrête à la défaite sans consommer le reste des actions', () => {
    // On rejoue une partie assez longue pour mourir en attendant.
    const attendre = { t: 'step', to: { x: 4, y: 4 } } as const
    let replay = makeReplay(11)
    for (let i = 0; i < 200; i += 1) {
      replay = withAction(replay, attendre)
    }
    const result = runReplay(replay)
    expect(result.state.over).toBe(true)
    expect(result.turns.length).toBeLessThan(200)
  })

  it('refuse un enregistrement produit sous d’autres règles', () => {
    expect(() => runReplay({ ...makeReplay(3), rules: 'deadbeefdeadbeef' })).toThrow(/règles/)
  })
})
