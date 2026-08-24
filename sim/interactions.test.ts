import { describe, expect, it } from 'vitest'
import { applyAction } from './apply'
import { DEFAULT_KIND } from './data/enemies'
import type { Cell } from './grid'
import { createGame, type GameState } from './state'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  state.wave = 1
  state.par = 99
  return state
}

function put(state: GameState, id: number, cell: Cell): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias: 0 })
}

describe('§3.9 — récapitulatif des interactions', () => {
  it('Aspiration : pousse les gobelins à ≤ 2 de la cible, d’une case, VERS la cible', () => {
    const state = bare()
    put(state, 1, { x: 6, y: 2 })
    const { events } = applyAction(state, { t: 'vortex', target: { x: 6, y: 4 } })
    // On assure sur l'événement, pas sur la position de fin de tour : le gobelin
    // tiré en (6,3) avance ensuite vers le joueur à l'étape 5 du même tour et
    // termine en (5,3). Sa case finale ne dit donc rien de ce que l'aspiration a
    // fait — c'est la même précaution que les deux lignes « onde de choc ».
    expect(events).toContainEqual({
      t: 'enemy-pull',
      id: 1,
      from: { x: 6, y: 2 },
      to: { x: 6, y: 3 },
    })
  })

  it('Aspiration : si bloqué, ne bouge pas — et ne tue jamais', () => {
    const state = bare()
    state.obstacles = [{ x: 6, y: 3 }]
    put(state, 1, { x: 6, y: 2 })
    const { events } = applyAction(state, { t: 'vortex', target: { x: 6, y: 4 } })
    expect(events).toContainEqual({ t: 'pull-blocked', id: 1, at: { x: 6, y: 2 } })
    expect(events.some((e) => e.t === 'enemy-pull')).toBe(false)
    // Vivant : ni l'aspiration ni le blocage ne tuent jamais.
    expect(state.enemies).toHaveLength(1)
  })

  it('Aspiration : peut vous exposer sans vous frapper', () => {
    const state = bare()
    put(state, 1, { x: 4, y: 2 })
    applyAction(state, { t: 'vortex', target: { x: 4, y: 3 } })
    // Tiré au contact, il entre sur la case du joueur à l'étape 5 du même tour.
    expect(state.over).toBe(true)
  })

  it('Onde de choc : pousse les 4 voisins du mort, d’une case, LOIN du mort', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 5, y: 3 })
    const { events } = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    const wave = events.find((e) => e.t === 'shockwave')
    expect(wave?.t === 'shockwave' ? wave.pushed : null).toEqual([
      { id: 2, from: { x: 5, y: 3 }, to: { x: 5, y: 2 } },
    ])
  })

  it('Onde de choc : si bloqué, ne bouge pas — et ne tue jamais', () => {
    const state = bare()
    state.obstacles = [{ x: 5, y: 2 }]
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 5, y: 3 })
    const { events } = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    const wave = events.find((e) => e.t === 'shockwave')
    expect(wave?.t === 'shockwave' ? wave.blocked : null).toEqual([2])
    // Vivant, et il avance normalement à l'étape 5 : (5,3) → (4,3) par le bias.
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 4, y: 3 })
  })

  it('Déplacement du gobelin : une case vers le joueur, sinon l’autre axe, sinon rien', () => {
    const state = bare()
    state.obstacles = [{ x: 7, y: 3 }]
    put(state, 1, { x: 8, y: 3 })
    applyAction(state, { t: 'step', to: state.player })
    expect(state.enemies[0]?.cell).toEqual({ x: 8, y: 4 })
  })

  it('Déplacement du gobelin : peut tuer — vous', () => {
    const state = bare()
    // Le joueur s'avance vers lui : c'est SON pas qui crée l'adjacence.
    put(state, 1, { x: 2, y: 4 })
    applyAction(state, { t: 'step', to: { x: 3, y: 4 } })
    expect(state.over).toBe(true)
  })

  it('Frapper : tue — lui', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(state.enemies).toEqual([])
    expect(state.over).toBe(false)
  })
})
