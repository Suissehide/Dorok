import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SIM_DIR = fileURLToPath(new URL('.', import.meta.url))

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      // `scripts/` n'est pas embarqué dans la simulation : c'est de l'outillage
      // de développement, qui a le droit de lire des fichiers et d'écrire dans
      // la console.
      return entry.name === 'scripts' ? [] : sourceFiles(path)
    }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) {
      return []
    }
    return [path]
  })
}

/**
 * Filet textuel derrière Biome (§6.2). Il existe parce que les règles de lint
 * travaillent sur l'AST et ont des angles morts :
 *   - Biome n'a aucun équivalent de `no-restricted-properties` → `Math.random()`
 *     et `Date.now()` ne sont interdits par rien d'autre que ce test ;
 *   - `noRestrictedImports` n'écoute pas les imports dynamiques `import(...)` ;
 *   - la déstructuration (`const { random } = Math`) et l'accès par crochets
 *     (`Math['random']`) n'ont pas de nœud `Math.random` à intercepter.
 * Un scan textuel ignore la forme syntaxique, donc il attrape tout cela.
 */
describe('pureté de la simulation', () => {
  const FORBIDDEN = [
    { pattern: /Math\s*\.\s*random\b/, name: 'Math.random', use: 'sim/rng.ts' },
    {
      pattern: /\{[^}]*\brandom\b[^}]*\}\s*=\s*(?:globalThis\s*\.\s*)?Math\b/,
      name: 'déstructuration de Math.random',
      use: 'sim/rng.ts',
    },
    { pattern: /Math\s*\[\s*['"]random['"]\s*\]/, name: "Math['random']", use: 'sim/rng.ts' },
    {
      pattern: /=\s*(?:globalThis\s*\.\s*)?Math\s*(?:$|[;\n])/m,
      name: 'alias de Math',
      use: 'sim/rng.ts — un alias contourne tous les motifs ci-dessus',
    },
    {
      pattern: /\bDate\s*\.\s*now\s*\(/,
      name: 'Date.now()',
      use: 'rien — la simulation ne lit pas le temps',
    },
    {
      pattern: /new\s+Date\s*\(/,
      name: 'new Date()',
      use: 'rien — la simulation ne lit pas le temps',
    },
    {
      pattern: /\bglobalThis\s*\.\s*(window|document|performance|localStorage)\b/,
      name: 'globalThis.<api navigateur>',
      use: 'rien — la simulation ignore le navigateur',
    },
    {
      pattern: /\bcrypto\s*\.\s*(getRandomValues|randomUUID|randomBytes|subtle)\b/,
      name: 'crypto — une source d’entropie',
      use: 'sim/rng.ts',
    },
    {
      pattern: /['"]pixi\.js['"]/,
      name: 'référence à pixi.js',
      use: 'rien — le rendu vit dans front/src/render/',
    },
    {
      // Ancré sur `require`/`from`/`import` (y compris l'appel dynamique, qui
      // échappe à `noRestrictedImports`) et non sur un guillemet nu : une
      // apostrophe française est un guillemet droit aux yeux d'un motif non
      // ancré, et tout commentaire mentionnant un de ces dossiers — dans un
      // dépôt où chaque commentaire est en français — se ferait accuser à tort.
      pattern:
        /\b(?:require|from|import)(?:\.resolve)?\s*\(?\s*['"`][^'"`]*\/(render|ui|app|audio)(\/|['"`])/,
      name: 'import de render/ui/app/audio',
      use: 'rien — la simulation ne connaît personne',
    },
    {
      // Propre à Dorok (§6.2) : « pas une seule coordonnée écran ». L'isométrie
      // est une affaire de rendu ; le jour où une de ces notions entre ici, la
      // simulation cesse d'être rejouable indépendamment du rendu.
      pattern:
        /\b(screenX|screenY|toScreen|screenTo|cellToScreen|screenToCell|pixelX|pixelY|isoX|isoY|canvas)\b/i,
      name: 'coordonnée écran ou canvas',
      use: 'front/src/render/iso.ts — sim/ ne connaît que (x, y) sur la grille',
    },
  ]

  it('trouve bien des fichiers à analyser', () => {
    expect(sourceFiles(SIM_DIR).length).toBeGreaterThan(0)
  })

  it.each(FORBIDDEN)('aucun $name dans sim/', ({ pattern, name, use }) => {
    const offenders = sourceFiles(SIM_DIR).filter((file) =>
      pattern.test(readFileSync(file, 'utf8')),
    )
    expect(offenders, `${name} interdit dans sim/ — utiliser ${use} à la place`).toEqual([])
  })

  it("ne laisse sim/ dépendre d'aucun paquet", () => {
    const imports = sourceFiles(SIM_DIR).flatMap((file) => [
      ...readFileSync(file, 'utf8').matchAll(
        /(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g,
      ),
    ])
    for (const match of imports) {
      const specifier = match[1] ?? ''
      expect(
        specifier.startsWith('.'),
        `sim/ importe « ${specifier} » : la simulation n'a aucune dépendance (§6.5)`,
      ).toBe(true)
    }
  })
})
