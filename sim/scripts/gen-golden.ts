/**
 * Produit `sim/replay/golden.json` : une partie de référence, sa liste d'actions
 * et l'état auquel elle doit aboutir. Depuis `front/` : `npm run golden`.
 *
 * La politique ci-dessous n'existe que pour **fabriquer** une partie plausible.
 * Elle n'entre pas dans le fichier produit : `golden.json` ne contient que des
 * entiers et des nombres attendus, donc améliorer le bot ne casse aucun test.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import type { Action } from '../action'
import { applyAction, newGame } from '../apply'
import { inBounds, manhattan } from '../grid'
import { makeReplay, withAction } from '../replay/format'
import type { GameState } from '../state'

const SEED = 20260824
const MAX_TURNS = 400

/** Frapper si l'on peut, sinon s'éloigner du plus proche, sinon attendre. */
function choose(state: GameState): Action {
  const adjacent = state.enemies.filter((e) => manhattan(e.cell, state.player) === 1)
  const first = adjacent[0]
  if (first !== undefined) {
    return { t: 'step', to: first.cell }
  }

  const nearest = [...state.enemies].sort(
    (a, b) => manhattan(a.cell, state.player) - manhattan(b.cell, state.player),
  )[0]
  if (nearest !== undefined) {
    const away = [
      { x: state.player.x + 1, y: state.player.y },
      { x: state.player.x - 1, y: state.player.y },
      { x: state.player.x, y: state.player.y + 1 },
      { x: state.player.x, y: state.player.y - 1 },
    ]
      .filter(inBounds)
      .sort((a, b) => manhattan(b, nearest.cell) - manhattan(a, nearest.cell))[0]
    if (away !== undefined) {
      return { t: 'step', to: away }
    }
  }

  return { t: 'step', to: state.player }
}

const { state } = newGame(SEED)
let replay = makeReplay(SEED)
for (let i = 0; i < MAX_TURNS && !state.over; i += 1) {
  const action = choose(state)
  if (applyAction(state, action).ok) {
    replay = withAction(replay, action)
  } else {
    const wait: Action = { t: 'step', to: state.player }
    applyAction(state, wait)
    replay = withAction(replay, wait)
  }
}

const golden = {
  replay,
  expected: {
    score: state.score,
    turn: state.turn,
    level: state.level,
    wave: state.wave,
    over: state.over,
    kills: state.stats.kills,
    bestArdeur: state.stats.bestArdeur,
    reinforcements: state.stats.reinforcements,
  },
}

const out = fileURLToPath(new URL('../replay/golden.json', import.meta.url))
writeFileSync(out, `${JSON.stringify(golden, null, 2)}\n`)
console.log(`écrit : ${out} — ${replay.actions.length} actions, score ${state.score}`)
