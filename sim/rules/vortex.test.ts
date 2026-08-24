import { describe, expect, it } from 'vitest'
import { VORTEX_COOLDOWN } from '../data/difficulty'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { manhattan } from '../grid'
import { createGame, type GameState } from '../state'
import { resolveVortex } from './vortex'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  return state
}

function put(state: GameState, id: number, cell: Cell, bias: 0 | 1 = 0): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias })
}

describe('portée de visée', () => {
  it('accepte une cible à 3 cases ou moins', () => {
    for (const target of [
      { x: 4, y: 4 },
      { x: 7, y: 4 },
      { x: 5, y: 6 },
    ]) {
      const state = bare()
      expect(resolveVortex(state, target, [])).toBe(true)
    }
  })

  it('refuse une cible à plus de 3 cases ou hors plateau', () => {
    expect(resolveVortex(bare(), { x: 8, y: 4 }, [])).toBe(false)
    expect(resolveVortex(bare(), { x: 6, y: 6 }, [])).toBe(false)
    const atEdge = bare()
    atEdge.player = { x: 0, y: 4 }
    expect(resolveVortex(atEdge, { x: -1, y: 4 }, [])).toBe(false)
  })

  it('est refusé tant que le cooldown court, sans rien émettre', () => {
    const state = bare()
    state.cooldowns.vortex = 1
    const events: SimEvent[] = []
    expect(resolveVortex(state, { x: 6, y: 4 }, events)).toBe(false)
    expect(events).toEqual([])
  })

  it('pose le cooldown à COOLDOWN + 1', () => {
    const state = bare()
    resolveVortex(state, { x: 6, y: 4 }, [])
    expect(state.cooldowns.vortex).toBe(VORTEX_COOLDOWN + 1)
  })

  it('reste une action valide même quand elle ne trouve personne à tirer', () => {
    const events: SimEvent[] = []
    expect(resolveVortex(bare(), { x: 6, y: 4 }, events)).toBe(true)
    expect(events).toEqual([{ t: 'vortex', target: { x: 6, y: 4 } }])
  })
})

describe("zone d'effet", () => {
  it('tire tout ce qui est à 2 cases ou moins de la cible', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    put(state, 1, { x: 8, y: 4 }) // distance 2 : concerné
    put(state, 2, { x: 6, y: 7 }) // distance 3 : hors zone
    resolveVortex(state, target, [])
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 7, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 6, y: 7 })
  })

  it('ignore un gobelin posé sur la case cible elle-même', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    put(state, 1, target)
    const events: SimEvent[] = []
    resolveVortex(state, target, events)
    expect(state.enemies[0]?.cell).toEqual(target)
    expect(events.some((e) => e.t === 'enemy-pull' || e.t === 'pull-blocked')).toBe(false)
  })

  it("rapproche d'exactement une case ceux qu'elle déplace", () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    put(state, 1, { x: 8, y: 4 })
    put(state, 2, { x: 6, y: 2 })
    const before = state.enemies.map((e) => manhattan(e.cell, target))
    resolveVortex(state, target, [])
    const after = state.enemies.map((e) => manhattan(e.cell, target))
    expect(after).toEqual(before.map((d) => d - 1))
  })
})

describe('ordre de traction', () => {
  it('tire les plus proches en premier', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    // id 1 est le plus LOIN : si l'ordre suivait les id, il heurterait la case
    // que le plus proche n'a pas encore libérée.
    put(state, 1, { x: 8, y: 4 })
    put(state, 2, { x: 7, y: 4 })
    const events: SimEvent[] = []
    resolveVortex(state, target, events)
    const pulls = events.filter((e) => e.t === 'enemy-pull')
    expect(pulls.map((e) => (e.t === 'enemy-pull' ? e.id : 0))).toEqual([2, 1])
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 6, y: 4 })
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 7, y: 4 })
  })

  it('départage deux gobelins équidistants par identifiant croissant', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    put(state, 5, { x: 6, y: 2 })
    put(state, 3, { x: 6, y: 6 })
    const events: SimEvent[] = []
    resolveVortex(state, target, events)
    const pulls = events.filter((e) => e.t === 'enemy-pull')
    expect(pulls.map((e) => (e.t === 'enemy-pull' ? e.id : 0))).toEqual([3, 5])
  })
})

