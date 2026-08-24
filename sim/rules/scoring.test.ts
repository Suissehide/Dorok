import { describe, expect, it } from 'vitest'
import { ARDEUR_MAX } from '../data/difficulty'
import type { SimEvent } from '../events'
import { createGame } from '../state'
import {
  award,
  decayArdeur,
  killScore,
  levelClearScore,
  raiseArdeur,
  waveClearScore,
} from './scoring'

describe('barème', () => {
  it("paie un meurtre 10 × Ardeur, calculée après l'incrément", () => {
    expect(killScore(1)).toBe(10)
    expect(killScore(2)).toBe(20)
    expect(killScore(9)).toBe(90)
  })

  it("fait valoir une série bien plus qu'une somme de meurtres isolés", () => {
    const serie = [1, 2, 3, 4, 5].reduce((sum, a) => sum + killScore(a), 0)
    const isoles = 5 * killScore(1)
    expect(serie).toBe(150)
    expect(isoles).toBe(50)
  })

  it('paie la rapidité sur une vague, sans jamais retirer de points', () => {
    expect(waveClearScore(14, 14)).toBe(25)
    expect(waveClearScore(14, 10)).toBe(65)
    expect(waveClearScore(14, 40)).toBe(0)
  })

  it('paie un niveau 100 × son numéro', () => {
    expect(levelClearScore(1)).toBe(100)
    expect(levelClearScore(7)).toBe(700)
  })
})

describe('Ardeur', () => {
  it('monte de 1 par meurtre et plafonne à 9', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    for (let i = 0; i < ARDEUR_MAX; i += 1) {
      raiseArdeur(state, events)
    }
    expect(state.ardeur).toBe(ARDEUR_MAX)
    expect(events).toHaveLength(ARDEUR_MAX)

    // Au plafond, monter ne change rien — donc ça ne doit rien raconter. Sans
    // cette assertion, retirer la garde de `raiseArdeur` passerait la suite
    // entière, et le HUD ferait clignoter un compteur immobile à chaque meurtre
    // au-delà de 9.
    const atCeiling: SimEvent[] = []
    for (let i = 0; i < 3; i += 1) {
      raiseArdeur(state, atCeiling)
    }
    expect(state.ardeur).toBe(ARDEUR_MAX)
    expect(atCeiling).toEqual([])
  })

  it('retient la meilleure Ardeur atteinte', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    raiseArdeur(state, events)
    raiseArdeur(state, events)
    decayArdeur(state, events)
    expect(state.ardeur).toBe(1)
    expect(state.stats.bestArdeur).toBe(2)
  })

  it('redescend de 1 par tour sans meurtre, avec plancher à 0', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    raiseArdeur(state, events)
    decayArdeur(state, events)
    decayArdeur(state, events)
    expect(state.ardeur).toBe(0)
  })

  it('laisse un tour de manœuvre gratuit entre deux meurtres', () => {
    // Un meurtre, un tour de repositionnement, un meurtre : la série tient.
    const state = createGame(1)
    const events: SimEvent[] = []
    raiseArdeur(state, events) // Ardeur 1
    raiseArdeur(state, events) // Ardeur 2
    decayArdeur(state, events) // le tour d'aspiration : Ardeur 1
    raiseArdeur(state, events) // Ardeur 2 — la série n'est pas repartie de zéro
    expect(state.ardeur).toBe(2)
  })

  it('émet un événement seulement quand la valeur change', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    decayArdeur(state, events) // déjà à 0 : rien à raconter
    expect(events).toEqual([])
    raiseArdeur(state, events)
    expect(events).toEqual([{ t: 'ardeur', from: 0, to: 1 }])
  })
})

describe('award', () => {
  it('ajoute au score et raconte pourquoi', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    award(state, 40, { x: 1, y: 2 }, 'kill', events)
    award(state, 100, null, 'level-clear', events)
    expect(state.score).toBe(140)
    expect(events).toEqual([
      { t: 'score', amount: 40, at: { x: 1, y: 2 }, reason: 'kill' },
      { t: 'score', amount: 100, at: null, reason: 'level-clear' },
    ])
  })
})
