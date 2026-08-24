import { describe, expect, it } from 'vitest'
import type { Replay } from './format'
import golden from './golden.json'
import { runReplay } from './run'

describe('partie de référence', () => {
  const replay = golden.replay as Replay

  it('est une partie réelle, pas un fichier vide', () => {
    expect(replay.actions.length).toBeGreaterThan(10)
    expect(golden.expected.kills).toBeGreaterThan(0)
  })

  it('rejoue jusqu’au même état final', () => {
    const { state } = runReplay(replay)
    expect({
      score: state.score,
      turn: state.turn,
      level: state.level,
      wave: state.wave,
      over: state.over,
      kills: state.stats.kills,
      bestArdeur: state.stats.bestArdeur,
      reinforcements: state.stats.reinforcements,
    }).toEqual(golden.expected)
  })

  it('donne le même score à chaque rejeu', () => {
    expect(runReplay(replay).state.score).toBe(runReplay(replay).state.score)
  })

  /**
   * Test de non-régression de **conception**, pas d'exactitude (§7). Il n'affirme
   * pas qu'un chiffre est juste : il alerte quand un réglage de difficulty.ts
   * casse silencieusement l'équilibre — ce que le §3.10 a montré très facile à
   * faire. Une fourchette large est délibérée : c'est un garde-fou, pas un test
   * de valeur.
   */
  it('reste dans une fourchette d’équilibre plausible', () => {
    const { state } = runReplay(replay)
    // Seuils posés sous des valeurs mesurées : la partie de référence dure
    // 15 tours, tue 3 gobelins, atteint la vague 2 et monte l'Ardeur à 2.
    //
    // Ce que cette fourchette **ne couvre pas** : le bot meurt avant d'avoir
    // dépassé le par, donc la partie ne déclenche aucun renfort — alors que le
    // §7 nomme précisément les renforts parmi ce que ce test doit surveiller.
    // Le vrai garde-fou de déterminisme est l'assertion d'égalité exacte
    // ci-dessus ; celle-ci n'atteste que d'une partie réellement jouée. Pour que
    // ce test garde aussi le par, il faudra régénérer la référence avec un bot à
    // un coup d'anticipation comme celui du §3.10 — c'est un travail du lot 10,
    // qui est de toute façon celui qui rerèglera `difficulty.ts`.
    expect(state.turn).toBeGreaterThan(10)
    expect(state.level).toBe(1)
    expect(state.stats.kills).toBeGreaterThan(0)
    expect(state.stats.bestArdeur).toBeGreaterThan(0)
  })

  it('ne rejoue jamais une action refusée', () => {
    // Sans ce garde-fou, une action enregistrée qui ne s'exécute pas réellement
    // — parce que les règles ont changé sous le replay, ou qu'un enregistreur a
    // laissé passer un coup illégal — passerait inaperçue : le replay continue
    // quand même, et seul l'état final serait éventuellement faux.
    expect(runReplay(replay).refused).toBe(0)
  })
})
