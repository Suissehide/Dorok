/**
 * Les dispositions d'obstacles, écrites à la main (§3.1). Un générateur
 * produirait tôt ou tard une carte injouable ou une carte sans intérêt — deux
 * défauts qu'aucun test ne sait distinguer d'une bonne carte.
 *
 * Les obstacles sont **le vrai contenu du plateau** : ils créent les goulets où
 * l'on n'affronte qu'un gobelin à la fois, les angles morts où l'on se fait
 * piéger, et les murs contre lesquels une poussée ne sert à rien.
 *
 * Les quatre contraintes du §3.1 sont vérifiées par `arenas.test.ts` sur chaque
 * disposition, celles-ci comme celles qu'on ajoutera.
 */
import type { Cell } from '../grid'
import { SIZE } from '../grid'

export interface Arena {
  readonly name: string
  readonly obstacles: readonly Cell[]
}

/** `.` libre, `#` obstacle. Une ligne par `y`, un caractère par `x`. */
function parse(name: string, rows: readonly string[]): Arena {
  if (rows.length !== SIZE) {
    throw new Error(`arène « ${name} » : ${rows.length} lignes au lieu de ${SIZE}`)
  }
  const obstacles: Cell[] = []
  rows.forEach((row, y) => {
    if (row.length !== SIZE) {
      throw new Error(`arène « ${name} », ligne ${y} : ${row.length} colonnes au lieu de ${SIZE}`)
    }
    ;[...row].forEach((char, x) => {
      if (char === '#') {
        obstacles.push({ x, y })
      }
    })
  })
  return { name, obstacles }
}

export const ARENAS: readonly Arena[] = [
  parse('les quatre piliers', [
    '.........',
    '.........',
    '..#...#..',
    '.........',
    '.........',
    '.........',
    '..#...#..',
    '.........',
    '.........',
  ]),
  parse('le couloir', [
    '.........',
    '..#...#..',
    '..#...#..',
    '.........',
    '.........',
    '.........',
    '..#...#..',
    '..#...#..',
    '.........',
  ]),
  parse('la diagonale', [
    '#........',
    '.#.......',
    '..#......',
    '.........',
    '.........',
    '.........',
    '......#..',
    '.......#.',
    '........#',
  ]),
  parse('les deux murs', [
    '.........',
    '.........',
    '.###.....',
    '.........',
    '.........',
    '.........',
    '.....###.',
    '.........',
    '.........',
  ]),
  parse('le goulet', [
    '.........',
    '...#.#...',
    '.........',
    '.........',
    '#.......#',
    '.........',
    '.........',
    '...#.#...',
    '.........',
  ]),
  parse('les angles', [
    '##.......',
    '#........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '........#',
    '.......##',
  ]),
  parse('la croix', [
    '.........',
    '....#....',
    '.........',
    '.........',
    '.#.....#.',
    '.........',
    '.........',
    '....#....',
    '.........',
  ]),
  parse('les éclats', [
    '.........',
    '.#.....#.',
    '...#.#...',
    '.........',
    '.........',
    '.........',
    '...#.#...',
    '.#.....#.',
    '.........',
  ]),
]

/**
 * Parcourues dans l'ordre puis recyclées, le point de départ du parcours étant
 * décalé par la graine (§3.1). Dérivé de `seed` et non tiré dans `rngState` :
 * l'arène d'un niveau doit être calculable sans dépendre du nombre de tirages
 * qu'a consommés la partie pour y arriver.
 */
export function arenaIndexForLevel(seed: number, level: number): number {
  return (((seed + level - 1) % ARENAS.length) + ARENAS.length) % ARENAS.length
}

export function arenaForLevel(seed: number, level: number): Arena {
  const arena = ARENAS[arenaIndexForLevel(seed, level)]
  if (arena === undefined) {
    throw new Error('ARENAS est vide')
  }
  return arena
}
