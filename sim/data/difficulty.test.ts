import { describe, expect, it } from 'vitest'
import {
  ARDEUR_MAX,
  enemiesInWave,
  MAX_ENEMIES_PER_WAVE,
  MAX_WAVES,
  parForWave,
  REINFORCEMENT_PERIOD,
  wavesInLevel,
} from './difficulty'

describe('difficulty', () => {
  // Le tableau du §3.7, recopié tel quel.
  const TABLE = [
    { level: 1, waves: 2, counts: [2, 3] },
    { level: 2, waves: 2, counts: [3, 4] },
    { level: 3, waves: 3, counts: [3, 4, 5] },
    { level: 5, waves: 4, counts: [4, 5, 6, 7] },
    { level: 8, waves: 5, counts: [6, 7, 8, 9, 10] },
  ]

  it.each(TABLE)('niveau $level : $waves vagues', ({ level, waves }) => {
    expect(wavesInLevel(level)).toBe(waves)
  })

  it.each(TABLE)('niveau $level : effectifs $counts', ({ level, counts }) => {
    const actual = counts.map((_, i) => enemiesInWave(level, i + 1))
    expect(actual).toEqual(counts)
  })

  it('plafonne les vagues à 5 et les effectifs à 10', () => {
    expect(wavesInLevel(12)).toBe(MAX_WAVES)
    expect(wavesInLevel(100)).toBe(MAX_WAVES)

    // Le plafond ne mord que là où il y a de quoi le dépasser. Au niveau 12 il
    // ne touche que les dernières vagues (8, 9, 10, 10, 10) ; il ne s'applique
    // aux cinq qu'à partir du niveau 16, où la première vaut déjà 10.
    expect(enemiesInWave(12, 1)).toBe(8)
    expect(enemiesInWave(12, 5)).toBe(MAX_ENEMIES_PER_WAVE)
    for (let wave = 1; wave <= MAX_WAVES; wave += 1) {
      expect(enemiesInWave(12, wave)).toBeLessThanOrEqual(MAX_ENEMIES_PER_WAVE)
      expect(enemiesInWave(16, wave)).toBe(MAX_ENEMIES_PER_WAVE)
      expect(enemiesInWave(100, wave)).toBe(MAX_ENEMIES_PER_WAVE)
    }
  })

  it('ne descend jamais sous une vague ni sous un gobelin', () => {
    for (let level = 1; level <= 40; level += 1) {
      expect(wavesInLevel(level)).toBeGreaterThanOrEqual(1)
      for (let wave = 1; wave <= wavesInLevel(level); wave += 1) {
        expect(enemiesInWave(level, wave)).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('grossit de façon monotone, au niveau comme à la vague', () => {
    for (let level = 1; level < 40; level += 1) {
      expect(wavesInLevel(level + 1)).toBeGreaterThanOrEqual(wavesInLevel(level))
      expect(enemiesInWave(level + 1, 1)).toBeGreaterThanOrEqual(enemiesInWave(level, 1))
    }
    for (let wave = 1; wave < MAX_WAVES; wave += 1) {
      expect(enemiesInWave(3, wave + 1)).toBeGreaterThanOrEqual(enemiesInWave(3, wave))
    }
  })

  it('donne un par de 4n + 6', () => {
    expect(parForWave(1)).toBe(10)
    expect(parForWave(2)).toBe(14)
    expect(parForWave(10)).toBe(46)
  })

  it('expose les constantes que les règles consomment', () => {
    expect(REINFORCEMENT_PERIOD).toBe(6)
    expect(ARDEUR_MAX).toBe(9)
  })
})
