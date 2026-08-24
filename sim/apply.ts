/**
 * L'ordre du tour, et **rien d'autre**. Les dix étapes du §3.2 dans l'ordre,
 * chacune déléguée à sa règle. Aucune règle n'est écrite ici, et aucune règle ne
 * sait où elle est appelée.
 *
 * `applyAction` **mute** l'état qu'on lui passe. C'est ce que suppose le §5.4 :
 * prévisualiser s'écrit `applyAction(structuredClone(state), action)`, et le
 * clone porte tout — y compris `rngState` — donc prévisualiser n'avance jamais le
 * hasard de la partie réelle.
 */
import type { Action } from './action'
import type { SimEvent } from './events'
import type { Cell } from './grid'
import { sameCell } from './grid'
import { moveEnemies } from './rules/enemies'
import { resolveLeap } from './rules/leap'
import { decayArdeur } from './rules/scoring'
import { resolveShockwave } from './rules/shockwave'
import { resolveStep } from './rules/step'
import { resolveVortex } from './rules/vortex'
import { advanceIfCleared, beginWave, hatchEmbers, maybeReinforce } from './rules/waves'
import { createGame, type GameState } from './state'

export interface ApplyResult {
  readonly state: GameState
  readonly events: readonly SimEvent[]
  readonly ok: boolean
}

export function newGame(seed: number): ApplyResult {
  const state = createGame(seed)
  const events: SimEvent[] = []
  beginWave(state, events)
  return { state, events, ok: true }
}

export function applyAction(state: GameState, action: Action): ApplyResult {
  if (state.over) {
    return { state, events: [], ok: false }
  }

  const events: SimEvent[] = []

  // 1. Action du joueur.
  let ok = false
  let killedAt: Cell | null = null
  switch (action.t) {
    case 'step': {
      const outcome = resolveStep(state, action.to, events)
      ok = outcome.ok
      killedAt = outcome.killedAt
      break
    }
    case 'leap':
      ok = resolveLeap(state, action.to, events)
      break
    case 'vortex':
      ok = resolveVortex(state, action.target, events)
      break
  }

  // Une action refusée ne consomme pas le tour. Les trois résolutions valident
  // toutes avant de muter quoi que ce soit, donc l'état est encore intact ici —
  // c'est un invariant, et `apply.test.ts` le vérifie en comparant l'état
  // sérialisé de part et d'autre.
  if (!ok) {
    return { state, events: [], ok: false }
  }

  // 2. Onde de choc si un gobelin est mort.
  if (killedAt !== null) {
    resolveShockwave(state, killedAt, events)
  }

  // 3. Ardeur : −1 si aucun gobelin n'est mort ce tour-ci.
  if (killedAt === null) {
    decayArdeur(state, events)
  }

  // 4. Décrément des cooldowns — après l'action, pour que le nombre affiché sur
  //    le bouton ne mente pas pendant le tour où il compte le plus (§3.2).
  state.cooldowns.leap = Math.max(0, state.cooldowns.leap - 1)
  state.cooldowns.vortex = Math.max(0, state.cooldowns.vortex - 1)

  // 5. Déplacement des gobelins, dans l'ordre des identifiants.
  moveEnemies(state, events)

  // 6. Test de défaite.
  if (state.enemies.some((e) => sameCell(e.cell, state.player))) {
    state.over = true
    events.push({ t: 'defeat', at: state.player })
    return { state, events, ok: true }
  }

  // 7. Éclosion — après le déplacement : un gobelin qui éclôt ne joue pas le tour
  //    de son éclosion.
  hatchEmbers(state, events)

  // 8. tour += 1.
  state.turn += 1
  state.turnInWave += 1

  // 9. Renforts si la vague dépasse son par.
  maybeReinforce(state, events)

  // 10. Si le plateau est vide : vague suivante, ou niveau suivant.
  advanceIfCleared(state, events)

  return { state, events, ok: true }
}
