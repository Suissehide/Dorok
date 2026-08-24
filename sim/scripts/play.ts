/**
 * Le jeu, en console, sans une ligne de rendu. C'est le livrable du lot 2 et la
 * preuve du §6.3 : le rendu montrera ce que la simulation raconte, il ne décidera
 * rien.
 *
 * Depuis `front/` : `npm run play`.
 *
 * Flèches / WASD   — Pas ou Frapper
 * Espace           — Attendre
 * 2 puis direction — Bond de deux cases
 * 3 puis direction — Aspiration à deux cases dans cette direction
 * X                — Quitter
 *
 * Les chiffres sont ceux du §5.1, pour qu'on ne réapprenne rien en passant au vrai
 * jeu. `1` n'existe pas ici : le Pas se joue directement à la flèche, comme là-bas.
 *
 * **Les flèches ne suivent pas la même convention qu'en jeu**, et c'est voulu : le
 * §5.1 les fait pointer vers les diagonales de l'écran parce que le plateau y est
 * un losange. Ici le plateau est une grille ASCII carrée, où `↑` désigne sans
 * ambiguïté la ligne du dessus. Faire tourner la correspondance de 45° dans une
 * console rendrait le débogage plus difficile, pas moins.
 */
import { emitKeypressEvents } from 'node:readline'
import type { Action } from '../action'
import { applyAction, newGame } from '../apply'
import type { SimEvent } from '../events'
import type { Cell, Vec } from '../grid'
import { allCells, SIZE, translate } from '../grid'
import { makeReplay, withAction } from '../replay/format'
import type { GameState } from '../state'
import { occupantAt } from '../state'

const SEED = Number(process.argv[2] ?? 1)

const DIRECTION_KEYS: Record<string, Vec> = {
  up: { dx: 0, dy: -1 },
  w: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  s: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  a: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
  d: { dx: 1, dy: 0 },
}

const GLYPHS: Record<string, string> = {
  obstacle: '#',
  enemy: 'g',
  ember: '*',
  player: '@',
  free: '.',
  outside: ' ',
}

function draw(state: GameState, message: string): void {
  const rows: string[] = []
  for (let y = 0; y < SIZE; y += 1) {
    const row = allCells()
      .filter((c) => c.y === y)
      .map((c) => GLYPHS[occupantAt(state, c)] ?? '?')
      .join(' ')
    rows.push(` ${row}`)
  }

  console.clear()
  console.log(
    `NIVEAU ${state.level}  VAGUE ${state.wave}  TOUR ${state.turnInWave} / par ${state.par}` +
      `   ARDEUR ×${state.ardeur}   ${state.score}`,
  )
  console.log(rows.join('\n'))
  console.log(
    `Bond ${state.cooldowns.leap === 0 ? 'prêt' : state.cooldowns.leap}  ` +
      `Aspiration ${state.cooldowns.vortex === 0 ? 'prête' : state.cooldowns.vortex}  ` +
      `gobelins ${state.enemies.length}  braises ${state.embers.length}`,
  )
  console.log(message)
}

function describe(events: readonly SimEvent[]): string {
  const parts: string[] = []
  for (const event of events) {
    switch (event.t) {
      case 'enemy-die':
        parts.push(`gobelin ${event.id} tué`)
        break
      case 'score':
        parts.push(`+${event.amount} (${event.reason})`)
        break
      case 'wave-clear':
        parts.push(`vague ${event.wave} nettoyée en ${event.turnsUsed} tours (par ${event.par})`)
        break
      case 'level-clear':
        parts.push(`NIVEAU ${event.level} NETTOYÉ`)
        break
      case 'ember':
        if (event.reason === 'reinforcement') parts.push('un renfort arrive')
        break
      case 'pull-blocked':
        parts.push(`gobelin ${event.id} bloqué`)
        break
      case 'no-spawn-room':
        parts.push('aucune place pour une braise')
        break
      case 'defeat':
        parts.push('MORT')
        break
      default:
        break
    }
  }
  return parts.join(' · ')
}

const { state } = newGame(SEED)
let replay = makeReplay(SEED)
/** null = mode normal ; sinon, on attend une direction pour cette action. */
let pending: 'leap' | 'vortex' | null = null

function finish(): never {
  console.log('')
  console.log(
    `Score ${state.score} — niveau ${state.level}, vague ${state.wave}, ` +
      `${state.turn} tours, ${state.stats.kills} gobelins, ` +
      `meilleure Ardeur ${state.stats.bestArdeur}, ${state.stats.reinforcements} renforts`,
  )
  console.log('')
  console.log('Enregistrement, rejouable avec runReplay() :')
  console.log(JSON.stringify(replay))
  process.exit(0)
}

draw(state, `graine ${SEED} — flèches ou WASD, Espace attendre, 2 bond, 3 aspiration, X quitter`)

emitKeypressEvents(process.stdin)
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true)
}

process.stdin.on('keypress', (_char, key: { name?: string; ctrl?: boolean }) => {
  const name = key.name ?? ''
  if (name === 'x' || (key.ctrl === true && name === 'c')) {
    finish()
  }

  if (name === '2' || name === '3') {
    pending = name === '2' ? 'leap' : 'vortex'
    draw(state, `${pending === 'leap' ? 'Bond' : 'Aspiration'} : quelle direction ?`)
    return
  }

  if (name === 'escape') {
    pending = null
    draw(state, 'annulé')
    return
  }

  let action: Action | null = null
  if (name === 'space' && pending === null) {
    action = { t: 'step', to: state.player }
  } else {
    const vec = DIRECTION_KEYS[name]
    if (vec !== undefined) {
      // Un Pas vise la case adjacente ; un Bond et une Aspiration visent deux
      // cases plus loin dans la même direction.
      const target: Cell = translate(state.player, vec, pending === null ? 1 : 2)
      if (pending === 'leap') {
        action = { t: 'leap', to: target }
      } else if (pending === 'vortex') {
        action = { t: 'vortex', target }
      } else {
        action = { t: 'step', to: target }
      }
    }
  }

  pending = null
  if (action === null) {
    draw(state, 'touche inconnue')
    return
  }

  const result = applyAction(state, action)
  if (result.ok) {
    replay = withAction(replay, action)
  }

  draw(
    state,
    result.ok
      ? describe(result.events) || 'rien à signaler'
      : 'action refusée — le tour n’est pas consommé',
  )

  if (state.over) {
    finish()
  }
})
