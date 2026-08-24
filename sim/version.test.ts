import { describe, expect, it } from 'vitest'
import { simSourceHash } from './scripts/sim-source-hash'
import { SIM_VERSION } from './version.generated'

describe('empreinte des règles', () => {
  it('a la forme attendue', () => {
    expect(SIM_VERSION).toMatch(/^[0-9a-f]{16}$/)
  })

  it('correspond aux sources actuelles', () => {
    expect(
      SIM_VERSION,
      "sim/ a changé sans que l'empreinte soit régénérée — lancer `npm run version:sim` depuis front/",
    ).toBe(simSourceHash())
  })

  it("est stable d'un calcul à l'autre", () => {
    expect(simSourceHash()).toBe(simSourceHash())
  })
})
