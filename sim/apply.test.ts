import { describe, expect, it } from 'vitest'
import type { Action } from './action'
import { applyAction, newGame } from './apply'
import { LEAP_COOLDOWN, VORTEX_COOLDOWN } from './data/difficulty'
import { DEFAULT_KIND } from './data/enemies'
import type { GameState } from './state'
import { createGame } from './state'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  state.wave = 1
  state.par = 99
  return state
}

describe('newGame', () => {
  it('démarre le niveau 1, vague 1, avec les braises posées et aucun gobelin', () => {
    const { state, events } = newGame(42)
    expect(state.level).toBe(1)
    expect(state.wave).toBe(1)
    expect(state.enemies).toEqual([])
    expect(state.embers.length).toBeGreaterThan(0)
    expect(events.filter((e) => e.t === 'ember')).toHaveLength(state.embers.length)
  })

  it('est reproductible', () => {
    expect(newGame(42).state).toEqual(newGame(42).state)
  })
})

describe('une action refusée', () => {
  // Le commentaire d'`apply.ts` affirme que les trois résolutions valident avant
  // de muter quoi que ce soit. Trois cas ne suffisaient pas à le garder : en
  // hissant l'affectation du cooldown au-dessus d'une garde dans `vortex.ts` ou
  // `leap.ts`, la suite entière restait verte pendant qu'un joueur perdait son
  // Aspiration sur un clic hors portée. Un cas par raison de refus, donc.
  const REFUSALS: { name: string; setup: (s: GameState) => void; action: Action }[] = [
    {
      name: 'Pas hors plateau',
      setup: (s) => {
        s.player = { x: 0, y: 4 }
      },
      action: { t: 'step', to: { x: -1, y: 4 } },
    },
    {
      name: 'Pas sur un obstacle',
      setup: (s) => {
        s.obstacles = [{ x: 5, y: 4 }]
      },
      action: { t: 'step', to: { x: 5, y: 4 } },
    },
    {
      name: 'Pas sur une braise',
      setup: (s) => {
        s.embers.push({ id: 9, cell: { x: 5, y: 4 }, bias: 0 })
      },
      action: { t: 'step', to: { x: 5, y: 4 } },
    },
    {
      name: 'Pas à plus d’une case',
      setup: () => {},
      action: { t: 'step', to: { x: 6, y: 4 } },
    },
    {
      name: 'Bond qui n’est pas en ligne droite',
      setup: () => {},
      action: { t: 'leap', to: { x: 6, y: 6 } },
    },
    {
      name: 'Bond vers une case occupée',
      setup: (s) => {
        s.obstacles = [{ x: 6, y: 4 }]
      },
      action: { t: 'leap', to: { x: 6, y: 4 } },
    },
    {
      name: 'Bond sous cooldown',
      setup: (s) => {
        s.cooldowns.leap = 2
      },
      action: { t: 'leap', to: { x: 6, y: 4 } },
    },
    {
      name: 'Aspiration hors de portée de visée',
      setup: () => {},
      action: { t: 'vortex', target: { x: 8, y: 4 } },
    },
    {
      name: 'Aspiration sous cooldown',
      setup: (s) => {
        s.cooldowns.vortex = 2
      },
      action: { t: 'vortex', target: { x: 6, y: 4 } },
    },
  ]

  it.each(REFUSALS)('$name : rien n’est consommé, rien n’est raconté', ({ setup, action }) => {
    const state = bare()
    setup(state)
    const before = JSON.stringify(state)
    const result = applyAction(state, action)
    expect(result.ok).toBe(false)
    expect(result.events).toEqual([])
    expect(JSON.stringify(state)).toBe(before)
  })

  it('refuse toute action une fois la partie terminée', () => {
    const state = bare()
    state.over = true
    const before = JSON.stringify(state)
    expect(applyAction(state, { t: 'step', to: state.player }).ok).toBe(false)
    expect(JSON.stringify(state)).toBe(before)
  })
})

