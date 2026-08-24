/**
 * La géométrie du plateau, et elle seule. Aucune coordonnée écran ici : la
 * conversion vers l'isométrie est une affaire de rendu (§4.3), et `sim/` ne doit
 * jamais avoir à la connaître pour décider quoi que ce soit.
 */

export const SIZE = 9

export interface Cell {
  readonly x: number
  readonly y: number
}

export interface Vec {
  readonly dx: number
  readonly dy: number
}

/**
 * L'ordre est **normatif** : c'est lui qui fixe l'ordre des poussés dans
 * l'événement `shockwave` (§3.5). Le rendu s'en sert pour animer, donc le changer
 * change ce que le joueur voit — pas seulement l'ordre d'une liste.
 */
export const DIRECTIONS: readonly Vec[] = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
]

/** Le joueur démarre là à chaque nouveau niveau (§3.1). */
export const START: Cell = { x: 4, y: 4 }

export function inBounds(c: Cell): boolean {
  return c.x >= 0 && c.x < SIZE && c.y >= 0 && c.y < SIZE
}

export function manhattan(a: Cell, b: Cell): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y
}

export function translate(c: Cell, v: Vec, times = 1): Cell {
  return { x: c.x + v.dx * times, y: c.y + v.dy * times }
}

export function cellKey(c: Cell): number {
  return c.y * SIZE + c.x
}

export function neighbors(c: Cell): Cell[] {
  return DIRECTIONS.map((v) => translate(c, v)).filter(inBounds)
}

export function allCells(): Cell[] {
  const out: Cell[] = []
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      out.push({ x, y })
    }
  }
  return out
}
