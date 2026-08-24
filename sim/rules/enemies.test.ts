import { describe, expect, it } from 'vitest'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { createGame, type GameState } from '../state'
import { enemyDestination, moveEnemies } from './enemies'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  return state
}

function put(state: GameState, id: number, cell: Cell, bias: 0 | 1 = 0): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias })
}

describe('choix de la case', () => {
  it("avance d'une case vers le joueur, sur l'axe du plus grand écart", () => {
    const state = bare()
    put(state, 1, { x: 8, y: 3 }) // dx = -4, dy = +1 → horizontal
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 7, y: 3 })
  })

  it('départage un écart égal par le bias', () => {
    const horizontal = bare()
    put(horizontal, 1, { x: 7, y: 7 }, 0)
    expect(enemyDestination(horizontal, horizontal.enemies[0]!)).toEqual({ x: 6, y: 7 })

    const vertical = bare()
    put(vertical, 1, { x: 7, y: 7 }, 1)
    expect(enemyDestination(vertical, vertical.enemies[0]!)).toEqual({ x: 7, y: 6 })
  })

  it("prend obligatoirement l'autre axe quand un écart est nul", () => {
    const state = bare()
    put(state, 1, { x: 4, y: 8 }, 0) // dx = 0 : le bias voudrait l'horizontal
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 4, y: 7 })
  })

  it("replie sur l'autre axe quand l'axe préféré est bloqué", () => {
    const state = bare()
    state.obstacles = [{ x: 7, y: 3 }]
    put(state, 1, { x: 8, y: 3 })
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 8, y: 4 })
  })

  it('reste sur place quand les deux axes sont bloqués', () => {
    const state = bare()
    state.obstacles = [
      { x: 7, y: 3 },
      { x: 8, y: 4 },
    ]
    put(state, 1, { x: 8, y: 3 })
    expect(enemyDestination(state, state.enemies[0]!)).toBeNull()
  })

  it("reste sur place quand il est aligné et bloqué : un écart nul n'est pas un repli", () => {
    const state = bare()
    state.obstacles = [{ x: 4, y: 7 }]
    put(state, 1, { x: 4, y: 8 })
    expect(enemyDestination(state, state.enemies[0]!)).toBeNull()
  })

  it('est bloqué par un autre gobelin et par une braise', () => {
    const byEnemy = bare()
    put(byEnemy, 1, { x: 7, y: 4 })
    put(byEnemy, 2, { x: 8, y: 4 })
    expect(enemyDestination(byEnemy, byEnemy.enemies[1]!)).toBeNull()

    const byEmber = bare()
    byEmber.embers.push({ id: 9, cell: { x: 7, y: 4 }, bias: 0 })
    put(byEmber, 1, { x: 8, y: 4 })
    expect(enemyDestination(byEmber, byEmber.enemies[0]!)).toBeNull()
  })

  it("accepte la case du joueur comme destination : c'est la défaite", () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 4, y: 4 })
  })

  it("replie sur l'autre axe quand l'axe préféré est bloqué, même contre le bord", () => {
    // Le nom compte ici : le bord du plateau ne peut **pas** bloquer un gobelin.
    // `Math.sign` ne le déplace jamais que vers l'intérieur, donc
    // `enemyDestination` ne produit structurellement aucune case hors plateau
    // tant que le joueur et le gobelin sont sur le plateau — ce qui est un
    // invariant. C'est une asymétrie voulue avec l'onde de choc et l'aspiration,
    // qui poussent de deux cases ou vers une cible arbitraire et peuvent donc
    // bel et bien buter contre le bord.
    const state = bare()
    state.player = { x: 0, y: 0 }
    state.obstacles = [{ x: 7, y: 8 }]
    put(state, 1, { x: 8, y: 8 })
    // dx = -8, dy = -8, bias 0 → horizontal vers (7,8), bloqué par l'obstacle ;
    // repli vertical vers (8,7).
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 8, y: 7 })
  })
})

describe('moveEnemies', () => {
  it("joue dans l'ordre croissant des identifiants, donc d'ancienneté", () => {
    const state = bare()
    put(state, 1, { x: 7, y: 4 })
    put(state, 2, { x: 8, y: 4 })
    const events: SimEvent[] = []
    moveEnemies(state, events)
    // 1 libère (7,4) avant que 2 y arrive : les deux avancent.
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 6, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 7, y: 4 })
    expect(events.map((e) => (e.t === 'enemy-move' ? e.id : 0))).toEqual([1, 2])
  })

  it("n'émet rien pour un gobelin qui n'a pas bougé", () => {
    const state = bare()
    state.obstacles = [{ x: 4, y: 7 }]
    put(state, 1, { x: 4, y: 8 })
    const events: SimEvent[] = []
    moveEnemies(state, events)
    expect(events).toEqual([])
  })

  it('ne laisse jamais deux gobelins sur la même case, même à la défaite', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 6, y: 4 })
    moveEnemies(state, [])
    // 1 entre sur le joueur, 2 le suit sur (5,4) — pas sur la même case que 1.
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 4, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 5, y: 4 })
    const cells = state.enemies.map((e) => `${e.cell.x},${e.cell.y}`)
    expect(new Set(cells).size).toBe(cells.length)
  })

  it("empêche un second gobelin d'entrer sur la case déjà prise par le premier", () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 4, y: 5 })
    moveEnemies(state, [])
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 4, y: 4 })
    // 2 voulait (4,4) aussi : la case est prise, et son autre axe a un écart nul.
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 4, y: 5 })
  })
})
