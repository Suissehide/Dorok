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
import { type GameState, isFree } from '../state'

const SEED = 20260824
const MAX_TURNS = 400

/**
 * Frapper si l'on peut, sinon s'éloigner du plus proche, sinon attendre.
 *
 * Cette politique est délibérément dupliquée avec celle de
 * `sim/invariants.test.ts`, et les deux ne doivent pas être factorisées
 * derrière un même utilitaire : un tel utilitaire devrait vivre dans `sim/`
 * proprement dit, alors que `sim/scripts/**` est exclu à la fois du filet de
 * pureté (`purity.test.ts`) et du hash de source (`sim-source-hash.ts`) — y
 * loger ce pilote ferait qu'une simple retouche de bot change `SIM_VERSION` et
 * invalide tous les rejeux enregistrés, pour une modification qui ne touche
 * aucune règle. Les deux politiques veulent d'ailleurs des choses opposées : ce
 * bot-ci veut UNE partie plausible et figée, la promenade des invariants veut
 * de la variété et garde, pour cela, une branche aléatoire que ce bot ne doit
 * jamais avoir.
 */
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
      .filter((c) => inBounds(c) && isFree(state, c))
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