describe('l’ordre des dix étapes', () => {
  it('décrémente les cooldowns après l’action, pas avant', () => {
    const state = bare()
    applyAction(state, { t: 'leap', to: { x: 6, y: 4 } })
    // Posé à COOLDOWN + 1, décrémenté dans le même tour : il reste COOLDOWN.
    expect(state.cooldowns.leap).toBe(LEAP_COOLDOWN)
  })

  it('rend le Bond au tour t + 4 pour un cooldown de 3', () => {
    const state = bare()
    applyAction(state, { t: 'leap', to: { x: 6, y: 4 } })
    for (let i = 0; i < LEAP_COOLDOWN; i += 1) {
      expect(state.cooldowns.leap).toBeGreaterThan(0)
      applyAction(state, { t: 'step', to: state.player })
    }
    expect(state.cooldowns.leap).toBe(0)
  })

  it('rend l’Aspiration au même rythme', () => {
    const state = bare()
    applyAction(state, { t: 'vortex', target: { x: 6, y: 4 } })
    expect(state.cooldowns.vortex).toBe(VORTEX_COOLDOWN)
  })

  it('fait éclore les braises après le déplacement, donc sans les faire jouer', () => {
    const state = bare()
    state.embers.push({ id: 1, cell: { x: 4, y: 1 }, bias: 0 })
    applyAction(state, { t: 'step', to: state.player })
    expect(state.embers).toEqual([])
    // Le gobelin est apparu là où était la braise : il n'a pas joué ce tour-ci.
    expect(state.enemies[0]?.cell).toEqual({ x: 4, y: 1 })
  })

  it('fait retomber l’Ardeur quand le tour ne tue personne', () => {
    const state = bare()
    state.ardeur = 3
    applyAction(state, { t: 'step', to: state.player })
    expect(state.ardeur).toBe(2)
  })

  it('ne fait pas retomber l’Ardeur le tour où l’on tue', () => {
    const state = bare()
    state.ardeur = 3
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(state.ardeur).toBe(4)
  })

  it('déclenche l’onde de choc après la frappe', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    state.enemies.push({ id: 2, kind: DEFAULT_KIND, cell: { x: 6, y: 4 }, bias: 0 })
    const { events } = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    const kinds = events.map((e) => e.t)
    expect(kinds.indexOf('shockwave')).toBeGreaterThan(kinds.indexOf('enemy-die'))
    // On assure sur l'événement, pas sur la position finale : le poussé avance
    // ensuite à l'étape 5 du même tour, et sa case de fin de tour ne dit rien
    // de ce que l'onde a fait.
    const wave = events.find((e) => e.t === 'shockwave')
    expect(wave?.t === 'shockwave' ? wave.pushed : null).toEqual([
      { id: 2, from: { x: 6, y: 4 }, to: { x: 7, y: 4 } },
    ])
  })

  it('compte le tour de la partie et celui de la vague', () => {
    const state = bare()
    // Un gobelin lointain : sans lui, le plateau serait vide dès le premier tour,
    // la vague serait nettoyée et `turnInWave` repartirait de zéro.
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 0, y: 0 }, bias: 0 })
    applyAction(state, { t: 'step', to: state.player })
    applyAction(state, { t: 'step', to: state.player })
    expect(state.turn).toBe(2)
    expect(state.turnInWave).toBe(2)
  })
})

describe('la défaite', () => {
  it('se déclenche quand un gobelin entre sur la case du joueur', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    const { events } = applyAction(state, { t: 'step', to: state.player })
    expect(state.over).toBe(true)
    expect(events).toContainEqual({ t: 'defeat', at: { x: 4, y: 4 } })
  })

  it('arrête le tour : ni éclosion, ni renfort, ni passage de vague après', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    state.embers.push({ id: 2, cell: { x: 1, y: 1 }, bias: 0 })
    const turnBefore = state.turn
    applyAction(state, { t: 'step', to: state.player })
    expect(state.embers).toHaveLength(1)
    expect(state.turn).toBe(turnBefore)
  })

  it('confirme qu’un gobelin adjacent en fin de tour tue', () => {
    // Le corollaire du §3.4 : on ne joue pas contre les gobelins présents, on
    // joue contre leur position au tour suivant.
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 6, y: 4 }, bias: 0 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } }) // on s'avance vers lui
    expect(state.over).toBe(true)
  })

  it('confirme qu’un seul gobelin adjacent en début de tour est une occasion', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(state.over).toBe(false)
    expect(state.stats.kills).toBe(1)
  })

  it('confirme que deux gobelins adjacents en début de tour tuent', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    state.enemies.push({ id: 2, kind: DEFAULT_KIND, cell: { x: 3, y: 4 }, bias: 0 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(state.over).toBe(true)
  })
})

describe('la prévisualisation du §5.4', () => {
  it('ne modifie jamais l’état réel quand on applique sur un clone', () => {
    const { state } = newGame(7)
    const before = JSON.stringify(state)
    applyAction(structuredClone(state), { t: 'step', to: state.player })
    expect(JSON.stringify(state)).toBe(before)
  })

  it('donne exactement le même résultat que l’action réelle', () => {
    const { state } = newGame(7)
    const preview = applyAction(structuredClone(state), { t: 'step', to: state.player })
    const real = applyAction(state, { t: 'step', to: state.player })
    expect(preview.state).toEqual(real.state)
    expect(preview.events).toEqual(real.events)
  })

  it('reste exact quand l’action consomme du hasard', () => {
    // Le test précédent joue un tour qui ne tire rien — ni apparition, ni
    // renfort, ni passage de vague — donc il passerait aussi bien si le clone
    // partageait son `rngState` avec la partie réelle, ou l'ignorait. Or c'est
    // exactement la propriété sur laquelle repose toute la prévisualisation du
    // §5.4. Ici on tue le dernier gobelin : le plateau se vide, la vague
    // suivante démarre, `spawnEmber` tire — et le hasard doit avancer
    // identiquement des deux côtés.
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    const before = state.rngState

    const preview = applyAction(structuredClone(state), { t: 'step', to: { x: 5, y: 4 } })
    const real = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })

    expect(real.state.rngState).not.toBe(before)
    expect(preview.state).toEqual(real.state)
    expect(preview.events).toEqual(real.events)
  })
})