describe('direction de traction', () => {
  it("tire le long de l'axe quand le gobelin est aligné avec la cible", () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    put(state, 1, { x: 3, y: 1 })
    resolveVortex(state, { x: 1, y: 1 }, [])
    expect(state.enemies[0]?.cell).toEqual({ x: 2, y: 1 })
  })

  it('départage un écart égal par le bias du gobelin', () => {
    // Dans un losange de rayon 2, le seul cas où les deux écarts sont non nuls
    // est la diagonale exacte, |dx| = |dy| = 1 : à distance 2, les répartitions
    // possibles sont (2,0), (1,1) et (0,2). C'est donc le bias qui tranche pour
    // **toutes** les diagonales de la zone d'effet, et l'axe du plus grand écart
    // ne départage jamais que des cas où l'autre écart est nul.
    const horizontal = bare()
    horizontal.player = { x: 0, y: 0 }
    put(horizontal, 1, { x: 2, y: 2 }, 0)
    resolveVortex(horizontal, { x: 1, y: 1 }, [])
    expect(horizontal.enemies[0]?.cell).toEqual({ x: 1, y: 2 })

    const vertical = bare()
    vertical.player = { x: 0, y: 0 }
    put(vertical, 1, { x: 2, y: 2 }, 1)
    resolveVortex(vertical, { x: 1, y: 1 }, [])
    expect(vertical.enemies[0]?.cell).toEqual({ x: 2, y: 1 })
  })
})

describe("ce que l'aspiration ne fait jamais", () => {
  it('ne tue personne, même contre un obstacle', () => {
    const state = bare()
    state.obstacles = [{ x: 7, y: 4 }]
    put(state, 1, { x: 8, y: 4 })
    const events: SimEvent[] = []
    resolveVortex(state, { x: 6, y: 4 }, events)
    expect(state.enemies).toHaveLength(1)
    expect(state.enemies[0]?.cell).toEqual({ x: 8, y: 4 })
    expect(events).toContainEqual({ t: 'pull-blocked', id: 1, at: { x: 8, y: 4 } })
  })

  it('laisse sur place un gobelin bloqué par un autre gobelin', () => {
    const state = bare()
    // La cible est un obstacle : le premier tiré ne peut pas y entrer, il reste
    // en (7,4) — et bouche du même coup la destination du second.
    state.obstacles = [{ x: 6, y: 4 }]
    put(state, 1, { x: 7, y: 4 })
    put(state, 2, { x: 8, y: 4 })
    const events: SimEvent[] = []
    resolveVortex(state, { x: 6, y: 4 }, events)
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 7, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 8, y: 4 })
    expect(events).toContainEqual({ t: 'pull-blocked', id: 1, at: { x: 7, y: 4 } })
    expect(events).toContainEqual({ t: 'pull-blocked', id: 2, at: { x: 8, y: 4 } })
  })

  it('laisse sur place un gobelin bloqué par une braise', () => {
    const state = bare()
    state.embers.push({ id: 9, cell: { x: 7, y: 4 }, bias: 0 })
    put(state, 1, { x: 8, y: 4 })
    resolveVortex(state, { x: 6, y: 4 }, [])
    expect(state.enemies[0]?.cell).toEqual({ x: 8, y: 4 })
  })

  it('laisse sur place un gobelin bloqué par le joueur lui-même', () => {
    const state = bare()
    state.player = { x: 5, y: 4 }
    put(state, 1, { x: 6, y: 4 })
    resolveVortex(state, { x: 4, y: 4 }, [])
    expect(state.enemies[0]?.cell).toEqual({ x: 6, y: 4 })
  })

  it('ne rapporte jamais un point directement', () => {
    const state = bare()
    put(state, 1, { x: 8, y: 4 })
    resolveVortex(state, { x: 6, y: 4 }, [])
    expect(state.score).toBe(0)
    expect(state.ardeur).toBe(0)
    expect(state.stats.kills).toBe(0)
  })

  it("peut amener un gobelin au contact du joueur — et c'est normal", () => {
    const state = bare()
    put(state, 1, { x: 4, y: 2 })
    resolveVortex(state, { x: 4, y: 3 }, [])
    expect(manhattan(state.enemies[0]?.cell ?? { x: 0, y: 0 }, state.player)).toBe(1)
  })

  it("conserve l'invariant : la liste reste triée par id", () => {
    // Les identifiants sont volontairement à contre-courant de l'ordre de
    // traction (3 est tiré en premier, il est le plus proche) : c'est ce qui
    // rendrait visible un tri fait en place sur `state.enemies`.
    const state = bare()
    put(state, 1, { x: 8, y: 4 })
    put(state, 2, { x: 6, y: 6 })
    put(state, 3, { x: 7, y: 4 })
    resolveVortex(state, { x: 6, y: 4 }, [])
    expect(state.enemies.map((e) => e.id)).toEqual([1, 2, 3])
  })
})
