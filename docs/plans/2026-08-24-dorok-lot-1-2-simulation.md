# Dorok — Lots 1 & 2 : le squelette et les règles

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Livrer `sim/` en entier — l'état, les trois actions, l'onde de choc, les gobelins, les braises, l'Ardeur, le score, les vagues, les niveaux, le par et les renforts — sur un squelette de dépôt dont la CI passe au vert, de sorte qu'une partie complète se joue en console sans une ligne de rendu.

**Architecture:** `sim/` est un réducteur pur sur une structure de données ordinaire. `applyAction(state, action)` **mute** l'état qu'on lui passe et renvoie `{ state, events, ok }` ; qui a besoin de l'ancien état clone avant d'appeler. Aucun ECS, aucune dépendance, aucun flottant dans la logique de jeu : le hasard passe par un mulberry32 dont l'état vit **dans** `GameState`, ce qui rend `structuredClone(state)` suffisant pour prévisualiser exactement n'importe quelle action. Le rendu (lots 3 à 5) ne lira jamais l'état en cours de route : il consommera la liste d'événements.

**Tech Stack:** TypeScript 5.7 strict + `noUncheckedIndexedAccess`, npm workspaces, Vite 6, PixiJS v8, Tailwind v4, Vitest 2, Biome 2.4, Node 22.

**Spec:** `docs/specs/2026-08-20-dorok-v1-design.md` — le plan argumente depuis elle ; lisez les deux. Les §3 (règles), §6 (architecture) et §7 (tests) sont ceux qui comptent ici.

## Global Constraints

Ces contraintes valent pour **chaque** tâche du plan. Elles ne sont pas répétées ensuite.

- **Node 22.** `engines` non déclaré, mais la CI et le Dockerfile fixent 22.
- **TypeScript strict**, plus `noUncheckedIndexedAccess`, `noImplicitOverride`, `noUnusedLocals`, `noUnusedParameters`. Un accès indexé renvoie `T | undefined` : c'est voulu, on le traite, on ne l'assouplit pas.
- **Biome 2.4.5**, config unique à la racine : `indentStyle: "space"`, `lineWidth: 100`, `semicolons: "asNeeded"`, `quoteStyle: "single"`. Pas de point-virgule en fin de ligne, guillemets simples.
- **`sim/` est pur.** Aucun import de `pixi.js`, de `**/render/**`, `**/ui/**`, `**/app/**`, `**/audio/**`. Aucun `Math.random`, `Date.now`, `new Date`, `window`, `document`, `performance`, `localStorage`. **Aucune coordonnée écran** — `sim/` ne connaît que `(x, y)` sur une grille 9 × 9. Interdit par une règle Biome *et* par `sim/purity.test.ts` : les deux, parce que le lint travaille sur l'AST et a des angles morts (déstructuration, accès par crochets, `import()` dynamique).
- **`sim/` n'a aucune dépendance** et **pas de `package.json`** : la racine du workspace sert de racine de résolution.
- **Tout est entier** dans la logique de jeu. Le seul flottant est la valeur brute du RNG, immédiatement convertie en entier par `rngInt`.
- **Les commentaires sont en français**, comme dans InkPoint et Gachapon. Ils expliquent *pourquoi*, jamais *quoi*.
- **Conventional Commits**, vérifiés par commitlint via un hook Husky `commit-msg`.
- **Grille 9 × 9**, joueur au départ en `(4, 4)`, distance de Manhattan, aucune diagonale — ni pour se déplacer, ni pour mesurer, ni pour menacer, ni pour pousser.
- **Cooldowns : `3`**, mais on écrit `COOLDOWN + 1` à la pose, parce que le décrément a lieu à l'étape 4 du **même** tour (§3.2). Une action posée au tour *t* redevient disponible au tour *t+4*.
- **Ardeur bornée à `[0, 9]`**.

---

## Structure des fichiers

Ce que chaque fichier porte, et rien d'autre. Les tâches suivent cette découpe.

```
package.json              racine, workspaces ["front"] — résout aussi sim/
biome.json                lint + format, config unique
tsconfig.base.json        options partagées
.gitattributes            sim/**/*.ts en eol=lf (l'empreinte hache des octets)
.gitignore
commitlint.config.js
.husky/commit-msg
.github/workflows/ci.yml

sim/
  grid.ts                 Cell, Vec, SIZE, START, distance, voisins, bornes
  rng.ts                  mulberry32 PUR : (state) → { value, state }
  events.ts               SimEvent, ScoreReason
  action.ts               Action, encodeAction, decodeAction
  state.ts                GameState, Enemy, Ember, createGame, occupantAt
  apply.ts                newGame, applyAction — l'ordre du tour, et lui seul
  rules/
    step.ts               Pas / Frapper / Attendre
    leap.ts               le Bond
    vortex.ts             l'Aspiration (placement seul, ne tue jamais)
    shockwave.ts          l'onde de choc
    enemies.ts            le déplacement des gobelins
    waves.ts              braises, vagues, niveaux, par, renforts
    scoring.ts            Ardeur et score
  data/
    arenas.ts             les 8 dispositions d'obstacles
    enemies.ts            le type de gobelin (un seul en v1)
    difficulty.ts         formules de vagues, effectifs, par, portées, cooldowns
  replay/
    format.ts             Replay { v, rules, seed, actions }, compatibilité
    run.ts                rejeu d'un Replay
  scripts/                OUTILLAGE — exclu de la pureté et de l'empreinte
    sim-source-hash.ts
    gen-version.ts
    gen-golden.ts
    play.ts               le joueur en console (livrable du lot 2)
  version.generated.ts    l'empreinte, committée, vérifiée en CI

front/
  package.json            les scripts npm du dépôt vivent ici
  vite.config.ts          alias @ et @sim
  vitest.config.ts        root = racine du dépôt, ramasse sim/**/*.test.ts
  tsconfig.json
  index.html
  src/main.ts             coquille Pixi
  src/styles/main.css     Tailwind v4
```

**Pourquoi `apply.ts` ne contient aucune règle.** Il contient l'*ordre* des dix étapes du §3.2 et rien de plus. Chaque règle vit dans son fichier et ignore où elle est appelée. C'est ce qui permet de tester une règle sans construire un tour complet, et de relire l'ordre du tour d'un seul coup d'œil quand un bug d'enchaînement apparaît.

**Pourquoi les données sont séparées des règles.** `data/difficulty.ts` est le fichier que le lot 10 va tordre en playtest. Aucun système ne doit changer quand ses nombres changent.

---

## Tâche 1 : la racine du workspace

**Files:**
- Create: `package.json`, `biome.json`, `tsconfig.base.json`, `.gitignore`, `.gitattributes`
- Create: `front/package.json`, `front/tsconfig.json`, `front/vitest.config.ts`
- Test: `sim/grid.test.ts` (une assertion triviale, remplacée en tâche 3)

**Interfaces:**
- Consumes: rien
- Produces: `npm test` depuis `front/` exécute les tests de `sim/` et de `front/src/`. `npm run lint` et `npm run typecheck` fonctionnent.

- [ ] **Step 1 : initialiser le dépôt et poser `package.json` racine**

`sim/` n'a délibérément pas de `package.json` : il n'a aucune dépendance, et c'est `<racine>/node_modules` qui le rend résoluble depuis `front/`.

```json
{
  "name": "dorok",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "workspaces": ["front"],
  "scripts": {
    "prepare": "husky"
  },
  "devDependencies": {
    "@biomejs/biome": "2.4.5",
    "@commitlint/cli": "^19.6.0",
    "@commitlint/config-conventional": "^19.6.0",
    "husky": "^9.1.7"
  }
}
```

- [ ] **Step 2 : `.gitignore`**

```gitignore
# Dependencies
node_modules/
.npm/

# Build output
dist/
dist-ssr/
*.tsbuildinfo

# Test & coverage
coverage/
.vitest/
.vite/

# Logs
*.log
npm-debug.log*

# IDE & OS
.idea/
.vscode/
.DS_Store

# Tooling
.worktrees/
.superpowers/
```

- [ ] **Step 3 : `.gitattributes`**

Repris d'InkPoint, et pour la même raison — la tâche 18 hache les **octets** de `sim/**` :

```gitattributes
# `sim/scripts/sim-source-hash.ts` hache les octets bruts de `sim/**` pour
# produire `SIM_VERSION` : un checkout Windows avec `core.autocrlf=true`
# convertirait chaque fin de ligne LF en CRLF, changeant l'empreinte sans
# changer une seule ligne de comportement — et une CI qui tourne sous Linux ne
# peut structurellement pas voir cette divergence, puisqu'elle ne checkoute
# jamais en CRLF. Fixer la fin de ligne ici, pour tout le monde, ferme le trou
# à la source plutôt que de compter sur la configuration locale de chacun.
sim/**/*.ts text eol=lf
```

- [ ] **Step 4 : `biome.json`**

Les deux blocs `overrides` sont la moitié « lint » de la frontière dure du §6.2. L'autre moitié est `sim/purity.test.ts` (tâche 17).

```json
{
  "$schema": "https://biomejs.dev/schemas/2.4.5/schema.json",
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true },
  "files": { "includes": ["front/src/**", "sim/**"] },
  "formatter": { "indentStyle": "space", "lineWidth": 100 },
  "javascript": {
    "formatter": { "semicolons": "asNeeded", "quoteStyle": "single" }
  },
  "linter": {
    "enabled": true,
    "rules": { "recommended": true }
  },
  "overrides": [
    {
      "includes": ["sim/**"],
      "linter": {
        "rules": {
          "style": {
            "noNonNullAssertion": "off",
            "noRestrictedImports": {
              "level": "error",
              "options": {
                "paths": {
                  "pixi.js": "sim/ doit rester pur : aucun import de rendu."
                },
                "patterns": [
                  {
                    "group": ["**/render/**", "**/ui/**", "**/app/**", "**/audio/**"],
                    "message": "sim/ ne connaît ni le rendu, ni l'UI, ni l'app, ni l'audio."
                  }
                ]
              }
            },
            "noRestrictedGlobals": {
              "level": "error",
              "options": {
                "deniedGlobals": {
                  "window": "sim/ ne touche pas au navigateur.",
                  "document": "sim/ ne touche pas au navigateur.",
                  "performance": "sim/ ne lit pas le temps réel.",
                  "localStorage": "sim/ ne persiste rien."
                }
              }
            }
          }
        }
      }
    },
    {
      "includes": ["sim/scripts/**"],
      "linter": {
        "rules": {
          "style": { "noRestrictedGlobals": "off" },
          "suspicious": { "noConsole": "off" }
        }
      }
    }
  ]
}
```

- [ ] **Step 5 : `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "skipLibCheck": true
  }
}
```

- [ ] **Step 6 : `front/package.json`**

Les scripts du dépôt vivent ici, comme dans InkPoint : `sim/` n'ayant pas de `package.json`, il n'a nulle part où les mettre.

```json
{
  "name": "dorok-front",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "biome check src ../sim",
    "format": "biome check --write src ../sim",
    "typecheck": "tsc --noEmit",
    "version:sim": "tsx ../sim/scripts/gen-version.ts",
    "golden": "tsx ../sim/scripts/gen-golden.ts",
    "play": "tsx ../sim/scripts/play.ts"
  },
  "dependencies": {
    "pixi.js": "^8.6.0"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.0.0",
    "@types/node": "^22.10.0",
    "tailwindcss": "^4.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.2",
    "vite": "^6.0.0",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 7 : `front/tsconfig.json`**

`include` couvre `../sim` : c'est ce qui fait typechecker la simulation sans lui donner de config à elle.

```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client", "node"],
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@sim/*": ["../sim/*"]
    }
  },
  "include": ["src", "../sim", "vite.config.ts", "vitest.config.ts"]
}
```

- [ ] **Step 8 : `front/vitest.config.ts`**

`root` remonte à la racine du dépôt pour que le glob `sim/**/*.test.ts` ait un sens.

```ts
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@sim': fileURLToPath(new URL('../sim', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    root: fileURLToPath(new URL('..', import.meta.url)),
    include: ['front/src/**/*.test.ts', 'sim/**/*.test.ts'],
    exclude: ['**/node_modules/**'],
  },
})
```

- [ ] **Step 9 : écrire un test provisoire pour prouver que le harnais ramasse `sim/`**

Créer `sim/grid.test.ts` :

```ts
import { describe, expect, it } from 'vitest'

describe('harnais', () => {
  it('exécute les tests de sim/', () => {
    expect(1 + 1).toBe(2)
  })
})
```

- [ ] **Step 10 : installer et vérifier**

```bash
npm install
cd front && npm test
```

Attendu : 1 test passe, et le chemin affiché est bien `sim/grid.test.ts`.

- [ ] **Step 11 : vérifier le lint et le typecheck**

`front/src/` n'existe pas encore — c'est la tâche 2 qui le crée — et Biome échoue sur un chemin absent. On ne lint donc que `../sim` à cette étape ; `npm run lint` dans son entier devient exerçable à partir de la tâche 2.

```bash
cd front && npx biome check ../sim && npm run typecheck
```

Attendu : les deux sortent en 0. Si Biome veut reformater, lancer `npx biome check --write ../sim` puis revérifier.

- [ ] **Step 12 : commit**

```bash
git add package.json package-lock.json biome.json tsconfig.base.json .gitignore .gitattributes front/ sim/
git commit -m "chore: initialise le workspace, Biome, TypeScript et Vitest"
```

---

## Tâche 2 : la coquille front

**Files:**
- Create: `front/index.html`, `front/vite.config.ts`, `front/src/main.ts`, `front/src/styles/main.css`
- Create: `assets/tiny-swords/` (déjà copié — vérifier qu'il est bien suivi par git)

**Interfaces:**
- Consumes: la tâche 1
- Produces: `npm run build` produit `front/dist/` ; une page noire avec un canvas Pixi plein écran s'affiche en `npm run dev`.

- [ ] **Step 1 : `front/vite.config.ts`**

```ts
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@sim': fileURLToPath(new URL('../sim', import.meta.url)),
    },
  },
  build: { target: 'es2022' },
})
```

- [ ] **Step 2 : `front/index.html`**

```html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>Dorok</title>
  </head>
  <body class="m-0 overflow-hidden bg-[#0d1117]">
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 3 : `front/src/styles/main.css`**

```css
@import 'tailwindcss';
```

- [ ] **Step 4 : `front/src/main.ts` — la coquille Pixi**

Le `scaleMode` et `roundPixels` sont posés **dès maintenant** : le §4.3 les exige, et les découvrir au lot 3 sur des contours flous coûte une demi-journée de doute.

```ts
import { Application, TextureSource } from 'pixi.js'
import './styles/main.css'

// §4.3 : échelle entière et filtrage au plus proche. Le pack Tiny Swords a des
// contours noirs épais — la moindre interpolation les fait baver, et on le voit.
TextureSource.defaultOptions.scaleMode = 'nearest'

async function boot(): Promise<void> {
  const app = new Application()
  await app.init({
    background: '#2e6f9e',
    resizeTo: window,
    roundPixels: true,
    antialias: false,
  })
  const host = document.querySelector('#app')
  if (host === null) {
    throw new Error("#app est absent de index.html")
  }
  host.appendChild(app.canvas)
}

void boot()
```

- [ ] **Step 5 : vérifier le build**

```bash
cd front && npm run build
```

Attendu : `tsc --noEmit` puis `vite build` sortent en 0, `front/dist/index.html` existe.

- [ ] **Step 6 : vérifier le dev server à l'œil**

```bash
cd front && npm run dev
```

Attendu : la page affiche un aplat bleu plein écran (le canvas Pixi), sans erreur en console. Couper avec `Ctrl-C`.

- [ ] **Step 7 : commit**

```bash
git add front/ assets/
git commit -m "chore: coquille Pixi et pack Tiny Swords"
```

---

## Tâche 3 : `sim/grid.ts` — la géométrie de la grille

**Files:**
- Create: `sim/grid.ts`
- Test: `sim/grid.test.ts` (remplace le test provisoire de la tâche 1)

**Interfaces:**
- Consumes: rien
- Produces:
  - `SIZE = 9`, `START: Cell = { x: 4, y: 4 }`
  - `interface Cell { readonly x: number; readonly y: number }`
  - `interface Vec { readonly dx: number; readonly dy: number }`
  - `DIRECTIONS: readonly Vec[]` — **l'ordre est normatif** (droite, gauche, bas, haut)
  - `inBounds(c: Cell): boolean`
  - `manhattan(a: Cell, b: Cell): number`
  - `sameCell(a: Cell, b: Cell): boolean`
  - `translate(c: Cell, v: Vec, times?: number): Cell`
  - `cellKey(c: Cell): number`
  - `neighbors(c: Cell): Cell[]` — voisins orthogonaux **dans le plateau**
  - `allCells(): Cell[]` — les 81 cases, dans l'ordre de lecture

- [ ] **Step 1 : écrire les tests qui échouent**

Remplacer entièrement `sim/grid.test.ts` :

```ts
import { describe, expect, it } from 'vitest'
import {
  allCells,
  cellKey,
  DIRECTIONS,
  inBounds,
  manhattan,
  neighbors,
  sameCell,
  SIZE,
  START,
  translate,
} from './grid'

describe('grid', () => {
  it('est un plateau 9 × 9 dont le départ est au centre', () => {
    expect(SIZE).toBe(9)
    expect(START).toEqual({ x: 4, y: 4 })
  })

  it('borne le plateau', () => {
    expect(inBounds({ x: 0, y: 0 })).toBe(true)
    expect(inBounds({ x: 8, y: 8 })).toBe(true)
    expect(inBounds({ x: -1, y: 4 })).toBe(false)
    expect(inBounds({ x: 9, y: 4 })).toBe(false)
    expect(inBounds({ x: 4, y: -1 })).toBe(false)
    expect(inBounds({ x: 4, y: 9 })).toBe(false)
  })

  it('mesure en distance de Manhattan, sans diagonale', () => {
    expect(manhattan({ x: 0, y: 0 }, { x: 0, y: 0 })).toBe(0)
    expect(manhattan({ x: 0, y: 0 }, { x: 3, y: 0 })).toBe(3)
    // Une diagonale « d'une case » coûte 2 : c'est tout le jeu.
    expect(manhattan({ x: 0, y: 0 }, { x: 1, y: 1 })).toBe(2)
    expect(manhattan({ x: 8, y: 8 }, { x: 0, y: 0 })).toBe(16)
  })

  it('compare des cases par valeur', () => {
    expect(sameCell({ x: 2, y: 3 }, { x: 2, y: 3 })).toBe(true)
    expect(sameCell({ x: 2, y: 3 }, { x: 3, y: 2 })).toBe(false)
  })

  it('translate le long d’un vecteur, une ou plusieurs fois', () => {
    expect(translate({ x: 4, y: 4 }, { dx: 1, dy: 0 })).toEqual({ x: 5, y: 4 })
    expect(translate({ x: 4, y: 4 }, { dx: 0, dy: -1 }, 2)).toEqual({ x: 4, y: 2 })
  })

  it('n’expose que les quatre directions orthogonales', () => {
    expect(DIRECTIONS).toHaveLength(4)
    for (const v of DIRECTIONS) {
      expect(Math.abs(v.dx) + Math.abs(v.dy)).toBe(1)
    }
  })

  it('donne une clé unique par case', () => {
    const keys = allCells().map(cellKey)
    expect(new Set(keys).size).toBe(81)
  })

  it('ne rend que les voisins qui sont sur le plateau', () => {
    expect(neighbors({ x: 4, y: 4 })).toHaveLength(4)
    expect(neighbors({ x: 0, y: 0 })).toHaveLength(2)
    expect(neighbors({ x: 8, y: 8 })).toHaveLength(2)
    expect(neighbors({ x: 0, y: 4 })).toHaveLength(3)
  })

  it('énumère les 81 cases dans l’ordre de lecture', () => {
    const cells = allCells()
    expect(cells).toHaveLength(81)
    expect(cells[0]).toEqual({ x: 0, y: 0 })
    expect(cells[80]).toEqual({ x: 8, y: 8 })
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/grid.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./grid"`.

- [ ] **Step 3 : écrire `sim/grid.ts`**

```ts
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
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/grid.test.ts
```

Attendu : 8 tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/grid.ts sim/grid.test.ts
git commit -m "feat(sim): géométrie de la grille 9x9 en distance de Manhattan"
```

---

## Tâche 4 : `sim/rng.ts` — un mulberry32 dont l'état se passe en argument

**Files:**
- Create: `sim/rng.ts`
- Test: `sim/rng.test.ts`

**Interfaces:**
- Consumes: rien
- Produces:
  - `interface Roll<T> { readonly value: T; readonly state: number }`
  - `rngNext(state: number): Roll<number>` — valeur dans `[0, 1)`
  - `rngInt(state: number, maxExclusive: number): Roll<number>`
  - `rngPick<T>(state: number, items: readonly T[]): Roll<T>` — lance si la liste est vide

**Pourquoi ce n'est pas le `createRng` d'InkPoint.** InkPoint enferme l'état dans une clôture. Ici, `rngState` vit **dans** `GameState` (§6.4), parce que c'est ce qui rend `structuredClone(state)` suffisant pour prévisualiser une action qui consomme du hasard (§5.4). Un générateur à clôture rendrait le clone menteur : deux états clonés partageraient la même clôture, et la prévisualisation avancerait le hasard de la vraie partie.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { rngInt, rngNext, rngPick } from './rng'

describe('rng', () => {
  it('produit des valeurs dans [0, 1)', () => {
    let state = 12345
    for (let i = 0; i < 1000; i += 1) {
      const roll = rngNext(state)
      expect(roll.value).toBeGreaterThanOrEqual(0)
      expect(roll.value).toBeLessThan(1)
      state = roll.state
    }
  })

  it('est déterministe : même état, même tirage', () => {
    expect(rngNext(42)).toEqual(rngNext(42))
    expect(rngInt(42, 100)).toEqual(rngInt(42, 100))
  })

  it('avance l’état à chaque tirage', () => {
    const first = rngNext(42)
    expect(first.state).not.toBe(42)
    expect(rngNext(first.state).value).not.toBe(first.value)
  })

  it('ne mémorise rien entre deux appels : l’état est la seule mémoire', () => {
    const a = rngNext(7)
    rngNext(999) // ne doit avoir aucun effet sur ce qui suit
    const b = rngNext(7)
    expect(b).toEqual(a)
  })

  it('tire des entiers dans [0, max)', () => {
    let state = 1
    const counts = new Array<number>(6).fill(0)
    for (let i = 0; i < 6000; i += 1) {
      const roll = rngInt(state, 6)
      expect(Number.isInteger(roll.value)).toBe(true)
      expect(roll.value).toBeGreaterThanOrEqual(0)
      expect(roll.value).toBeLessThan(6)
      counts[roll.value] = (counts[roll.value] ?? 0) + 1
      state = roll.state
    }
    // Pas un test de qualité statistique : juste la preuve qu'aucune face n'est
    // structurellement inatteignable.
    for (const c of counts) {
      expect(c).toBeGreaterThan(0)
    }
  })

  it('choisit dans une liste et refuse une liste vide', () => {
    const items = ['a', 'b', 'c'] as const
    const roll = rngPick(1234, items)
    expect(items).toContain(roll.value)
    expect(() => rngPick(1, [])).toThrow(/vide/)
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/rng.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./rng"`.

- [ ] **Step 3 : écrire `sim/rng.ts`**

```ts
/**
 * mulberry32, écrit en fonction **pure** : l'état entre en argument et ressort
 * avec la valeur. Il n'y a pas de générateur-objet dans ce jeu.
 *
 * C'est la condition du §5.4 : `rngState` vit dans `GameState`, donc
 * `structuredClone(state)` capture aussi le hasard, et prévisualiser une action
 * qui tire au sort n'avance pas le hasard de la partie réelle.
 */

export interface Roll<T> {
  readonly value: T
  readonly state: number
}

export function rngNext(state: number): Roll<number> {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next }
}

export function rngInt(state: number, maxExclusive: number): Roll<number> {
  const roll = rngNext(state)
  return { value: Math.floor(roll.value * maxExclusive), state: roll.state }
}

export function rngPick<T>(state: number, items: readonly T[]): Roll<T> {
  const roll = rngInt(state, items.length)
  const item = items[roll.value]
  if (item === undefined) {
    throw new Error('rngPick() sur une liste vide')
  }
  return { value: item, state: roll.state }
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/rng.test.ts
```

Attendu : 6 tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/rng.ts sim/rng.test.ts
git commit -m "feat(sim): mulberry32 pur, l'état passe en argument"
```

---

## Tâche 5 : `sim/data/arenas.ts` — les 8 dispositions et leurs contraintes

**Files:**
- Create: `sim/data/arenas.ts`
- Test: `sim/data/arenas.test.ts`

**Interfaces:**
- Consumes: `sim/grid.ts`
- Produces:
  - `interface Arena { readonly name: string; readonly obstacles: readonly Cell[] }`
  - `ARENAS: readonly Arena[]` — 8 dispositions
  - `arenaIndexForLevel(seed: number, level: number): number`
  - `arenaForLevel(seed: number, level: number): Arena`

**Pourquoi elles sont écrites à la main.** Un générateur produirait tôt ou tard une carte injouable ou une carte sans intérêt, et les deux défauts sont invisibles en test (§3.1). Les huit dispositions ci-dessous ont été vérifiées contre les quatre contraintes avant d'entrer dans ce plan ; le test de la tâche les revérifie à chaque commit, ce qui protège la neuvième que quelqu'un ajoutera un jour.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { allCells, type Cell, cellKey, DIRECTIONS, inBounds, manhattan, START, translate } from '../grid'
import { ARENAS, arenaForLevel, arenaIndexForLevel } from './arenas'

function blockedSet(obstacles: readonly Cell[]): Set<number> {
  return new Set(obstacles.map(cellKey))
}

function freeCells(obstacles: readonly Cell[]): Cell[] {
  const blocked = blockedSet(obstacles)
  return allCells().filter((c) => !blocked.has(cellKey(c)))
}

function isFree(obstacles: readonly Cell[], c: Cell): boolean {
  return inBounds(c) && !blockedSet(obstacles).has(cellKey(c))
}

describe('arenas', () => {
  it('en fournit au moins huit', () => {
    expect(ARENAS.length).toBeGreaterThanOrEqual(8)
  })

  it('leur donne des noms distincts', () => {
    expect(new Set(ARENAS.map((a) => a.name)).size).toBe(ARENAS.length)
  })

  it.each(ARENAS)('$name — 4 à 8 obstacles, tous sur le plateau et distincts', (arena) => {
    expect(arena.obstacles.length).toBeGreaterThanOrEqual(4)
    expect(arena.obstacles.length).toBeLessThanOrEqual(8)
    for (const o of arena.obstacles) {
      expect(inBounds(o)).toBe(true)
    }
    expect(new Set(arena.obstacles.map(cellKey)).size).toBe(arena.obstacles.length)
  })

  it.each(ARENAS)('$name — aucun obstacle à distance ≤ 2 du départ', (arena) => {
    const tooClose = arena.obstacles.filter((o) => manhattan(o, START) <= 2)
    expect(tooClose).toEqual([])
  })

  it.each(ARENAS)('$name — les cases libres forment une seule région en 4-connexité', (arena) => {
    const free = freeCells(arena.obstacles)
    const seen = new Set([cellKey(START)])
    const stack: Cell[] = [START]
    while (stack.length > 0) {
      const c = stack.pop()
      if (c === undefined) break
      for (const v of DIRECTIONS) {
        const n = translate(c, v)
        if (isFree(arena.obstacles, n) && !seen.has(cellKey(n))) {
          seen.add(cellKey(n))
          stack.push(n)
        }
      }
    }
    expect(seen.size).toBe(free.length)
  })

  it.each(ARENAS)('$name — aucune case libre n’a ses 4 voisins bloqués', (arena) => {
    const trapped = freeCells(arena.obstacles).filter((c) =>
      DIRECTIONS.every((v) => !isFree(arena.obstacles, translate(c, v))),
    )
    expect(trapped).toEqual([])
  })

  it.each(ARENAS)('$name — au moins 12 cases libres à distance 3 à 5 du centre', (arena) => {
    const spawnable = freeCells(arena.obstacles).filter((c) => {
      const d = manhattan(c, START)
      return d >= 3 && d <= 5
    })
    expect(spawnable.length).toBeGreaterThanOrEqual(12)
  })

  it('parcourt les dispositions dans l’ordre, puis recycle', () => {
    const seed = 0
    const indices = Array.from({ length: ARENAS.length + 2 }, (_, i) =>
      arenaIndexForLevel(seed, i + 1),
    )
    expect(indices.slice(0, ARENAS.length)).toEqual(ARENAS.map((_, i) => i))
    expect(indices[ARENAS.length]).toBe(0)
  })

  it('décale le point de départ du parcours selon la graine', () => {
    expect(arenaIndexForLevel(3, 1)).toBe(3 % ARENAS.length)
    expect(arenaIndexForLevel(3, 2)).toBe(4 % ARENAS.length)
  })

  it('rend toujours une arène, quel que soit le niveau', () => {
    for (const level of [1, 2, 8, 9, 40]) {
      expect(arenaForLevel(7, level).obstacles.length).toBeGreaterThan(0)
    }
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/data/arenas.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./arenas"`.

- [ ] **Step 3 : écrire `sim/data/arenas.ts`**

Les dispositions sont saisies en ASCII et converties une fois au chargement : c'est la seule forme dans laquelle un humain peut relire une carte et voir ce qu'elle fait. `.` est libre, `#` est un obstacle, la ligne d'indice `y` porte les `x` de gauche à droite.

```ts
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
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/data/arenas.test.ts
```

Attendu : tous passent — 5 contraintes × 8 arènes, plus les 5 tests de sélection.

- [ ] **Step 5 : commit**

```bash
git add sim/data/arenas.ts sim/data/arenas.test.ts
git commit -m "feat(sim): huit dispositions d'obstacles et leurs contraintes"
```

---

## Tâche 6 : `sim/data/enemies.ts` et `sim/data/difficulty.ts` — les nombres

**Files:**
- Create: `sim/data/enemies.ts`, `sim/data/difficulty.ts`
- Test: `sim/data/difficulty.test.ts`

**Interfaces:**
- Consumes: rien
- Produces (`enemies.ts`) :
  - `type EnemyKind = 'goblin'`
  - `interface EnemyStats { readonly kind: EnemyKind; readonly label: string }`
  - `ENEMY_KINDS: Readonly<Record<EnemyKind, EnemyStats>>`
  - `DEFAULT_KIND: EnemyKind`
- Produces (`difficulty.ts`) :
  - `MAX_WAVES = 5`, `MAX_ENEMIES_PER_WAVE = 10`, `REINFORCEMENT_PERIOD = 6`
  - `LEAP_COOLDOWN = 3`, `VORTEX_COOLDOWN = 3`
  - `LEAP_DISTANCE = 2`, `VORTEX_AIM_RANGE = 3`, `VORTEX_EFFECT_RADIUS = 2`
  - `SPAWN_MIN_DISTANCE = 3`, `SPAWN_MAX_DISTANCE = 5`
  - `ARDEUR_MAX = 9`
  - `wavesInLevel(level: number): number`
  - `enemiesInWave(level: number, wave: number): number`
  - `parForWave(enemyCount: number): number`

**C'est le fichier du lot 10.** Ces valeurs sont des hypothèses calibrées au prototype (§3.10), destinées à être révisées en playtest. Aucun système ne doit changer quand elles changent — c'est pourquoi elles sont ici et nulle part ailleurs.

- [ ] **Step 1 : écrire les tests qui échouent**

Le tableau du §3.7 devient un test, ligne par ligne : c'est la table qu'on relira quand un réglage cassera silencieusement l'équilibre.

```ts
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
    for (let wave = 1; wave <= MAX_WAVES; wave += 1) {
      expect(enemiesInWave(12, wave)).toBe(MAX_ENEMIES_PER_WAVE)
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
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/data/difficulty.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./difficulty"`.

- [ ] **Step 3 : écrire `sim/data/enemies.ts`**

```ts
/**
 * Un seul type de gobelin en v1 (§3.4). Le champ `kind` existe dès le premier
 * jour pour que la v3 en ajoute un **par les données**, sans toucher un système.
 */

export type EnemyKind = 'goblin'

export interface EnemyStats {
  readonly kind: EnemyKind
  /** Clé i18n, pas un texte affichable : `sim/` ne connaît aucune langue. */
  readonly label: string
}

export const ENEMY_KINDS: Readonly<Record<EnemyKind, EnemyStats>> = {
  goblin: { kind: 'goblin', label: 'enemy.goblin' },
}

export const DEFAULT_KIND: EnemyKind = 'goblin'
```

- [ ] **Step 4 : écrire `sim/data/difficulty.ts`**

```ts
/**
 * Tous les nombres qui décident de la difficulté, et rien d'autre.
 *
 * **Ce sont des hypothèses.** Elles ont été calibrées sur le prototype du §3.10 —
 * qui a montré qu'un par trop lâche transforme le jeu en promenade sans fin, et
 * qu'un par trop serré interdit de franchir la première vague. Le lot 10 les
 * révisera en playtest ; aucun système ne doit changer ce jour-là.
 */

export const MAX_WAVES = 5
export const MAX_ENEMIES_PER_WAVE = 10

/** Un renfort tous les six tours passé le par (§3.7). */
export const REINFORCEMENT_PERIOD = 6

export const LEAP_COOLDOWN = 3
export const VORTEX_COOLDOWN = 3

/** Le Bond franchit exactement deux cases en ligne droite (§3.3). */
export const LEAP_DISTANCE = 2
/** La cible d'une aspiration est à ≤ 3 du joueur ; l'effet porte à ≤ 2 d'elle. */
export const VORTEX_AIM_RANGE = 3
export const VORTEX_EFFECT_RADIUS = 2

/** Une braise se pose entre 3 et 5 cases du joueur (§3.4). */
export const SPAWN_MIN_DISTANCE = 3
export const SPAWN_MAX_DISTANCE = 5

export const ARDEUR_MAX = 9

export function wavesInLevel(level: number): number {
  return Math.min(2 + Math.floor((level - 1) / 2), MAX_WAVES)
}

export function enemiesInWave(level: number, wave: number): number {
  return Math.min(1 + Math.floor(level / 2) + wave, MAX_ENEMIES_PER_WAVE)
}

/**
 * Le par est ce qui fait exister le jeu (§3.10) : rester dessous rapporte
 * 10 points par tour économisé, le dépasser fait grossir la vague indéfiniment.
 * Sans lui, un joueur peut tourner en rond pour toujours sans jamais engager.
 */
export function parForWave(enemyCount: number): number {
  return 4 * enemyCount + 6
}
```

- [ ] **Step 5 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/data/difficulty.test.ts
```

Attendu : tous passent.

- [ ] **Step 6 : commit**

```bash
git add sim/data/enemies.ts sim/data/difficulty.ts sim/data/difficulty.test.ts
git commit -m "feat(sim): formules de difficulté et type de gobelin"
```

---

## Tâche 7 : `sim/state.ts` — l'état et l'occupation des cases

**Files:**
- Create: `sim/state.ts`
- Test: `sim/state.test.ts`

**Interfaces:**
- Consumes: `sim/grid.ts`, `sim/data/arenas.ts`, `sim/data/enemies.ts`
- Produces:
  - `interface Enemy { id: number; kind: EnemyKind; cell: Cell; bias: 0 | 1 }`
  - `interface Ember { id: number; cell: Cell; bias: 0 | 1 }`
  - `interface GameState` — exactement les champs du §6.4
  - `type Occupant = 'outside' | 'obstacle' | 'enemy' | 'ember' | 'player' | 'free'`
  - `occupantAt(state: GameState, c: Cell): Occupant`
  - `isFree(state: GameState, c: Cell): boolean` — vrai seulement pour `'free'`
  - `enemyAt(state: GameState, c: Cell): Enemy | undefined`
  - `createGame(seed: number): GameState` — état d'avant la première vague, `wave: 0`

**Deux points qui décident du reste du plan.**

**L'ordre des tests dans `occupantAt` est normatif : `enemy` avant `player`.** À l'étape 5 d'un tour, un gobelin peut entrer sur la case du joueur — c'est la défaite (§3.2 étape 6), donc c'est une destination légale. Si `occupantAt` répondait `'player'` en priorité, la case resterait franchissable et **un second gobelin y entrerait dans la même boucle**, cassant l'invariant « deux gobelins ne partagent jamais une case ». En testant `enemy` d'abord, le premier arrivant referme la case derrière lui.

**`bias` est porté par la braise, pas par le gobelin qui en éclôt.** Le §3.4 dit qu'il est tiré « une fois par la graine à l'apparition » — et l'apparition, c'est la pose de la braise. L'éclosion recopie l'`id` et le `bias` : c'est ce qui permet aux événements `ember` et `hatch` de désigner la même entité.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { arenaForLevel } from './data/arenas'
import { DEFAULT_KIND } from './data/enemies'
import { START } from './grid'
import { createGame, enemyAt, isFree, occupantAt } from './state'

describe('createGame', () => {
  it('démarre au niveau 1, avant la première vague, joueur au centre', () => {
    const state = createGame(42)
    expect(state.level).toBe(1)
    expect(state.wave).toBe(0)
    expect(state.turn).toBe(0)
    expect(state.turnInWave).toBe(0)
    expect(state.player).toEqual(START)
    expect(state.enemies).toEqual([])
    expect(state.embers).toEqual([])
    expect(state.over).toBe(false)
  })

  it('part sans score, sans Ardeur et sans cooldown', () => {
    const state = createGame(42)
    expect(state.score).toBe(0)
    expect(state.ardeur).toBe(0)
    expect(state.cooldowns).toEqual({ leap: 0, vortex: 0 })
    expect(state.stats).toEqual({ kills: 0, bestArdeur: 0, reinforcements: 0 })
  })

  it('charge l’arène du niveau 1 pour cette graine', () => {
    const state = createGame(42)
    expect(state.obstacles).toEqual(arenaForLevel(42, 1).obstacles)
  })

  it('sème le rngState avec la graine', () => {
    expect(createGame(42).rngState).toBe(42)
    // Une graine négative doit rester un entier non signé exploitable.
    expect(createGame(-1).rngState).toBe(0xffffffff)
  })

  it('est reproductible : même graine, même état', () => {
    expect(createGame(7)).toEqual(createGame(7))
  })
})

describe('occupantAt', () => {
  it('reconnaît le hors-plateau', () => {
    const state = createGame(42)
    expect(occupantAt(state, { x: -1, y: 4 })).toBe('outside')
    expect(occupantAt(state, { x: 9, y: 4 })).toBe('outside')
  })

  it('reconnaît un obstacle', () => {
    const state = createGame(42)
    const obstacle = state.obstacles[0]
    expect(obstacle).toBeDefined()
    if (obstacle !== undefined) {
      expect(occupantAt(state, obstacle)).toBe('obstacle')
    }
  })

  it('reconnaît le joueur, un gobelin et une braise', () => {
    const state = createGame(42)
    // On vide les obstacles : ce test porte sur l'aiguillage d'`occupantAt`, pas
    // sur la disposition que la graine 42 tire. Les laisser en place ferait
    // dépendre le test de l'arène — et (0,0) comme (8,8) sont justement des
    // obstacles dans « la diagonale », celle que cette graine charge.
    state.obstacles = []
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 0, y: 0 }, bias: 0 })
    state.embers.push({ id: 2, cell: { x: 8, y: 8 }, bias: 1 })
    expect(occupantAt(state, START)).toBe('player')
    expect(occupantAt(state, { x: 0, y: 0 })).toBe('enemy')
    expect(occupantAt(state, { x: 8, y: 8 })).toBe('ember')
  })

  it('répond `enemy` avant `player` quand les deux occupent la case', () => {
    // C'est la configuration de défaite : un gobelin vient d'entrer sur la case
    // du joueur. La case doit être vue comme prise, sans quoi un second gobelin
    // y entrerait dans la même boucle de l'étape 5.
    const state = createGame(42)
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: START, bias: 0 })
    expect(occupantAt(state, START)).toBe('enemy')
  })

  it('ne dit `free` que d’une case réellement vide', () => {
    const state = createGame(42)
    expect(isFree(state, START)).toBe(false)
    expect(isFree(state, { x: -1, y: 0 })).toBe(false)
    const empty = { x: 4, y: 3 }
    expect(occupantAt(state, empty)).toBe('free')
    expect(isFree(state, empty)).toBe(true)
  })
})

describe('enemyAt', () => {
  it('retrouve un gobelin par sa case, et rien sinon', () => {
    const state = createGame(42)
    state.enemies.push({ id: 5, kind: DEFAULT_KIND, cell: { x: 1, y: 1 }, bias: 0 })
    expect(enemyAt(state, { x: 1, y: 1 })?.id).toBe(5)
    expect(enemyAt(state, { x: 2, y: 1 })).toBeUndefined()
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/state.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./state"`.

- [ ] **Step 3 : écrire `sim/state.ts`**

```ts
/**
 * L'état de jeu et les questions qu'on lui pose sur l'occupation des cases.
 *
 * `GameState` est une structure de données **ordinaire** : pas de classe, pas
 * d'ECS, pas de référence croisée. C'est ce qui rend `structuredClone(state)`
 * suffisant pour prévisualiser exactement une action (§5.4) — la fonctionnalité
 * dont l'UI du lot 5 dépend entièrement.
 */
import { arenaForLevel, arenaIndexForLevel } from './data/arenas'
import type { EnemyKind } from './data/enemies'
import type { Cell } from './grid'
import { inBounds, sameCell, START } from './grid'

export interface Enemy {
  id: number
  kind: EnemyKind
  cell: Cell
  /** 0 = axe horizontal préféré, 1 = vertical. Tiré à l'apparition, jamais changé. */
  bias: 0 | 1
}

export interface Ember {
  id: number
  cell: Cell
  /** Porté dès la braise : l'éclosion le recopie tel quel sur le gobelin (§3.4). */
  bias: 0 | 1
}

export interface GameState {
  seed: number
  level: number
  wave: number
  /** Depuis le début de la partie. */
  turn: number
  turnInWave: number
  par: number
  score: number
  /** Borné à [0, ARDEUR_MAX]. */
  ardeur: number
  /** Index dans `ARENAS`. */
  arena: number
  /** Figé pour la durée du niveau. */
  obstacles: readonly Cell[]
  player: Cell
  cooldowns: { leap: number; vortex: number }
  /** Invariant : trié par `id` croissant. */
  enemies: Enemy[]
  embers: Ember[]
  nextId: number
  /**
   * L'état du RNG vit **dans** l'état, pas à côté : c'est ce qui rend un clone
   * exact, y compris pour une action qui consomme du hasard (§6.4).
   */
  rngState: number
  over: boolean
  stats: { kills: number; bestArdeur: number; reinforcements: number }
}

export type Occupant = 'outside' | 'obstacle' | 'enemy' | 'ember' | 'player' | 'free'

/**
 * **L'ordre des tests est normatif.** `enemy` passe avant `player` : à l'étape 5
 * d'un tour, un gobelin qui entre sur la case du joueur signe la défaite (§3.2
 * étape 6), et la case doit dès cet instant être vue comme prise — sans quoi un
 * second gobelin y entrerait dans la même boucle et deux gobelins partageraient
 * une case, ce qu'aucune règle n'autorise.
 */
export function occupantAt(state: GameState, c: Cell): Occupant {
  if (!inBounds(c)) {
    return 'outside'
  }
  if (state.obstacles.some((o) => sameCell(o, c))) {
    return 'obstacle'
  }
  if (state.enemies.some((e) => sameCell(e.cell, c))) {
    return 'enemy'
  }
  if (state.embers.some((b) => sameCell(b.cell, c))) {
    return 'ember'
  }
  if (sameCell(state.player, c)) {
    return 'player'
  }
  return 'free'
}

/** « Libre » au sens strict du §3.9 : ni bord, ni obstacle, ni braise, ni gobelin, ni joueur. */
export function isFree(state: GameState, c: Cell): boolean {
  return occupantAt(state, c) === 'free'
}

export function enemyAt(state: GameState, c: Cell): Enemy | undefined {
  return state.enemies.find((e) => sameCell(e.cell, c))
}

/**
 * L'état **d'avant la première vague** : `wave: 0`, plateau vide. C'est
 * `newGame` (apply.ts) qui appelle ensuite `beginWave`. Séparer les deux évite
 * un cycle d'import entre `state.ts` et `rules/waves.ts`, et donne aux tests de
 * règles un état nu sur lequel poser exactement la configuration qu'ils veulent.
 */
export function createGame(seed: number): GameState {
  const level = 1
  return {
    seed,
    level,
    wave: 0,
    turn: 0,
    turnInWave: 0,
    par: 0,
    score: 0,
    ardeur: 0,
    arena: arenaIndexForLevel(seed, level),
    obstacles: arenaForLevel(seed, level).obstacles,
    player: START,
    cooldowns: { leap: 0, vortex: 0 },
    enemies: [],
    embers: [],
    nextId: 1,
    rngState: seed >>> 0,
    over: false,
    stats: { kills: 0, bestArdeur: 0, reinforcements: 0 },
  }
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/state.test.ts
```

Attendu : tous passent.

- [ ] **Step 5 : commit**

```bash
git add sim/state.ts sim/state.test.ts
git commit -m "feat(sim): GameState et occupation des cases"
```

---

## Tâche 8 : `sim/events.ts` et `sim/action.ts` — le vocabulaire

**Files:**
- Create: `sim/events.ts`, `sim/action.ts`
- Test: `sim/action.test.ts`

**Interfaces:**
- Consumes: `sim/grid.ts`
- Produces (`events.ts`) : `type ScoreReason`, `type SimEvent` — l'union exacte du §6.3
- Produces (`action.ts`) :
  - `type Action = { t: 'step'; to: Cell } | { t: 'leap'; to: Cell } | { t: 'vortex'; target: Cell }`
  - `actionCell(a: Action): Cell`
  - `encodeAction(a: Action): number`
  - `decodeAction(n: number): Action`

**Pourquoi une action porte une case et pas une direction.** Le §5.1 exige que le jeu soit intégralement jouable à la souris *et* au clavier, et que les deux pilotent **une seule sélection**. Une case est le dénominateur commun : le clavier la calcule à partir d'une direction, la souris la lit sous le curseur. Et pour le rejeu, une case tient dans un entier — `kind × 81 + y × 9 + x` — donc une partie entière est quelques dizaines d'octets.

**Pourquoi `pull-blocked`, `no-spawn-room` et `blocked` existent.** Ce sont des **non-événements**. Sans eux, le rendu ne peut pas montrer qu'un gobelin **n'a pas** bougé — or c'est exactement l'information dont le joueur a besoin pour comprendre pourquoi son aspiration n'a rien donné (§6.3).

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { type Action, actionCell, decodeAction, encodeAction } from './action'
import { allCells } from './grid'

describe('encodage des actions', () => {
  const ACTIONS: Action[] = allCells().flatMap((cell) => [
    { t: 'step', to: cell },
    { t: 'leap', to: cell },
    { t: 'vortex', target: cell },
  ])

  it('fait l’aller-retour sur les 243 actions possibles', () => {
    for (const action of ACTIONS) {
      expect(decodeAction(encodeAction(action))).toEqual(action)
    }
  })

  it('n’attribue jamais le même entier à deux actions', () => {
    expect(new Set(ACTIONS.map(encodeAction)).size).toBe(ACTIONS.length)
  })

  it('tient dans un petit entier positif', () => {
    for (const action of ACTIONS) {
      const n = encodeAction(action)
      expect(Number.isInteger(n)).toBe(true)
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(3 * 81)
    }
  })

  it('refuse un entier hors domaine', () => {
    expect(() => decodeAction(-1)).toThrow(/invalide/)
    expect(() => decodeAction(3 * 81)).toThrow(/invalide/)
    expect(() => decodeAction(1.5)).toThrow(/invalide/)
  })

  it('donne la case visée quelle que soit la forme de l’action', () => {
    expect(actionCell({ t: 'step', to: { x: 1, y: 2 } })).toEqual({ x: 1, y: 2 })
    expect(actionCell({ t: 'leap', to: { x: 3, y: 4 } })).toEqual({ x: 3, y: 4 })
    expect(actionCell({ t: 'vortex', target: { x: 5, y: 6 } })).toEqual({ x: 5, y: 6 })
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/action.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./action"`.

- [ ] **Step 3 : écrire `sim/events.ts`**

```ts
/**
 * Ce que la simulation **raconte**. Le rendu (lots 3 à 5) transforme cette liste
 * en chronologie d'animation ; il ne lit jamais l'état en cours de route, ne
 * l'écrit jamais, et n'a aucun droit de décider quoi que ce soit (§6.3).
 *
 * Corollaire dont les tests se servent : une mort qui n'existe pas dans les
 * événements ne peut pas s'afficher — et le jeu reste entièrement jouable sans
 * rendu du tout.
 */
import type { Cell } from './grid'

export type ScoreReason = 'kill' | 'wave-clear' | 'level-clear'

export type SimEvent =
  | { t: 'player-move'; from: Cell; to: Cell; kind: 'step' | 'leap' | 'wait' }
  | { t: 'strike'; target: Cell }
  | { t: 'enemy-die'; id: number; at: Cell }
  | {
      t: 'shockwave'
      at: Cell
      pushed: { id: number; from: Cell; to: Cell }[]
      /** Les voisins qui n'ont pas bougé. Sans eux, le rendu ne peut pas le montrer. */
      blocked: number[]
    }
  | { t: 'vortex'; target: Cell }
  | { t: 'enemy-pull'; id: number; from: Cell; to: Cell }
  | { t: 'pull-blocked'; id: number; at: Cell }
  | { t: 'enemy-move'; id: number; from: Cell; to: Cell }
  | { t: 'ember'; id: number; at: Cell; reason: 'wave' | 'reinforcement' }
  /** Aucune case libre pour poser une braise. Doit se voir en test, pas disparaître. */
  | { t: 'no-spawn-room'; wanted: number }
  | { t: 'hatch'; id: number; at: Cell }
  | { t: 'ardeur'; from: number; to: number }
  | { t: 'score'; amount: number; at: Cell | null; reason: ScoreReason }
  | { t: 'wave-clear'; wave: number; turnsUsed: number; par: number }
  | { t: 'level-clear'; level: number }
  | { t: 'defeat'; at: Cell }
```

- [ ] **Step 4 : écrire `sim/action.ts`**

```ts
/**
 * Les trois actions du joueur, et leur encodage en un entier pour le rejeu.
 *
 * Une action porte une **case**, pas une direction : le §5.1 exige que clavier et
 * souris pilotent une seule sélection, et la case est leur dénominateur commun.
 */
import type { Cell } from './grid'
import { cellKey, SIZE } from './grid'

export type Action =
  | { readonly t: 'step'; readonly to: Cell }
  | { readonly t: 'leap'; readonly to: Cell }
  | { readonly t: 'vortex'; readonly target: Cell }

const KINDS = ['step', 'leap', 'vortex'] as const
const CELLS = SIZE * SIZE

export function actionCell(a: Action): Cell {
  return a.t === 'vortex' ? a.target : a.to
}

export function encodeAction(a: Action): number {
  return KINDS.indexOf(a.t) * CELLS + cellKey(actionCell(a))
}

export function decodeAction(n: number): Action {
  if (!Number.isInteger(n) || n < 0 || n >= KINDS.length * CELLS) {
    throw new Error(`action encodée invalide : ${n}`)
  }
  const kind = KINDS[Math.floor(n / CELLS)]
  const key = n % CELLS
  const cell: Cell = { x: key % SIZE, y: Math.floor(key / SIZE) }
  switch (kind) {
    case 'step':
      return { t: 'step', to: cell }
    case 'leap':
      return { t: 'leap', to: cell }
    case 'vortex':
      return { t: 'vortex', target: cell }
    default:
      throw new Error(`action encodée invalide : ${n}`)
  }
}
```

- [ ] **Step 5 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/action.test.ts
```

Attendu : 5 tests passent.

- [ ] **Step 6 : commit**

```bash
git add sim/events.ts sim/action.ts sim/action.test.ts
git commit -m "feat(sim): vocabulaire des événements et encodage des actions"
```

---

## Tâche 9 : `sim/rules/scoring.ts` — l'Ardeur et le score

**Files:**
- Create: `sim/rules/scoring.ts`
- Test: `sim/rules/scoring.test.ts`

**Interfaces:**
- Consumes: `sim/state.ts`, `sim/events.ts`, `sim/data/difficulty.ts`
- Produces:
  - `killScore(ardeur: number): number` — `10 × ardeur`
  - `waveClearScore(par: number, turnsUsed: number): number` — `max(0, 25 + 10 × (par − turnsUsed))`
  - `levelClearScore(level: number): number` — `100 × level`
  - `raiseArdeur(state: GameState, events: SimEvent[]): void`
  - `decayArdeur(state: GameState, events: SimEvent[]): void`
  - `award(state, amount, at: Cell | null, reason: ScoreReason, events): void`

**Où est tout l'écart entre deux joueurs.** Le premier gobelin d'une série vaut 10, le deuxième 20, le troisième 30 : cinq meurtres enchaînés valent 150, cinq meurtres espacés en valent 50. La décroissance à −1 par tour (et non une remise à zéro) laisse **un tour de manœuvre gratuit** entre deux meurtres — c'est exactement la marge qui rend l'aspiration jouable malgré le fait qu'elle ne tue personne (§3.6).

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { ARDEUR_MAX } from '../data/difficulty'
import type { SimEvent } from '../events'
import { createGame } from '../state'
import { award, decayArdeur, killScore, levelClearScore, raiseArdeur, waveClearScore } from './scoring'

describe('barème', () => {
  it('paie un meurtre 10 × Ardeur, calculée après l’incrément', () => {
    expect(killScore(1)).toBe(10)
    expect(killScore(2)).toBe(20)
    expect(killScore(9)).toBe(90)
  })

  it('fait valoir une série bien plus qu’une somme de meurtres isolés', () => {
    const serie = [1, 2, 3, 4, 5].reduce((sum, a) => sum + killScore(a), 0)
    const isoles = 5 * killScore(1)
    expect(serie).toBe(150)
    expect(isoles).toBe(50)
  })

  it('paie la rapidité sur une vague, sans jamais retirer de points', () => {
    expect(waveClearScore(14, 14)).toBe(25)
    expect(waveClearScore(14, 10)).toBe(65)
    expect(waveClearScore(14, 40)).toBe(0)
  })

  it('paie un niveau 100 × son numéro', () => {
    expect(levelClearScore(1)).toBe(100)
    expect(levelClearScore(7)).toBe(700)
  })
})

describe('Ardeur', () => {
  it('monte de 1 par meurtre et plafonne à 9', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    for (let i = 0; i < 12; i += 1) {
      raiseArdeur(state, events)
    }
    expect(state.ardeur).toBe(ARDEUR_MAX)
  })

  it('retient la meilleure Ardeur atteinte', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    raiseArdeur(state, events)
    raiseArdeur(state, events)
    decayArdeur(state, events)
    expect(state.ardeur).toBe(1)
    expect(state.stats.bestArdeur).toBe(2)
  })

  it('redescend de 1 par tour sans meurtre, avec plancher à 0', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    raiseArdeur(state, events)
    decayArdeur(state, events)
    decayArdeur(state, events)
    expect(state.ardeur).toBe(0)
  })

  it('laisse un tour de manœuvre gratuit entre deux meurtres', () => {
    // Un meurtre, un tour de repositionnement, un meurtre : la série tient.
    const state = createGame(1)
    const events: SimEvent[] = []
    raiseArdeur(state, events) // Ardeur 1
    raiseArdeur(state, events) // Ardeur 2
    decayArdeur(state, events) // le tour d'aspiration : Ardeur 1
    raiseArdeur(state, events) // Ardeur 2 — la série n'est pas repartie de zéro
    expect(state.ardeur).toBe(2)
  })

  it('émet un événement seulement quand la valeur change', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    decayArdeur(state, events) // déjà à 0 : rien à raconter
    expect(events).toEqual([])
    raiseArdeur(state, events)
    expect(events).toEqual([{ t: 'ardeur', from: 0, to: 1 }])
  })
})

describe('award', () => {
  it('ajoute au score et raconte pourquoi', () => {
    const state = createGame(1)
    const events: SimEvent[] = []
    award(state, 40, { x: 1, y: 2 }, 'kill', events)
    award(state, 100, null, 'level-clear', events)
    expect(state.score).toBe(140)
    expect(events).toEqual([
      { t: 'score', amount: 40, at: { x: 1, y: 2 }, reason: 'kill' },
      { t: 'score', amount: 100, at: null, reason: 'level-clear' },
    ])
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/rules/scoring.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./scoring"`.

- [ ] **Step 3 : écrire `sim/rules/scoring.ts`**

```ts
/**
 * L'Ardeur et le score — la seule ressource visible du jeu en dehors des
 * cooldowns, et elle est purement offensive.
 *
 * Tout l'écart entre deux joueurs est ici (§3.6) : le premier gobelin d'une série
 * vaut 10, le troisième en vaut 30. C'est ce qui donne à l'aspiration sa raison
 * d'être malgré le fait qu'elle ne tue personne — elle sert à ce que le prochain
 * gobelin soit là au bon moment.
 */
import { ARDEUR_MAX } from '../data/difficulty'
import type { ScoreReason, SimEvent } from '../events'
import type { Cell } from '../grid'
import type { GameState } from '../state'

export function killScore(ardeur: number): number {
  return 10 * ardeur
}

export function waveClearScore(par: number, turnsUsed: number): number {
  return Math.max(0, 25 + 10 * (par - turnsUsed))
}

export function levelClearScore(level: number): number {
  return 100 * level
}

export function raiseArdeur(state: GameState, events: SimEvent[]): void {
  const from = state.ardeur
  state.ardeur = Math.min(ARDEUR_MAX, from + 1)
  state.stats.bestArdeur = Math.max(state.stats.bestArdeur, state.ardeur)
  if (state.ardeur !== from) {
    events.push({ t: 'ardeur', from, to: state.ardeur })
  }
}

/**
 * −1, et non une remise à zéro. C'est délibéré : ça laisse **un tour de manœuvre
 * gratuit** entre deux meurtres — une aspiration, un repositionnement, un Bond
 * coûtent un point d'Ardeur, pas la série. C'est exactement la marge dont le jeu
 * a besoin pour que l'outil de placement reste jouable (§3.6).
 */
export function decayArdeur(state: GameState, events: SimEvent[]): void {
  const from = state.ardeur
  state.ardeur = Math.max(0, from - 1)
  if (state.ardeur !== from) {
    events.push({ t: 'ardeur', from, to: state.ardeur })
  }
}

export function award(
  state: GameState,
  amount: number,
  at: Cell | null,
  reason: ScoreReason,
  events: SimEvent[],
): void {
  state.score += amount
  events.push({ t: 'score', amount, at, reason })
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/rules/scoring.test.ts
```

Attendu : 10 tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/rules/scoring.ts sim/rules/scoring.test.ts
git commit -m "feat(sim): Ardeur et barème de score"
```

---

## Tâche 10 : `sim/rules/shockwave.ts` — l'onde de choc, et sa preuve

**Files:**
- Create: `sim/rules/shockwave.ts`
- Test: `sim/rules/shockwave.test.ts`

**Interfaces:**
- Consumes: `sim/state.ts`, `sim/grid.ts`, `sim/events.ts`
- Produces: `resolveShockwave(state: GameState, at: Cell, events: SimEvent[]): void`

**Ce que l'onde achète au joueur.** Les gobelins repoussés étaient à distance 2 de vous — voisins du mort, qui est lui-même adjacent à vous — et se retrouvent à distance 3. C'est **un tour de répit, sur jusqu'à trois gobelins à la fois**, et il est proportionnel à votre placement : plus vous avez groupé, plus l'onde nettoie (§3.5).

**Elle ne peut pas vous atteindre, et c'est tranché.** Toute case atteinte par une poussée est à distance 2 du mort ; le joueur est à distance 1 puisqu'il vient de frapper au contact. Le §10.1 a examiné les trois variantes qui rendraient l'onde dangereuse pour le joueur et les a toutes écartées. Le test exhaustif de cette tâche est la preuve, pas une illustration.

**Pourquoi l'ordre des poussés n'a pas d'influence sur le résultat.** Les sources sont à distance 1 du mort, les destinations à distance 2, et deux directions distinctes donnent deux destinations distinctes. Une destination n'est donc jamais la source ni la destination d'un autre poussé : les quatre résolutions sont indépendantes. L'ordre de `DIRECTIONS` ne fixe que l'ordre de la liste `pushed`, que le rendu anime.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import { allCells, type Cell, DIRECTIONS, inBounds, manhattan, translate } from '../grid'
import { createGame, type GameState } from '../state'
import { resolveShockwave } from './shockwave'

function bare(seed = 1): GameState {
  const state = createGame(seed)
  state.obstacles = []
  return state
}

function put(state: GameState, id: number, cell: Cell): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias: 0 })
}

function shockwaveOf(events: SimEvent[]) {
  const found = events.find((e) => e.t === 'shockwave')
  if (found === undefined || found.t !== 'shockwave') {
    throw new Error('aucun événement shockwave')
  }
  return found
}

describe('onde de choc', () => {
  it('repousse les quatre voisins d’une case, en s’éloignant du mort', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    const dead = { x: 4, y: 4 }
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 3, y: 4 })
    put(state, 3, { x: 4, y: 5 })
    put(state, 4, { x: 4, y: 3 })
    const events: SimEvent[] = []
    resolveShockwave(state, dead, events)

    expect(state.enemies.map((e) => e.cell)).toEqual([
      { x: 6, y: 4 },
      { x: 2, y: 4 },
      { x: 4, y: 6 },
      { x: 4, y: 2 },
    ])
    for (const e of state.enemies) {
      expect(manhattan(e.cell, dead)).toBe(2)
    }
  })

  it('ne touche pas un gobelin qui n’est pas voisin du mort', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    put(state, 1, { x: 6, y: 4 })
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 4, y: 4 }, events)
    expect(state.enemies[0]?.cell).toEqual({ x: 6, y: 4 })
    expect(shockwaveOf(events).pushed).toEqual([])
  })

  it('laisse sur place, vivant, un voisin bloqué par un obstacle', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    state.obstacles = [{ x: 6, y: 4 }]
    put(state, 1, { x: 5, y: 4 })
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 4, y: 4 }, events)
    expect(state.enemies).toHaveLength(1)
    expect(state.enemies[0]?.cell).toEqual({ x: 5, y: 4 })
    expect(shockwaveOf(events).blocked).toEqual([1])
    expect(shockwaveOf(events).pushed).toEqual([])
  })

  it('laisse sur place un voisin bloqué par le bord du plateau', () => {
    // Le gobelin doit être poussé VERS le bord, donc se tenir entre le mort et
    // lui : mort en (1,4), gobelin en (0,4), destination (−1,4) — hors plateau.
    const state = bare()
    state.player = { x: 4, y: 4 }
    put(state, 1, { x: 0, y: 4 })
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 1, y: 4 }, events)
    expect(state.enemies[0]?.cell).toEqual({ x: 0, y: 4 })
    expect(shockwaveOf(events).blocked).toEqual([1])
  })

  it('laisse sur place un voisin bloqué par un autre gobelin ou une braise', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 6, y: 4 })
    state.embers.push({ id: 3, cell: { x: 4, y: 2 }, bias: 0 })
    put(state, 4, { x: 4, y: 3 })
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 4, y: 4 }, events)
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 5, y: 4 })
    expect(state.enemies.find((e) => e.id === 4)?.cell).toEqual({ x: 4, y: 3 })
    expect(shockwaveOf(events).blocked).toEqual([1, 4])
  })

  it('ne se propage pas en chaîne : une seule passe sur les voisins immédiats', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 7, y: 4 }) // à distance 3 du mort : hors de portée
    const events: SimEvent[] = []
    resolveShockwave(state, { x: 4, y: 4 }, events)
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 6, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 7, y: 4 })
  })

  it('ne tue jamais personne', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    state.obstacles = [{ x: 6, y: 4 }]
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 3, y: 4 })
    const before = state.enemies.length
    resolveShockwave(state, { x: 4, y: 4 }, [])
    expect(state.enemies).toHaveLength(before)
  })

  it('émet toujours un shockwave, même quand il ne pousse rien', () => {
    const events: SimEvent[] = []
    resolveShockwave(bare(), { x: 4, y: 4 }, events)
    expect(shockwaveOf(events)).toEqual({
      t: 'shockwave',
      at: { x: 4, y: 4 },
      pushed: [],
      blocked: [],
    })
  })

  // La preuve du §3.5, pas une illustration : 81 cases × 4 directions.
  it('aucune poussée n’atteint jamais le joueur, sur les 324 configurations', () => {
    for (const dead of allCells()) {
      for (const v of DIRECTIONS) {
        const player = translate(dead, v)
        if (!inBounds(player)) {
          continue
        }
        const state = bare()
        state.player = player
        // Un gobelin sur chacun des quatre voisins du mort.
        DIRECTIONS.forEach((w, i) => {
          const cell = translate(dead, w)
          if (inBounds(cell) && manhattan(cell, player) > 0) {
            put(state, i + 1, cell)
          }
        })
        state.enemies.sort((a, b) => a.id - b.id)
        const events: SimEvent[] = []
        resolveShockwave(state, dead, events)
        for (const e of state.enemies) {
          expect(e.cell).not.toEqual(player)
        }
        for (const p of shockwaveOf(events).pushed) {
          expect(p.to).not.toEqual(player)
        }
      }
    }
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/rules/shockwave.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./shockwave"`.

- [ ] **Step 3 : écrire `sim/rules/shockwave.ts`**

```ts
/**
 * L'onde de choc : la mort d'un gobelin repousse ses quatre voisins orthogonaux
 * d'une case, en s'éloignant de lui (§3.5).
 *
 * Elle **ne se propage pas en chaîne** — une seule passe, sur les voisins
 * immédiats du mort et eux seuls — et elle **ne tue personne**. Un gobelin dont
 * la case d'arrivée est occupée par quoi que ce soit ne bouge pas : il n'est ni
 * blessé, ni étourdi.
 *
 * Elle **ne peut pas atteindre le joueur** : toute case atteinte est à distance 2
 * du mort, or le joueur est à distance 1 puisqu'il vient de frapper au contact.
 * Ce n'est pas une coïncidence à surveiller mais une décision (§10.1), et
 * `shockwave.test.ts` en fait la preuve exhaustive.
 */
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { DIRECTIONS, translate } from '../grid'
import { enemyAt, type GameState, isFree } from '../state'

export function resolveShockwave(state: GameState, at: Cell, events: SimEvent[]): void {
  const pushed: { id: number; from: Cell; to: Cell }[] = []
  const blocked: number[] = []

  // Les quatre résolutions sont indépendantes : les sources sont à distance 1 de
  // `at`, les destinations à distance 2, et deux directions distinctes donnent
  // deux destinations distinctes. Aucun poussé ne peut donc bloquer un autre, et
  // l'ordre de DIRECTIONS ne fixe que l'ordre d'animation.
  for (const v of DIRECTIONS) {
    const enemy = enemyAt(state, translate(at, v))
    if (enemy === undefined) {
      continue
    }
    const to = translate(at, v, 2)
    if (isFree(state, to)) {
      pushed.push({ id: enemy.id, from: enemy.cell, to })
      enemy.cell = to
    } else {
      blocked.push(enemy.id)
    }
  }

  // Émis même vide : le rendu doit pouvoir jouer l'anneau de poussière d'une
  // mort qui n'a repoussé personne.
  events.push({ t: 'shockwave', at, pushed, blocked })
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/rules/shockwave.test.ts
```

Attendu : 9 tests passent, dont la preuve exhaustive sur 324 configurations.

- [ ] **Step 5 : commit**

```bash
git add sim/rules/shockwave.ts sim/rules/shockwave.test.ts
git commit -m "feat(sim): onde de choc et preuve qu'elle n'atteint pas le joueur"
```

---

## Tâche 11 : `sim/rules/step.ts` — Pas, Frapper, Attendre

**Files:**
- Create: `sim/rules/step.ts`
- Test: `sim/rules/step.test.ts`

**Interfaces:**
- Consumes: `sim/state.ts`, `sim/grid.ts`, `sim/events.ts`, `sim/rules/scoring.ts`
- Produces:
  - `interface StepOutcome { readonly ok: boolean; readonly killedAt: Cell | null }`
  - `resolveStep(state: GameState, to: Cell, events: SimEvent[]): StepOutcome`

**Le joueur ne se déplace pas quand il frappe.** C'est ce qui rend le calcul de survie simple : après une attaque, la seule chose qui a changé autour de vous, c'est qu'un gobelin a disparu — vous ne vous êtes pas avancé dans les autres (§3.3).

**`resolveStep` ne déclenche pas l'onde de choc.** Elle renvoie `killedAt` et c'est `apply.ts` qui appelle `resolveShockwave` à l'étape 2 du tour. Chaque règle ignore où elle est appelée ; l'ordre du tour vit dans un seul fichier.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { createGame, type GameState } from '../state'
import { resolveStep } from './step'

function bare(seed = 1): GameState {
  const state = createGame(seed)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  return state
}

function put(state: GameState, id: number, cell: Cell): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias: 0 })
}

describe('Pas', () => {
  it('déplace le joueur sur une case libre adjacente', () => {
    const state = bare()
    const events: SimEvent[] = []
    const out = resolveStep(state, { x: 5, y: 4 }, events)
    expect(out).toEqual({ ok: true, killedAt: null })
    expect(state.player).toEqual({ x: 5, y: 4 })
    expect(events).toEqual([
      { t: 'player-move', from: { x: 4, y: 4 }, to: { x: 5, y: 4 }, kind: 'step' },
    ])
  })

  it('refuse une case à plus d’une case, ou en diagonale', () => {
    for (const to of [{ x: 6, y: 4 }, { x: 5, y: 5 }, { x: 4, y: 1 }]) {
      const state = bare()
      const out = resolveStep(state, to, [])
      expect(out.ok).toBe(false)
      expect(state.player).toEqual({ x: 4, y: 4 })
    }
  })

  it('refuse un obstacle, une braise et le hors-plateau', () => {
    const withObstacle = bare()
    withObstacle.obstacles = [{ x: 5, y: 4 }]
    expect(resolveStep(withObstacle, { x: 5, y: 4 }, []).ok).toBe(false)

    const withEmber = bare()
    withEmber.embers.push({ id: 1, cell: { x: 5, y: 4 }, bias: 0 })
    expect(resolveStep(withEmber, { x: 5, y: 4 }, []).ok).toBe(false)

    const atEdge = bare()
    atEdge.player = { x: 0, y: 4 }
    expect(resolveStep(atEdge, { x: -1, y: 4 }, []).ok).toBe(false)
  })

  it('n’émet aucun événement quand l’action est refusée', () => {
    const state = bare()
    state.obstacles = [{ x: 5, y: 4 }]
    const events: SimEvent[] = []
    resolveStep(state, { x: 5, y: 4 }, events)
    expect(events).toEqual([])
  })
})

describe('Attendre', () => {
  it('est un Pas de zéro case : légal, sans effet, sans coût', () => {
    const state = bare()
    const events: SimEvent[] = []
    const out = resolveStep(state, { x: 4, y: 4 }, events)
    expect(out).toEqual({ ok: true, killedAt: null })
    expect(state.player).toEqual({ x: 4, y: 4 })
    expect(events).toEqual([
      { t: 'player-move', from: { x: 4, y: 4 }, to: { x: 4, y: 4 }, kind: 'wait' },
    ])
  })
})

describe('Frapper', () => {
  it('tue un gobelin adjacent sans que le joueur bouge', () => {
    const state = bare()
    put(state, 7, { x: 5, y: 4 })
    const events: SimEvent[] = []
    const out = resolveStep(state, { x: 5, y: 4 }, events)
    expect(out).toEqual({ ok: true, killedAt: { x: 5, y: 4 } })
    expect(state.player).toEqual({ x: 4, y: 4 })
    expect(state.enemies).toEqual([])
  })

  it('raconte la frappe puis la mort, dans cet ordre', () => {
    const state = bare()
    put(state, 7, { x: 5, y: 4 })
    const events: SimEvent[] = []
    resolveStep(state, { x: 5, y: 4 }, events)
    expect(events.slice(0, 2)).toEqual([
      { t: 'strike', target: { x: 5, y: 4 } },
      { t: 'enemy-die', id: 7, at: { x: 5, y: 4 } },
    ])
  })

  it('monte l’Ardeur puis paie 10 × Ardeur, calculée après l’incrément', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    resolveStep(state, { x: 5, y: 4 }, [])
    expect(state.ardeur).toBe(1)
    expect(state.score).toBe(10)

    put(state, 2, { x: 3, y: 4 })
    resolveStep(state, { x: 3, y: 4 }, [])
    expect(state.ardeur).toBe(2)
    expect(state.score).toBe(30)
  })

  it('compte les meurtres', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    resolveStep(state, { x: 5, y: 4 }, [])
    expect(state.stats.kills).toBe(1)
  })

  it('laisse la liste des gobelins triée par id', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 3, y: 4 })
    put(state, 3, { x: 4, y: 5 })
    resolveStep(state, { x: 3, y: 4 }, [])
    expect(state.enemies.map((e) => e.id)).toEqual([1, 3])
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/rules/step.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./step"`.

- [ ] **Step 3 : écrire `sim/rules/step.ts`**

```ts
/**
 * Le Pas et la frappe au contact : **une seule action**, qui fait l'un ou l'autre
 * selon ce qu'il y a sur la case orthogonale visée (§3.3). Gratuite, sans
 * cooldown, toujours disponible.
 *
 * Le joueur **ne se déplace pas quand il frappe**. C'est ce qui rend le calcul de
 * survie simple : après une attaque, la seule chose qui a changé autour de vous,
 * c'est qu'un gobelin a disparu.
 *
 * L'onde de choc n'est **pas** déclenchée ici : `killedAt` remonte à `apply.ts`,
 * qui l'appelle à l'étape 2 du tour. Une règle ignore où elle est appelée.
 */
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { manhattan, sameCell } from '../grid'
import { enemyAt, type GameState, occupantAt } from '../state'
import { award, killScore, raiseArdeur } from './scoring'

export interface StepOutcome {
  readonly ok: boolean
  /** La case du gobelin tué, si l'action était une frappe. */
  readonly killedAt: Cell | null
}

const REFUSED: StepOutcome = { ok: false, killedAt: null }

export function resolveStep(state: GameState, to: Cell, events: SimEvent[]): StepOutcome {
  const from = state.player

  // Attendre : un Pas de zéro case (§3.3). Ça ne fait rien gagner — les gobelins
  // avancent quand même — mais ça évite qu'un joueur acculé soit forcé de se
  // jeter sur un gobelin, et ça décale la parité des poursuivants pour qu'ils
  // arrivent un par un plutôt qu'ensemble.
  if (sameCell(to, from)) {
    events.push({ t: 'player-move', from, to, kind: 'wait' })
    return { ok: true, killedAt: null }
  }

  if (manhattan(from, to) !== 1) {
    return REFUSED
  }

  switch (occupantAt(state, to)) {
    case 'free': {
      state.player = to
      events.push({ t: 'player-move', from, to, kind: 'step' })
      return { ok: true, killedAt: null }
    }
    case 'enemy': {
      const enemy = enemyAt(state, to)
      if (enemy === undefined) {
        return REFUSED
      }
      events.push({ t: 'strike', target: to })
      // `filter` plutôt que `splice` : l'invariant « trié par id » se conserve
      // sans y penser, et l'ancien tableau ne fuit vers aucun clone.
      state.enemies = state.enemies.filter((e) => e.id !== enemy.id)
      state.stats.kills += 1
      events.push({ t: 'enemy-die', id: enemy.id, at: to })
      raiseArdeur(state, events)
      award(state, killScore(state.ardeur), to, 'kill', events)
      return { ok: true, killedAt: to }
    }
    // Obstacle, braise, hors plateau — et `player`, qui ne peut pas survenir ici
    // puisque la case du joueur a déjà été traitée en « attendre ».
    default:
      return REFUSED
  }
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/rules/step.test.ts
```

Attendu : 10 tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/rules/step.ts sim/rules/step.test.ts
git commit -m "feat(sim): Pas, Frapper et Attendre"
```

---

## Tâche 12 : `sim/rules/leap.ts` — le Bond

**Files:**
- Create: `sim/rules/leap.ts`
- Test: `sim/rules/leap.test.ts`

**Interfaces:**
- Consumes: `sim/state.ts`, `sim/grid.ts`, `sim/events.ts`, `sim/data/difficulty.ts`
- Produces: `resolveLeap(state: GameState, to: Cell, events: SimEvent[]): boolean`

**C'est l'outil de rupture.** Quand deux gobelins ont refermé la nasse et qu'aucun Pas ne sort de la zone menacée, le Bond passe au-dessus. La case **survolée** peut contenir n'importe quoi ; seule la case d'arrivée doit être libre (§3.3).

**Le cooldown se pose à `LEAP_COOLDOWN + 1`.** Le décrément a lieu à l'étape 4 du **même** tour (§3.2) : poser 4 laisse 3 affiché à la fin du tour, puis 2, 1, 0 — l'action revient au tour *t+4*, et le nombre sur le bouton ne ment jamais.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { LEAP_COOLDOWN } from '../data/difficulty'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import { createGame, type GameState } from '../state'
import { resolveLeap } from './leap'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  return state
}

describe('Bond', () => {
  it('déplace le joueur de deux cases en ligne droite', () => {
    for (const to of [{ x: 6, y: 4 }, { x: 2, y: 4 }, { x: 4, y: 6 }, { x: 4, y: 2 }]) {
      const state = bare()
      expect(resolveLeap(state, to, [])).toBe(true)
      expect(state.player).toEqual(to)
    }
  })

  it('émet un player-move de genre leap', () => {
    const state = bare()
    const events: SimEvent[] = []
    resolveLeap(state, { x: 6, y: 4 }, events)
    expect(events).toEqual([
      { t: 'player-move', from: { x: 4, y: 4 }, to: { x: 6, y: 4 }, kind: 'leap' },
    ])
  })

  it('saute par-dessus un gobelin, un obstacle ou une braise', () => {
    const overEnemy = bare()
    overEnemy.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    expect(resolveLeap(overEnemy, { x: 6, y: 4 }, [])).toBe(true)
    expect(overEnemy.enemies).toHaveLength(1)

    const overObstacle = bare()
    overObstacle.obstacles = [{ x: 5, y: 4 }]
    expect(resolveLeap(overObstacle, { x: 6, y: 4 }, [])).toBe(true)

    const overEmber = bare()
    overEmber.embers.push({ id: 1, cell: { x: 5, y: 4 }, bias: 0 })
    expect(resolveLeap(overEmber, { x: 6, y: 4 }, [])).toBe(true)
  })

  it('ne frappe pas et ne provoque rien : il déplace, point', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    const events: SimEvent[] = []
    resolveLeap(state, { x: 6, y: 4 }, events)
    expect(state.enemies).toHaveLength(1)
    expect(state.ardeur).toBe(0)
    expect(state.score).toBe(0)
    expect(events.some((e) => e.t === 'strike' || e.t === 'enemy-die')).toBe(false)
  })

  it('refuse une arrivée occupée par un gobelin, un obstacle, une braise ou le bord', () => {
    const ontoEnemy = bare()
    ontoEnemy.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 6, y: 4 }, bias: 0 })
    expect(resolveLeap(ontoEnemy, { x: 6, y: 4 }, [])).toBe(false)

    const ontoObstacle = bare()
    ontoObstacle.obstacles = [{ x: 6, y: 4 }]
    expect(resolveLeap(ontoObstacle, { x: 6, y: 4 }, [])).toBe(false)

    const ontoEmber = bare()
    ontoEmber.embers.push({ id: 1, cell: { x: 6, y: 4 }, bias: 0 })
    expect(resolveLeap(ontoEmber, { x: 6, y: 4 }, [])).toBe(false)

    const offBoard = bare()
    offBoard.player = { x: 1, y: 4 }
    expect(resolveLeap(offBoard, { x: -1, y: 4 }, [])).toBe(false)
  })

  it('refuse une distance qui n’est pas deux en ligne droite', () => {
    for (const to of [{ x: 5, y: 4 }, { x: 7, y: 4 }, { x: 5, y: 5 }, { x: 6, y: 6 }, { x: 4, y: 4 }]) {
      expect(resolveLeap(bare(), to, [])).toBe(false)
    }
  })

  it('pose le cooldown à COOLDOWN + 1 pour survivre au décrément du même tour', () => {
    const state = bare()
    resolveLeap(state, { x: 6, y: 4 }, [])
    expect(state.cooldowns.leap).toBe(LEAP_COOLDOWN + 1)
  })

  it('est refusé tant que le cooldown court, sans rien émettre', () => {
    const state = bare()
    state.cooldowns.leap = 1
    const events: SimEvent[] = []
    expect(resolveLeap(state, { x: 6, y: 4 }, events)).toBe(false)
    expect(state.player).toEqual({ x: 4, y: 4 })
    expect(events).toEqual([])
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/rules/leap.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./leap"`.

- [ ] **Step 3 : écrire `sim/rules/leap.ts`**

```ts
/**
 * Le Bond : deux cases en ligne droite, cooldown 3 tours (§3.3).
 *
 * C'est l'outil de rupture. Quand deux gobelins ont refermé la nasse et qu'aucun
 * Pas ne sort de la zone menacée, le Bond passe au-dessus.
 *
 * La case **survolée** peut contenir n'importe quoi — on saute par-dessus. Le
 * Bond **ne frappe pas** et ne provoque rien : il déplace, point.
 */
import { LEAP_COOLDOWN, LEAP_DISTANCE } from '../data/difficulty'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { type GameState, isFree } from '../state'

export function resolveLeap(state: GameState, to: Cell, events: SimEvent[]): boolean {
  if (state.cooldowns.leap > 0) {
    return false
  }

  const from = state.player
  const dx = to.x - from.x
  const dy = to.y - from.y
  const straight =
    (Math.abs(dx) === LEAP_DISTANCE && dy === 0) || (Math.abs(dy) === LEAP_DISTANCE && dx === 0)
  if (!straight) {
    return false
  }

  // `isFree` couvre d'un coup le bord, l'obstacle, la braise, le gobelin et le
  // joueur — la définition de « bloqué » du §3.9, sans en réécrire la liste.
  if (!isFree(state, to)) {
    return false
  }

  state.player = to
  // +1 parce que le décrément a lieu à l'étape 4 du même tour (§3.2) : sans lui,
  // le nombre affiché sur le bouton mentirait d'une unité pendant tout le tour
  // où il compte le plus.
  state.cooldowns.leap = LEAP_COOLDOWN + 1
  events.push({ t: 'player-move', from, to, kind: 'leap' })
  return true
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/rules/leap.test.ts
```

Attendu : 8 tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/rules/leap.ts sim/rules/leap.test.ts
git commit -m "feat(sim): le Bond"
```

---

## Tâche 13 : `sim/rules/vortex.ts` — l'Aspiration, qui ne tue jamais

**Files:**
- Create: `sim/rules/vortex.ts`
- Test: `sim/rules/vortex.test.ts`

**Interfaces:**
- Consumes: `sim/state.ts`, `sim/grid.ts`, `sim/events.ts`, `sim/data/difficulty.ts`
- Produces: `resolveVortex(state: GameState, target: Cell, events: SimEvent[]): boolean`

**C'est une action de placement, et rien d'autre.** Une aspiration ne rapporte **jamais** de points directement. Elle en rapporte tous indirectement, parce qu'elle est le seul moyen de faire arriver les gobelins dans l'ordre et au rythme où l'on peut les tuer — et c'est le rythme, via l'Ardeur, qui fait le score (§3.3).

**Les plus proches sont tirés en premier.** Sans cet ordre, un gobelin lointain viendrait heurter une case que le gobelin proche allait libérer, et l'ordre de création des entités changerait le résultat. Le tri est : distance croissante à la cible, puis identifiant croissant.

**L'aspiration peut vous tuer.** Rien n'interdit de tirer un gobelin sur la case adjacente à la vôtre : il ne meurt pas, et à l'étape 5 du même tour il vous marche dessus. C'est une conséquence normale des règles — et le piège que le joueur ne verra jamais venir seul, d'où l'avertissement obligatoire du §5.4 que le lot 5 devra implémenter.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { VORTEX_COOLDOWN } from '../data/difficulty'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { manhattan } from '../grid'
import { createGame, type GameState } from '../state'
import { resolveVortex } from './vortex'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  return state
}

function put(state: GameState, id: number, cell: Cell, bias: 0 | 1 = 0): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias })
}

describe('portée de visée', () => {
  it('accepte une cible à 3 cases ou moins', () => {
    for (const target of [{ x: 4, y: 4 }, { x: 7, y: 4 }, { x: 5, y: 6 }]) {
      const state = bare()
      expect(resolveVortex(state, target, [])).toBe(true)
    }
  })

  it('refuse une cible à plus de 3 cases ou hors plateau', () => {
    expect(resolveVortex(bare(), { x: 8, y: 4 }, [])).toBe(false)
    expect(resolveVortex(bare(), { x: 6, y: 6 }, [])).toBe(false)
    const atEdge = bare()
    atEdge.player = { x: 0, y: 4 }
    expect(resolveVortex(atEdge, { x: -1, y: 4 }, [])).toBe(false)
  })

  it('est refusé tant que le cooldown court, sans rien émettre', () => {
    const state = bare()
    state.cooldowns.vortex = 1
    const events: SimEvent[] = []
    expect(resolveVortex(state, { x: 6, y: 4 }, events)).toBe(false)
    expect(events).toEqual([])
  })

  it('pose le cooldown à COOLDOWN + 1', () => {
    const state = bare()
    resolveVortex(state, { x: 6, y: 4 }, [])
    expect(state.cooldowns.vortex).toBe(VORTEX_COOLDOWN + 1)
  })

  it('reste une action valide même quand elle ne trouve personne à tirer', () => {
    const events: SimEvent[] = []
    expect(resolveVortex(bare(), { x: 6, y: 4 }, events)).toBe(true)
    expect(events).toEqual([{ t: 'vortex', target: { x: 6, y: 4 } }])
  })
})

describe('zone d’effet', () => {
  it('tire tout ce qui est à 2 cases ou moins de la cible', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    put(state, 1, { x: 8, y: 4 }) // distance 2 : concerné
    put(state, 2, { x: 6, y: 7 }) // distance 3 : hors zone
    resolveVortex(state, target, [])
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 7, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 6, y: 7 })
  })

  it('ignore un gobelin posé sur la case cible elle-même', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    put(state, 1, target)
    const events: SimEvent[] = []
    resolveVortex(state, target, events)
    expect(state.enemies[0]?.cell).toEqual(target)
    expect(events.some((e) => e.t === 'enemy-pull' || e.t === 'pull-blocked')).toBe(false)
  })

  it('rapproche d’exactement une case ceux qu’elle déplace', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    put(state, 1, { x: 8, y: 4 })
    put(state, 2, { x: 6, y: 2 })
    const before = state.enemies.map((e) => manhattan(e.cell, target))
    resolveVortex(state, target, [])
    const after = state.enemies.map((e) => manhattan(e.cell, target))
    expect(after).toEqual(before.map((d) => d - 1))
  })
})

describe('ordre de traction', () => {
  it('tire les plus proches en premier', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    // id 1 est le plus LOIN : si l'ordre suivait les id, il heurterait la case
    // que le plus proche n'a pas encore libérée.
    put(state, 1, { x: 8, y: 4 })
    put(state, 2, { x: 7, y: 4 })
    const events: SimEvent[] = []
    resolveVortex(state, target, events)
    const pulls = events.filter((e) => e.t === 'enemy-pull')
    expect(pulls.map((e) => (e.t === 'enemy-pull' ? e.id : 0))).toEqual([2, 1])
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 6, y: 4 })
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 7, y: 4 })
  })

  it('départage deux gobelins équidistants par identifiant croissant', () => {
    const state = bare()
    const target = { x: 6, y: 4 }
    put(state, 5, { x: 6, y: 2 })
    put(state, 3, { x: 6, y: 6 })
    const events: SimEvent[] = []
    resolveVortex(state, target, events)
    const pulls = events.filter((e) => e.t === 'enemy-pull')
    expect(pulls.map((e) => (e.t === 'enemy-pull' ? e.id : 0))).toEqual([3, 5])
  })
})

describe('direction de traction', () => {
  it('tire le long de l’axe quand le gobelin est aligné avec la cible', () => {
    const state = bare()
    state.player = { x: 0, y: 0 }
    put(state, 1, { x: 3, y: 1 })
    resolveVortex(state, { x: 1, y: 1 }, [])
    expect(state.enemies[0]?.cell).toEqual({ x: 2, y: 1 })
  })

  it('départage un écart égal par le bias du gobelin', () => {
    // Dans un losange de rayon 2, le seul cas où les deux écarts sont non nuls
    // est la diagonale exacte, |dx| = |dy| = 1 : à distance 2, les répartitions
    // possibles sont (2,0), (1,1) et (0,2). C'est donc le bias qui tranche pour
    // **toutes** les diagonales de la zone d'effet, et l'axe du plus grand écart
    // ne départage jamais que des cas où l'autre écart est nul.
    const horizontal = bare()
    horizontal.player = { x: 0, y: 0 }
    put(horizontal, 1, { x: 2, y: 2 }, 0)
    resolveVortex(horizontal, { x: 1, y: 1 }, [])
    expect(horizontal.enemies[0]?.cell).toEqual({ x: 1, y: 2 })

    const vertical = bare()
    vertical.player = { x: 0, y: 0 }
    put(vertical, 1, { x: 2, y: 2 }, 1)
    resolveVortex(vertical, { x: 1, y: 1 }, [])
    expect(vertical.enemies[0]?.cell).toEqual({ x: 2, y: 1 })
  })
})

describe('ce que l’aspiration ne fait jamais', () => {
  it('ne tue personne, même contre un obstacle', () => {
    const state = bare()
    state.obstacles = [{ x: 7, y: 4 }]
    put(state, 1, { x: 8, y: 4 })
    const events: SimEvent[] = []
    resolveVortex(state, { x: 6, y: 4 }, events)
    expect(state.enemies).toHaveLength(1)
    expect(state.enemies[0]?.cell).toEqual({ x: 8, y: 4 })
    expect(events).toContainEqual({ t: 'pull-blocked', id: 1, at: { x: 8, y: 4 } })
  })

  it('laisse sur place un gobelin bloqué par un autre gobelin', () => {
    const state = bare()
    // La cible est un obstacle : le premier tiré ne peut pas y entrer, il reste
    // en (7,4) — et bouche du même coup la destination du second.
    state.obstacles = [{ x: 6, y: 4 }]
    put(state, 1, { x: 7, y: 4 })
    put(state, 2, { x: 8, y: 4 })
    const events: SimEvent[] = []
    resolveVortex(state, { x: 6, y: 4 }, events)
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 7, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 8, y: 4 })
    expect(events).toContainEqual({ t: 'pull-blocked', id: 1, at: { x: 7, y: 4 } })
    expect(events).toContainEqual({ t: 'pull-blocked', id: 2, at: { x: 8, y: 4 } })
  })

  it('laisse sur place un gobelin bloqué par une braise', () => {
    const state = bare()
    state.embers.push({ id: 9, cell: { x: 7, y: 4 }, bias: 0 })
    put(state, 1, { x: 8, y: 4 })
    resolveVortex(state, { x: 6, y: 4 }, [])
    expect(state.enemies[0]?.cell).toEqual({ x: 8, y: 4 })
  })

  it('laisse sur place un gobelin bloqué par le joueur lui-même', () => {
    const state = bare()
    state.player = { x: 5, y: 4 }
    put(state, 1, { x: 6, y: 4 })
    resolveVortex(state, { x: 4, y: 4 }, [])
    expect(state.enemies[0]?.cell).toEqual({ x: 6, y: 4 })
  })

  it('ne rapporte jamais un point directement', () => {
    const state = bare()
    put(state, 1, { x: 8, y: 4 })
    resolveVortex(state, { x: 6, y: 4 }, [])
    expect(state.score).toBe(0)
    expect(state.ardeur).toBe(0)
    expect(state.stats.kills).toBe(0)
  })

  it('peut amener un gobelin au contact du joueur — et c’est normal', () => {
    const state = bare()
    put(state, 1, { x: 4, y: 2 })
    resolveVortex(state, { x: 4, y: 3 }, [])
    expect(manhattan(state.enemies[0]?.cell ?? { x: 0, y: 0 }, state.player)).toBe(1)
  })

  it('conserve l’invariant : la liste reste triée par id', () => {
    // Les identifiants sont volontairement à contre-courant de l'ordre de
    // traction (3 est tiré en premier, il est le plus proche) : c'est ce qui
    // rendrait visible un tri fait en place sur `state.enemies`.
    const state = bare()
    put(state, 1, { x: 8, y: 4 })
    put(state, 2, { x: 6, y: 6 })
    put(state, 3, { x: 7, y: 4 })
    resolveVortex(state, { x: 6, y: 4 }, [])
    expect(state.enemies.map((e) => e.id)).toEqual([1, 2, 3])
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/rules/vortex.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./vortex"`.

- [ ] **Step 3 : écrire `sim/rules/vortex.ts`**

```ts
/**
 * L'Aspiration : un vortex qui tire d'une case tout ce qui l'entoure, et **ne tue
 * jamais** (§3.3). Cible à ≤ 3 du joueur, effet à ≤ 2 de la cible — donc portée
 * maximale de 5, de quoi agir bien avant que la menace soit dangereuse.
 *
 * C'est une action de **placement**, et rien d'autre. Elle ne rapporte jamais un
 * point directement ; elle les rapporte tous indirectement, parce qu'elle est le
 * seul moyen de décider **qui arrive, et quand**. C'est la file d'attente que le
 * joueur organise, pas le combat.
 *
 * Elle **peut vous tuer** : rien n'interdit de tirer un gobelin sur la case
 * adjacente à la vôtre, et à l'étape 5 du même tour il vous marche dessus. D'où
 * l'avertissement obligatoire du §5.4, côté rendu.
 */
import { VORTEX_AIM_RANGE, VORTEX_COOLDOWN, VORTEX_EFFECT_RADIUS } from '../data/difficulty'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { inBounds, manhattan, sameCell } from '../grid'
import type { Enemy, GameState } from '../state'
import { isFree } from '../state'

export function resolveVortex(state: GameState, target: Cell, events: SimEvent[]): boolean {
  if (state.cooldowns.vortex > 0) {
    return false
  }
  if (!inBounds(target) || manhattan(state.player, target) > VORTEX_AIM_RANGE) {
    return false
  }

  state.cooldowns.vortex = VORTEX_COOLDOWN + 1
  events.push({ t: 'vortex', target })

  // Un gobelin **sur** la case cible n'est pas concerné : le vortex tire vers
  // lui-même, il n'a nulle part où aller.
  const pulled = state.enemies
    .filter((e) => !sameCell(e.cell, target) && manhattan(e.cell, target) <= VORTEX_EFFECT_RADIUS)
    // Les plus proches d'abord, à distance égale le plus petit identifiant.
    // Sans cet ordre, un gobelin lointain heurterait une case que le gobelin
    // proche allait libérer, et l'ordre de création des entités changerait le
    // résultat — c'est-à-dire que la même situation donnerait deux issues.
    .sort((a, b) => manhattan(a.cell, target) - manhattan(b.cell, target) || a.id - b.id)

  for (const enemy of pulled) {
    const to = pullDestination(enemy, target)
    // Occupée par quoi que ce soit — obstacle, autre gobelin, braise, le joueur,
    // hors plateau : il ne bouge pas. Il ne meurt pas, il n'est pas étourdi, il
    // ne se passe rien.
    if (isFree(state, to)) {
      const from = enemy.cell
      enemy.cell = to
      events.push({ t: 'enemy-pull', id: enemy.id, from, to })
    } else {
      events.push({ t: 'pull-blocked', id: enemy.id, at: enemy.cell })
    }
  }

  return true
}

/**
 * Une case en direction de la cible, sur l'axe où l'écart est le plus grand ; à
 * égalité, sur l'axe donné par le `bias` du gobelin (§3.3).
 *
 * Le cas « les deux écarts nuls » n'existe pas ici : il désignerait un gobelin
 * posé sur la cible, que l'appelant a déjà exclu.
 */
function pullDestination(enemy: Enemy, target: Cell): Cell {
  const dx = target.x - enemy.cell.x
  const dy = target.y - enemy.cell.y
  const horizontal =
    Math.abs(dx) > Math.abs(dy) || (Math.abs(dx) === Math.abs(dy) && enemy.bias === 0)
  return horizontal
    ? { x: enemy.cell.x + Math.sign(dx), y: enemy.cell.y }
    : { x: enemy.cell.x, y: enemy.cell.y + Math.sign(dy) }
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/rules/vortex.test.ts
```

Attendu : 16 tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/rules/vortex.ts sim/rules/vortex.test.ts
git commit -m "feat(sim): l'Aspiration, action de placement qui ne tue jamais"
```

---

## Tâche 14 : `sim/rules/enemies.ts` — le déplacement des gobelins

**Files:**
- Create: `sim/rules/enemies.ts`
- Test: `sim/rules/enemies.test.ts`

**Interfaces:**
- Consumes: `sim/state.ts`, `sim/grid.ts`, `sim/events.ts`
- Produces:
  - `enemyDestination(state: GameState, enemy: Enemy): Cell | null`
  - `moveEnemies(state: GameState, events: SimEvent[]): void`

**La case du joueur est une destination légale.** Le §3.4 énumère ce qui bloque un gobelin — bord, obstacle, gobelin, braise — et le joueur n'y figure pas : y entrer, c'est la défaite (§3.2 étape 6). C'est pour ça que `moveEnemies` n'utilise pas `isFree`, qui est plus strict.

**Un axe d'écart nul n'est pas un repli.** « Si un des deux écarts est nul, l'autre axe obligatoirement » (§3.4) : un axe où l'écart vaut zéro ne désigne aucune direction, il ne peut donc pas servir de seconde tentative. Un gobelin aligné avec le joueur et bloqué reste sur place.

**Pas de fonction « cases menacées » ici.** Le §5.4 exige que le surlignage permanent des menaces soit obtenu en rejouant l'étape 5 sur un clone après une action « attendre », et pas par un calcul parallèle. Le lot 5 fera `applyAction(structuredClone(state), { t: 'step', to: state.player })` et lira les événements `enemy-move`. Une seconde implémentation dériverait de celle-ci, et la dérive serait invisible.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { createGame, type GameState } from '../state'
import { enemyDestination, moveEnemies } from './enemies'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  return state
}

function put(state: GameState, id: number, cell: Cell, bias: 0 | 1 = 0): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias })
}

describe('choix de la case', () => {
  it('avance d’une case vers le joueur, sur l’axe du plus grand écart', () => {
    const state = bare()
    put(state, 1, { x: 8, y: 3 }) // dx = -4, dy = +1 → horizontal
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 7, y: 3 })
  })

  it('départage un écart égal par le bias', () => {
    const horizontal = bare()
    put(horizontal, 1, { x: 7, y: 7 }, 0)
    expect(enemyDestination(horizontal, horizontal.enemies[0]!)).toEqual({ x: 6, y: 7 })

    const vertical = bare()
    put(vertical, 1, { x: 7, y: 7 }, 1)
    expect(enemyDestination(vertical, vertical.enemies[0]!)).toEqual({ x: 7, y: 6 })
  })

  it('prend obligatoirement l’autre axe quand un écart est nul', () => {
    const state = bare()
    put(state, 1, { x: 4, y: 8 }, 0) // dx = 0 : le bias voudrait l'horizontal
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 4, y: 7 })
  })

  it('replie sur l’autre axe quand l’axe préféré est bloqué', () => {
    const state = bare()
    state.obstacles = [{ x: 7, y: 3 }]
    put(state, 1, { x: 8, y: 3 })
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 8, y: 4 })
  })

  it('reste sur place quand les deux axes sont bloqués', () => {
    const state = bare()
    state.obstacles = [{ x: 7, y: 3 }, { x: 8, y: 4 }]
    put(state, 1, { x: 8, y: 3 })
    expect(enemyDestination(state, state.enemies[0]!)).toBeNull()
  })

  it('reste sur place quand il est aligné et bloqué : un écart nul n’est pas un repli', () => {
    const state = bare()
    state.obstacles = [{ x: 4, y: 7 }]
    put(state, 1, { x: 4, y: 8 })
    expect(enemyDestination(state, state.enemies[0]!)).toBeNull()
  })

  it('est bloqué par un autre gobelin et par une braise', () => {
    const byEnemy = bare()
    put(byEnemy, 1, { x: 7, y: 4 })
    put(byEnemy, 2, { x: 8, y: 4 })
    expect(enemyDestination(byEnemy, byEnemy.enemies[1]!)).toBeNull()

    const byEmber = bare()
    byEmber.embers.push({ id: 9, cell: { x: 7, y: 4 }, bias: 0 })
    put(byEmber, 1, { x: 8, y: 4 })
    expect(enemyDestination(byEmber, byEmber.enemies[0]!)).toBeNull()
  })

  it('accepte la case du joueur comme destination : c’est la défaite', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 4, y: 4 })
  })

  it('replie sur l’autre axe quand l’axe préféré est bloqué, même contre le bord', () => {
    // Le nom compte ici : le bord du plateau ne peut **pas** bloquer un gobelin.
    // `Math.sign` ne le déplace jamais que vers l'intérieur, donc
    // `enemyDestination` ne produit structurellement aucune case hors plateau
    // tant que le joueur et le gobelin sont sur le plateau — ce qui est un
    // invariant. C'est une asymétrie voulue avec l'onde de choc et l'aspiration,
    // qui poussent de deux cases ou vers une cible arbitraire et peuvent donc
    // bel et bien buter contre le bord.
    const state = bare()
    state.player = { x: 0, y: 0 }
    state.obstacles = [{ x: 7, y: 8 }]
    put(state, 1, { x: 8, y: 8 })
    // dx = -8, dy = -8, bias 0 → horizontal vers (7,8), bloqué par l'obstacle ;
    // repli vertical vers (8,7).
    expect(enemyDestination(state, state.enemies[0]!)).toEqual({ x: 8, y: 7 })
  })
})

describe('moveEnemies', () => {
  it('joue dans l’ordre croissant des identifiants, donc d’ancienneté', () => {
    const state = bare()
    put(state, 1, { x: 7, y: 4 })
    put(state, 2, { x: 8, y: 4 })
    const events: SimEvent[] = []
    moveEnemies(state, events)
    // 1 libère (7,4) avant que 2 y arrive : les deux avancent.
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 6, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 7, y: 4 })
    expect(events.map((e) => (e.t === 'enemy-move' ? e.id : 0))).toEqual([1, 2])
  })

  it('n’émet rien pour un gobelin qui n’a pas bougé', () => {
    const state = bare()
    state.obstacles = [{ x: 4, y: 7 }]
    put(state, 1, { x: 4, y: 8 })
    const events: SimEvent[] = []
    moveEnemies(state, events)
    expect(events).toEqual([])
  })

  it('ne laisse jamais deux gobelins sur la même case, même à la défaite', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 6, y: 4 })
    moveEnemies(state, [])
    // 1 entre sur le joueur, 2 le suit sur (5,4) — pas sur la même case que 1.
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 4, y: 4 })
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 5, y: 4 })
    const cells = state.enemies.map((e) => `${e.cell.x},${e.cell.y}`)
    expect(new Set(cells).size).toBe(cells.length)
  })

  it('empêche un second gobelin d’entrer sur la case déjà prise par le premier', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 4, y: 5 })
    moveEnemies(state, [])
    expect(state.enemies.find((e) => e.id === 1)?.cell).toEqual({ x: 4, y: 4 })
    // 2 voulait (4,4) aussi : la case est prise, et son autre axe a un écart nul.
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 4, y: 5 })
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/rules/enemies.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./enemies"`.

- [ ] **Step 3 : écrire `sim/rules/enemies.ts`**

```ts
/**
 * Le déplacement des gobelins : une case vers le joueur, à l'étape 5 du tour,
 * **dans l'ordre croissant des identifiants** — donc d'ancienneté (§3.4).
 *
 * Toute la difficulté du jeu tient dans un corollaire : terminer son tour à
 * distance 1 d'un gobelin vivant, c'est mourir, sauf si le chemin lui est bloqué.
 * On ne joue pas contre les gobelins présents, on joue contre leur position au
 * tour suivant.
 *
 * Corollaire du corollaire, tout aussi important : avoir un gobelin adjacent au
 * **début** de son tour est une occasion, pas un danger. C'est quand ils sont
 * deux que ça devient mortel — on n'en tue qu'un par tour, et l'autre entre.
 */
import type { SimEvent } from '../events'
import type { Cell } from '../grid'
import { occupantAt } from '../state'
import type { Enemy, GameState } from '../state'

/**
 * Le joueur n'est **pas** un obstacle pour un gobelin : le §3.4 énumère ce qui
 * bloque — bord, obstacle, gobelin, braise — et n'y met pas le joueur. Entrer sur
 * sa case est la défaite, pas un mouvement illégal.
 */
function passableForEnemy(state: GameState, c: Cell): boolean {
  const occupant = occupantAt(state, c)
  return occupant === 'free' || occupant === 'player'
}

export function enemyDestination(state: GameState, enemy: Enemy): Cell | null {
  const dx = state.player.x - enemy.cell.x
  const dy = state.player.y - enemy.cell.y

  const horizontal: Cell = { x: enemy.cell.x + Math.sign(dx), y: enemy.cell.y }
  const vertical: Cell = { x: enemy.cell.x, y: enemy.cell.y + Math.sign(dy) }

  // `bias` est tiré une fois par la graine à l'apparition et ne change jamais.
  // Sans lui, tous les gobelins à distance égale en diagonale se comporteraient
  // identiquement et arriveraient en file indienne — plus facile *et* plus
  // artificiel.
  const preferHorizontal =
    Math.abs(dx) > Math.abs(dy) || (Math.abs(dx) === Math.abs(dy) && enemy.bias === 0)

  // Seuls les axes d'écart non nul sont candidats : un écart nul ne désigne
  // aucune direction, il ne peut donc pas servir de repli. Un gobelin aligné avec
  // le joueur et bloqué reste sur place.
  const candidates: Cell[] = []
  if (preferHorizontal) {
    if (dx !== 0) candidates.push(horizontal)
    if (dy !== 0) candidates.push(vertical)
  } else {
    if (dy !== 0) candidates.push(vertical)
    if (dx !== 0) candidates.push(horizontal)
  }

  for (const candidate of candidates) {
    if (passableForEnemy(state, candidate)) {
      return candidate
    }
  }
  return null
}

export function moveEnemies(state: GameState, events: SimEvent[]): void {
  // `state.enemies` est trié par id croissant (invariant du §6.4), donc l'itérer
  // dans l'ordre suffit. L'ordre est observable : un gobelin qui bouge libère sa
  // case pour celui qui le suit, et deux ordres différents donnent deux plateaux
  // différents.
  for (const enemy of state.enemies) {
    const to = enemyDestination(state, enemy)
    if (to === null) {
      continue
    }
    const from = enemy.cell
    enemy.cell = to
    events.push({ t: 'enemy-move', id: enemy.id, from, to })
  }
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/rules/enemies.test.ts
```

Attendu : 13 tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/rules/enemies.ts sim/rules/enemies.test.ts
git commit -m "feat(sim): déplacement des gobelins"
```

---

## Tâche 15 : `sim/rules/waves.ts` — braises, vagues, niveaux, par, renforts

**Files:**
- Create: `sim/rules/waves.ts`
- Test: `sim/rules/waves.test.ts`

**Interfaces:**
- Consumes: `sim/state.ts`, `sim/grid.ts`, `sim/rng.ts`, `sim/events.ts`, `sim/data/*`, `sim/rules/scoring.ts`
- Produces:
  - `spawnEmber(state: GameState, reason: 'wave' | 'reinforcement', events: SimEvent[]): boolean`
  - `beginWave(state: GameState, events: SimEvent[]): void`
  - `hatchEmbers(state: GameState, events: SimEvent[]): void`
  - `maybeReinforce(state: GameState, events: SimEvent[]): void`
  - `advanceIfCleared(state: GameState, events: SimEvent[]): void`

**Le par est ce qui fait exister le jeu.** Le §3.10 l'a mesuré : sans lui, le bot a passé 400 tours à franchir deux niveaux et n'est mort que dans trois parties sur huit — avec des vagues finies et des vitesses égales, le joueur n'est jamais obligé d'engager. Il tourne, les gobelins le suivent à distance 2, et rien ne se passe.

**L'apparition passe toujours par une braise.** Elle occupe la case pendant un tour : ni le joueur, ni un gobelin, ni une poussée, ni une aspiration ne peuvent l'y déloger, et une seconde braise ne peut s'y poser. Sans cela, un gobelin pourrait éclore sous un autre — ou sous le joueur.

- [ ] **Step 1 : écrire les tests qui échouent**

```ts
import { describe, expect, it } from 'vitest'
import { enemiesInWave, parForWave, REINFORCEMENT_PERIOD, wavesInLevel } from '../data/difficulty'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import { allCells, manhattan, sameCell, START } from '../grid'
import { createGame, type GameState } from '../state'
import { advanceIfCleared, beginWave, hatchEmbers, maybeReinforce, spawnEmber } from './waves'

function bare(seed = 1): GameState {
  const state = createGame(seed)
  state.obstacles = []
  return state
}

describe('spawnEmber', () => {
  it('pose une braise entre 3 et 5 cases du joueur, sur une case libre', () => {
    const state = bare()
    const events: SimEvent[] = []
    expect(spawnEmber(state, 'wave', events)).toBe(true)
    const ember = state.embers[0]
    expect(ember).toBeDefined()
    if (ember !== undefined) {
      const d = manhattan(ember.cell, state.player)
      expect(d).toBeGreaterThanOrEqual(3)
      expect(d).toBeLessThanOrEqual(5)
    }
    expect(events).toEqual([
      { t: 'ember', id: 1, at: state.embers[0]?.cell, reason: 'wave' },
    ])
  })

  it('consomme du hasard et fait avancer rngState', () => {
    const state = bare()
    const before = state.rngState
    spawnEmber(state, 'wave', [])
    expect(state.rngState).not.toBe(before)
  })

  it('est reproductible pour une même graine', () => {
    const a = bare(99)
    const b = bare(99)
    spawnEmber(a, 'wave', [])
    spawnEmber(b, 'wave', [])
    expect(a.embers).toEqual(b.embers)
    expect(a.rngState).toBe(b.rngState)
  })

  it('donne un bias de 0 ou 1, et un id unique croissant', () => {
    const state = bare()
    spawnEmber(state, 'wave', [])
    spawnEmber(state, 'wave', [])
    expect(state.embers.map((e) => e.id)).toEqual([1, 2])
    expect(state.nextId).toBe(3)
    for (const ember of state.embers) {
      expect([0, 1]).toContain(ember.bias)
    }
  })

  it('ne pose jamais deux braises sur la même case', () => {
    const state = bare()
    for (let i = 0; i < 12; i += 1) {
      spawnEmber(state, 'wave', [])
    }
    const cells = state.embers.map((e) => `${e.cell.x},${e.cell.y}`)
    expect(new Set(cells).size).toBe(cells.length)
  })

  it('élargit à « toute case libre à distance ≥ 3 » quand la couronne 3-5 est pleine', () => {
    const state = bare()
    // On bouche toute la couronne 3 à 5 avec des obstacles.
    state.obstacles = allCells().filter((c) => {
      const d = manhattan(c, state.player)
      return d >= 3 && d <= 5
    })
    const events: SimEvent[] = []
    expect(spawnEmber(state, 'wave', events)).toBe(true)
    const ember = state.embers[0]
    if (ember !== undefined) {
      expect(manhattan(ember.cell, state.player)).toBeGreaterThan(5)
    }
  })

  it('consigne no-spawn-room quand il ne reste aucune case, sans lancer', () => {
    const state = bare()
    state.obstacles = allCells().filter((c) => manhattan(c, state.player) >= 3)
    const events: SimEvent[] = []
    expect(spawnEmber(state, 'wave', events)).toBe(false)
    expect(events).toEqual([{ t: 'no-spawn-room', wanted: 1 }])
    expect(state.embers).toEqual([])
  })
})

describe('beginWave', () => {
  it('incrémente la vague, remet le compteur de tours et calcule le par', () => {
    const state = bare()
    beginWave(state, [])
    expect(state.wave).toBe(1)
    expect(state.turnInWave).toBe(0)
    expect(state.par).toBe(parForWave(enemiesInWave(1, 1)))
  })

  it('pose une braise par gobelin annoncé, et aucun gobelin', () => {
    const state = bare()
    beginWave(state, [])
    expect(state.embers).toHaveLength(enemiesInWave(1, 1))
    expect(state.enemies).toEqual([])
  })
})

describe('hatchEmbers', () => {
  it('transforme chaque braise en gobelin, au même endroit, avec le même id et le même bias', () => {
    const state = bare()
    state.embers.push({ id: 4, cell: { x: 1, y: 1 }, bias: 1 })
    const events: SimEvent[] = []
    hatchEmbers(state, events)
    expect(state.embers).toEqual([])
    expect(state.enemies).toEqual([
      { id: 4, kind: DEFAULT_KIND, cell: { x: 1, y: 1 }, bias: 1 },
    ])
    expect(events).toEqual([{ t: 'hatch', id: 4, at: { x: 1, y: 1 } }])
  })

  it('laisse la liste des gobelins triée par id', () => {
    const state = bare()
    state.enemies.push({ id: 5, kind: DEFAULT_KIND, cell: { x: 0, y: 0 }, bias: 0 })
    state.embers.push({ id: 2, cell: { x: 1, y: 1 }, bias: 0 })
    hatchEmbers(state, [])
    expect(state.enemies.map((e) => e.id)).toEqual([2, 5])
  })
})

describe('renforts', () => {
  it('ne renforce pas tant que le par n’est pas dépassé', () => {
    const state = bare()
    state.par = 10
    for (const turnInWave of [1, 9, 10]) {
      state.turnInWave = turnInWave
      const events: SimEvent[] = []
      maybeReinforce(state, events)
      expect(events).toEqual([])
    }
  })

  it('renforce tous les six tours passé le par', () => {
    const state = bare()
    state.par = 10
    const fired: number[] = []
    for (let turnInWave = 11; turnInWave <= 30; turnInWave += 1) {
      state.turnInWave = turnInWave
      const events: SimEvent[] = []
      maybeReinforce(state, events)
      if (events.some((e) => e.t === 'ember')) {
        fired.push(turnInWave)
      }
    }
    expect(fired).toEqual([16, 22, 28])
    expect(fired[1]! - fired[0]!).toBe(REINFORCEMENT_PERIOD)
  })

  it('compte les renforts déclenchés', () => {
    const state = bare()
    state.par = 10
    state.turnInWave = 16
    maybeReinforce(state, [])
    expect(state.stats.reinforcements).toBe(1)
  })
})

describe('advanceIfCleared', () => {
  it('ne fait rien tant qu’il reste un gobelin ou une braise', () => {
    const withEnemy = bare()
    withEnemy.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 0, y: 0 }, bias: 0 })
    const events: SimEvent[] = []
    advanceIfCleared(withEnemy, events)
    expect(events).toEqual([])

    const withEmber = bare()
    withEmber.embers.push({ id: 1, cell: { x: 0, y: 0 }, bias: 0 })
    advanceIfCleared(withEmber, events)
    expect(events).toEqual([])
  })

  it('paie la vague nettoyée et enchaîne sur la suivante', () => {
    const state = bare()
    state.wave = 1
    state.par = 14
    state.turnInWave = 10
    const events: SimEvent[] = []
    advanceIfCleared(state, events)
    expect(events).toContainEqual({ t: 'wave-clear', wave: 1, turnsUsed: 10, par: 14 })
    expect(state.score).toBe(25 + 10 * 4)
    expect(state.wave).toBe(2)
    expect(state.embers.length).toBe(enemiesInWave(1, 2))
    expect(state.level).toBe(1)
  })

  it('passe au niveau suivant après la dernière vague', () => {
    const state = bare()
    state.wave = wavesInLevel(1)
    state.par = 10
    state.turnInWave = 10
    state.player = { x: 0, y: 0 }
    state.cooldowns = { leap: 2, vortex: 3 }
    state.ardeur = 5
    const events: SimEvent[] = []
    advanceIfCleared(state, events)

    expect(events).toContainEqual({ t: 'level-clear', level: 1 })
    expect(state.level).toBe(2)
    expect(state.wave).toBe(1)
    expect(state.player).toEqual(START)
    expect(state.cooldowns).toEqual({ leap: 0, vortex: 0 })
    // L'Ardeur est le seul fil qui traverse un changement de niveau (§3.7).
    expect(state.ardeur).toBe(5)
  })

  it('replace le joueur au centre AVANT de poser les braises du niveau suivant', () => {
    // Deux transitions identiques depuis deux positions de départ opposées. Le
    // replacement ayant lieu en premier, les deux vagues sont tirées depuis le
    // centre et tombent donc exactement sur les mêmes cases. Si `beginWave`
    // était appelé avant le replacement, les braises dépendraient de la position
    // d'avant et les deux tirages différeraient — alors que l'assertion
    // `state.player === START` du test voisin passerait dans les deux ordres,
    // puisque le replacement est une simple affectation qui a lieu de toute
    // façon. C'est cette régression-là qu'aucune autre assertion n'attrape.
    const embersAfterTransition = (from: Cell): Cell[] => {
      const state = bare(1234)
      state.wave = wavesInLevel(1)
      state.player = from
      advanceIfCleared(state, [])
      return state.embers.map((e) => e.cell)
    }

    const fromCorner = embersAfterTransition({ x: 0, y: 0 })
    expect(fromCorner.length).toBeGreaterThan(0)
    expect(fromCorner).toEqual(embersAfterTransition({ x: 8, y: 8 }))
    for (const cell of fromCorner) {
      expect(manhattan(cell, START)).toBeGreaterThanOrEqual(SPAWN_MIN_DISTANCE)
      expect(manhattan(cell, START)).toBeLessThanOrEqual(SPAWN_MAX_DISTANCE)
    }
  })

  it('charge une nouvelle disposition d’obstacles au niveau suivant', () => {
    const state = bare()
    state.wave = wavesInLevel(1)
    const before = state.arena
    advanceIfCleared(state, [])
    expect(state.arena).not.toBe(before)
    expect(state.obstacles.length).toBeGreaterThan(0)
    // Le joueur ne doit jamais démarrer sur un obstacle.
    expect(state.obstacles.some((o) => sameCell(o, START))).toBe(false)
  })

  it('paie le niveau 100 × son numéro', () => {
    const state = bare()
    state.wave = wavesInLevel(1)
    state.par = 0
    state.turnInWave = 999
    advanceIfCleared(state, [])
    // La vague ne rapporte rien (bien au-delà du par), le niveau rapporte 100.
    expect(state.score).toBe(100)
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/rules/waves.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./waves"`.

- [ ] **Step 3 : écrire `sim/rules/waves.ts`**

```ts
/**
 * Ce qui fait arriver les gobelins, et ce qui fait avancer la partie : les
 * braises, les vagues, les niveaux, le par et les renforts (§3.7).
 *
 * **Le par est ce qui fait exister le jeu**, pas la difficulté des ennemis. Le
 * §3.10 l'a mesuré : sans lui, avec des vagues finies et des vitesses égales, le
 * joueur n'est jamais obligé d'engager — il tourne, les gobelins le suivent à
 * distance 2, et rien ne se passe pendant 400 tours.
 */
import { arenaForLevel, arenaIndexForLevel } from '../data/arenas'
import {
  enemiesInWave,
  parForWave,
  REINFORCEMENT_PERIOD,
  SPAWN_MAX_DISTANCE,
  SPAWN_MIN_DISTANCE,
  wavesInLevel,
} from '../data/difficulty'
import { DEFAULT_KIND } from '../data/enemies'
import type { SimEvent } from '../events'
import { allCells, manhattan, START } from '../grid'
import { rngInt, rngPick } from '../rng'
import type { GameState } from '../state'
import { isFree } from '../state'
import { award, levelClearScore, waveClearScore } from './scoring'

/**
 * Aucun gobelin n'apparaît directement : chaque apparition passe par une braise,
 * qui **occupe la case** pendant un tour (§3.4). Sans cela, un gobelin pourrait
 * éclore sous un autre — ou sous le joueur.
 */
export function spawnEmber(
  state: GameState,
  reason: 'wave' | 'reinforcement',
  events: SimEvent[],
): boolean {
  const near = allCells().filter((c) => {
    const d = manhattan(c, state.player)
    return d >= SPAWN_MIN_DISTANCE && d <= SPAWN_MAX_DISTANCE && isFree(state, c)
  })
  const pool =
    near.length > 0
      ? near
      : allCells().filter((c) => manhattan(c, state.player) >= SPAWN_MIN_DISTANCE && isFree(state, c))

  if (pool.length === 0) {
    // Consigné plutôt que tu : ce cas doit se voir en test, pas disparaître.
    events.push({ t: 'no-spawn-room', wanted: 1 })
    return false
  }

  const cell = rngPick(state.rngState, pool)
  const bias = rngInt(cell.state, 2)
  state.rngState = bias.state

  const ember = { id: state.nextId, cell: cell.value, bias: bias.value === 0 ? (0 as const) : (1 as const) }
  state.nextId += 1
  state.embers.push(ember)
  events.push({ t: 'ember', id: ember.id, at: ember.cell, reason })
  return true
}

export function beginWave(state: GameState, events: SimEvent[]): void {
  state.wave += 1
  state.turnInWave = 0
  const count = enemiesInWave(state.level, state.wave)
  state.par = parForWave(count)
  for (let i = 0; i < count; i += 1) {
    spawnEmber(state, 'wave', events)
  }
}

/**
 * L'éclosion a lieu à l'étape 7, **après** le déplacement : un gobelin qui éclôt
 * ne joue pas le tour de son éclosion. Il apparaît, immobile, et le joueur a un
 * tour plein pour en tenir compte (§3.2).
 */
export function hatchEmbers(state: GameState, events: SimEvent[]): void {
  for (const ember of state.embers) {
    state.enemies.push({ id: ember.id, kind: DEFAULT_KIND, cell: ember.cell, bias: ember.bias })
    events.push({ t: 'hatch', id: ember.id, at: ember.cell })
  }
  state.embers = []
  // L'invariant « trié par id » est ce qui rend l'ordre de l'étape 5 déterministe.
  state.enemies.sort((a, b) => a.id - b.id)
}

/**
 * Tant que la vague n'est pas nettoyée au-delà du par, un renfort tous les six
 * tours. Il n'y a donc pas de plateau où camper : un joueur qui fuit sans jamais
 * frapper ne « perd » pas, il gagne 0 point et meurt quand le plateau se referme.
 */
export function maybeReinforce(state: GameState, events: SimEvent[]): void {
  if (state.turnInWave <= state.par) {
    return
  }
  if ((state.turnInWave - state.par) % REINFORCEMENT_PERIOD !== 0) {
    return
  }
  if (spawnEmber(state, 'reinforcement', events)) {
    state.stats.reinforcements += 1
  }
}

export function advanceIfCleared(state: GameState, events: SimEvent[]): void {
  // Nettoyée = ni gobelin, ni braise.
  if (state.enemies.length > 0 || state.embers.length > 0) {
    return
  }

  events.push({ t: 'wave-clear', wave: state.wave, turnsUsed: state.turnInWave, par: state.par })
  award(state, waveClearScore(state.par, state.turnInWave), null, 'wave-clear', events)

  if (state.wave < wavesInLevel(state.level)) {
    beginWave(state, events)
    return
  }

  events.push({ t: 'level-clear', level: state.level })
  award(state, levelClearScore(state.level), null, 'level-clear', events)

  state.level += 1
  state.wave = 0
  state.arena = arenaIndexForLevel(state.seed, state.level)
  state.obstacles = arenaForLevel(state.seed, state.level).obstacles
  state.player = START
  state.cooldowns = { leap: 0, vortex: 0 }
  // L'Ardeur est **conservée** : c'est le seul fil qui traverse un changement de
  // niveau, et ça récompense d'enchaîner la première vague du niveau suivant.
  // Le joueur est replacé avant `beginWave`, dont les distances d'apparition en
  // dépendent.
  beginWave(state, events)
}
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/rules/waves.test.ts
```

Attendu : 18 tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/rules/waves.ts sim/rules/waves.test.ts
git commit -m "feat(sim): braises, vagues, niveaux, par et renforts"
```

---

## Tâche 16 : `sim/apply.ts` — l'ordre du tour

**Files:**
- Create: `sim/apply.ts`
- Test: `sim/apply.test.ts`, `sim/interactions.test.ts`, `sim/invariants.test.ts`

**Interfaces:**
- Consumes: toutes les règles
- Produces:
  - `interface ApplyResult { readonly state: GameState; readonly events: readonly SimEvent[]; readonly ok: boolean }`
  - `newGame(seed: number): ApplyResult`
  - `applyAction(state: GameState, action: Action): ApplyResult` — **mute `state`**

**`applyAction` mute l'état qu'on lui passe.** C'est délibéré et c'est ce que le §5.4 suppose : prévisualiser s'écrit `applyAction(structuredClone(state), action)`, et le clone porte tout — y compris `rngState` — donc la prévisualisation n'avance jamais le hasard de la partie réelle. Une version qui renverrait un nouvel état obligerait à cloner deux fois, ou pire, à faire confiance à un partage de sous-objets.

**Une action refusée ne consomme pas le tour et ne laisse aucune trace.** Le test le vérifie en comparant l'état sérialisé avant et après.

- [ ] **Step 1 : écrire `sim/apply.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { applyAction, newGame } from './apply'
import { LEAP_COOLDOWN, VORTEX_COOLDOWN } from './data/difficulty'
import { DEFAULT_KIND } from './data/enemies'
import type { GameState } from './state'
import { createGame } from './state'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  state.wave = 1
  state.par = 99
  return state
}

describe('newGame', () => {
  it('démarre le niveau 1, vague 1, avec les braises posées et aucun gobelin', () => {
    const { state, events } = newGame(42)
    expect(state.level).toBe(1)
    expect(state.wave).toBe(1)
    expect(state.enemies).toEqual([])
    expect(state.embers.length).toBeGreaterThan(0)
    expect(events.filter((e) => e.t === 'ember')).toHaveLength(state.embers.length)
  })

  it('est reproductible', () => {
    expect(newGame(42).state).toEqual(newGame(42).state)
  })
})

describe('une action refusée', () => {
  it('ne consomme pas le tour et ne laisse aucune trace', () => {
    const state = bare()
    state.obstacles = [{ x: 5, y: 4 }]
    const before = JSON.stringify(state)
    const result = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(result.ok).toBe(false)
    expect(result.events).toEqual([])
    expect(JSON.stringify(state)).toBe(before)
  })

  it('vaut aussi pour un Bond et une Aspiration sous cooldown', () => {
    const state = bare()
    state.cooldowns = { leap: 2, vortex: 2 }
    const before = JSON.stringify(state)
    expect(applyAction(state, { t: 'leap', to: { x: 6, y: 4 } }).ok).toBe(false)
    expect(applyAction(state, { t: 'vortex', target: { x: 6, y: 4 } }).ok).toBe(false)
    expect(JSON.stringify(state)).toBe(before)
  })

  it('refuse toute action une fois la partie terminée', () => {
    const state = bare()
    state.over = true
    expect(applyAction(state, { t: 'step', to: { x: 4, y: 4 } }).ok).toBe(false)
  })
})

describe('l’ordre des dix étapes', () => {
  it('décrémente les cooldowns après l’action, pas avant', () => {
    const state = bare()
    applyAction(state, { t: 'leap', to: { x: 6, y: 4 } })
    // Posé à COOLDOWN + 1, décrémenté dans le même tour : il reste COOLDOWN.
    expect(state.cooldowns.leap).toBe(LEAP_COOLDOWN)
  })

  it('rend le Bond au tour t + 4 pour un cooldown de 3', () => {
    const state = bare()
    applyAction(state, { t: 'leap', to: { x: 6, y: 4 } })
    for (let i = 0; i < LEAP_COOLDOWN; i += 1) {
      expect(state.cooldowns.leap).toBeGreaterThan(0)
      applyAction(state, { t: 'step', to: state.player })
    }
    expect(state.cooldowns.leap).toBe(0)
  })

  it('rend l’Aspiration au même rythme', () => {
    const state = bare()
    applyAction(state, { t: 'vortex', target: { x: 6, y: 4 } })
    expect(state.cooldowns.vortex).toBe(VORTEX_COOLDOWN)
  })

  it('fait éclore les braises après le déplacement, donc sans les faire jouer', () => {
    const state = bare()
    state.embers.push({ id: 1, cell: { x: 4, y: 1 }, bias: 0 })
    applyAction(state, { t: 'step', to: state.player })
    expect(state.embers).toEqual([])
    // Le gobelin est apparu là où était la braise : il n'a pas joué ce tour-ci.
    expect(state.enemies[0]?.cell).toEqual({ x: 4, y: 1 })
  })

  it('fait retomber l’Ardeur quand le tour ne tue personne', () => {
    const state = bare()
    state.ardeur = 3
    applyAction(state, { t: 'step', to: state.player })
    expect(state.ardeur).toBe(2)
  })

  it('ne fait pas retomber l’Ardeur le tour où l’on tue', () => {
    const state = bare()
    state.ardeur = 3
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(state.ardeur).toBe(4)
  })

  it('déclenche l’onde de choc après la frappe', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    state.enemies.push({ id: 2, kind: DEFAULT_KIND, cell: { x: 6, y: 4 }, bias: 0 })
    const { events } = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    const kinds = events.map((e) => e.t)
    expect(kinds.indexOf('shockwave')).toBeGreaterThan(kinds.indexOf('enemy-die'))
    // On assure sur l'événement, pas sur la position finale : le poussé avance
    // ensuite à l'étape 5 du même tour, et sa case de fin de tour ne dit rien
    // de ce que l'onde a fait.
    const wave = events.find((e) => e.t === 'shockwave')
    expect(wave?.t === 'shockwave' ? wave.pushed : null).toEqual([
      { id: 2, from: { x: 6, y: 4 }, to: { x: 7, y: 4 } },
    ])
  })

  it('compte le tour de la partie et celui de la vague', () => {
    const state = bare()
    // Un gobelin lointain : sans lui, le plateau serait vide dès le premier tour,
    // la vague serait nettoyée et `turnInWave` repartirait de zéro.
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 0, y: 0 }, bias: 0 })
    applyAction(state, { t: 'step', to: state.player })
    applyAction(state, { t: 'step', to: state.player })
    expect(state.turn).toBe(2)
    expect(state.turnInWave).toBe(2)
  })
})

describe('la défaite', () => {
  it('se déclenche quand un gobelin entre sur la case du joueur', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    const { events } = applyAction(state, { t: 'step', to: state.player })
    expect(state.over).toBe(true)
    expect(events).toContainEqual({ t: 'defeat', at: { x: 4, y: 4 } })
  })

  it('arrête le tour : ni éclosion, ni renfort, ni passage de vague après', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    state.embers.push({ id: 2, cell: { x: 1, y: 1 }, bias: 0 })
    const turnBefore = state.turn
    applyAction(state, { t: 'step', to: state.player })
    expect(state.embers).toHaveLength(1)
    expect(state.turn).toBe(turnBefore)
  })

  it('confirme qu’un gobelin adjacent en fin de tour tue', () => {
    // Le corollaire du §3.4 : on ne joue pas contre les gobelins présents, on
    // joue contre leur position au tour suivant.
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 6, y: 4 }, bias: 0 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } }) // on s'avance vers lui
    expect(state.over).toBe(true)
  })

  it('confirme qu’un seul gobelin adjacent en début de tour est une occasion', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(state.over).toBe(false)
    expect(state.stats.kills).toBe(1)
  })

  it('confirme que deux gobelins adjacents en début de tour tuent', () => {
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    state.enemies.push({ id: 2, kind: DEFAULT_KIND, cell: { x: 3, y: 4 }, bias: 0 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(state.over).toBe(true)
  })
})

describe('la prévisualisation du §5.4', () => {
  it('ne modifie jamais l’état réel quand on applique sur un clone', () => {
    const { state } = newGame(7)
    const before = JSON.stringify(state)
    applyAction(structuredClone(state), { t: 'step', to: state.player })
    expect(JSON.stringify(state)).toBe(before)
  })

  it('donne exactement le même résultat que l’action réelle', () => {
    const { state } = newGame(7)
    const preview = applyAction(structuredClone(state), { t: 'step', to: state.player })
    const real = applyAction(state, { t: 'step', to: state.player })
    expect(preview.state).toEqual(real.state)
    expect(preview.events).toEqual(real.events)
  })

  it('reste exact quand l’action consomme du hasard', () => {
    // Le test précédent joue un tour qui ne tire rien — ni apparition, ni
    // renfort, ni passage de vague — donc il passerait aussi bien si le clone
    // partageait son `rngState` avec la partie réelle, ou l'ignorait. Or c'est
    // exactement la propriété sur laquelle repose toute la prévisualisation du
    // §5.4. Ici on tue le dernier gobelin : le plateau se vide, la vague
    // suivante démarre, `spawnEmber` tire — et le hasard doit avancer
    // identiquement des deux côtés.
    const state = bare()
    state.enemies.push({ id: 1, kind: DEFAULT_KIND, cell: { x: 5, y: 4 }, bias: 0 })
    const before = state.rngState

    const preview = applyAction(structuredClone(state), { t: 'step', to: { x: 5, y: 4 } })
    const real = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })

    expect(real.state.rngState).not.toBe(before)
    expect(preview.state).toEqual(real.state)
    expect(preview.events).toEqual(real.events)
  })
})
```

- [ ] **Step 2 : lancer les tests et vérifier qu'ils échouent**

```bash
cd front && npx vitest run sim/apply.test.ts
```

Attendu : ÉCHEC — `Failed to resolve import "./apply"`.

- [ ] **Step 3 : écrire `sim/apply.ts`**

```ts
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
```

- [ ] **Step 4 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/apply.test.ts
```

Attendu : 17 tests passent.

- [ ] **Step 5 : écrire `sim/interactions.test.ts` — un test par ligne du tableau du §3.9**

Ce tableau est celui qu'on garde sous les yeux pendant l'implémentation. Le formuler exactement comme lui rend un échec lisible sans ouvrir la spec.

```ts
import { describe, expect, it } from 'vitest'
import { applyAction } from './apply'
import { DEFAULT_KIND } from './data/enemies'
import type { Cell } from './grid'
import { createGame, type GameState } from './state'

function bare(): GameState {
  const state = createGame(1)
  state.obstacles = []
  state.player = { x: 4, y: 4 }
  state.wave = 1
  state.par = 99
  return state
}

function put(state: GameState, id: number, cell: Cell): void {
  state.enemies.push({ id, kind: DEFAULT_KIND, cell, bias: 0 })
}

describe('§3.9 — récapitulatif des interactions', () => {
  it('Aspiration : pousse les gobelins à ≤ 2 de la cible, d’une case, VERS la cible', () => {
    const state = bare()
    put(state, 1, { x: 6, y: 2 })
    const { events } = applyAction(state, { t: 'vortex', target: { x: 6, y: 4 } })
    // On assure sur l'événement, pas sur la position de fin de tour : le gobelin
    // tiré en (6,3) avance ensuite vers le joueur à l'étape 5 du même tour et
    // termine en (5,3). Sa case finale ne dit donc rien de ce que l'aspiration a
    // fait — c'est la même précaution que les deux lignes « onde de choc ».
    expect(events).toContainEqual({
      t: 'enemy-pull',
      id: 1,
      from: { x: 6, y: 2 },
      to: { x: 6, y: 3 },
    })
  })

  it('Aspiration : si bloqué, ne bouge pas — et ne tue jamais', () => {
    const state = bare()
    state.obstacles = [{ x: 6, y: 3 }]
    put(state, 1, { x: 6, y: 2 })
    const { events } = applyAction(state, { t: 'vortex', target: { x: 6, y: 4 } })
    expect(events).toContainEqual({ t: 'pull-blocked', id: 1, at: { x: 6, y: 2 } })
    expect(events.some((e) => e.t === 'enemy-pull')).toBe(false)
    // Vivant : ni l'aspiration ni le blocage ne tuent jamais.
    expect(state.enemies).toHaveLength(1)
  })

  it('Aspiration : peut vous exposer sans vous frapper', () => {
    const state = bare()
    put(state, 1, { x: 4, y: 2 })
    applyAction(state, { t: 'vortex', target: { x: 4, y: 3 } })
    // Tiré au contact, il entre sur la case du joueur à l'étape 5 du même tour.
    expect(state.over).toBe(true)
  })

  it('Onde de choc : pousse les 4 voisins du mort, d’une case, LOIN du mort', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 5, y: 3 })
    const { events } = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    const wave = events.find((e) => e.t === 'shockwave')
    expect(wave?.t === 'shockwave' ? wave.pushed : null).toEqual([
      { id: 2, from: { x: 5, y: 3 }, to: { x: 5, y: 2 } },
    ])
  })

  it('Onde de choc : si bloqué, ne bouge pas — et ne tue jamais', () => {
    const state = bare()
    state.obstacles = [{ x: 5, y: 2 }]
    put(state, 1, { x: 5, y: 4 })
    put(state, 2, { x: 5, y: 3 })
    const { events } = applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    const wave = events.find((e) => e.t === 'shockwave')
    expect(wave?.t === 'shockwave' ? wave.blocked : null).toEqual([2])
    // Vivant, et il avance normalement à l'étape 5 : (5,3) → (4,3) par le bias.
    expect(state.enemies.find((e) => e.id === 2)?.cell).toEqual({ x: 4, y: 3 })
  })

  it('Déplacement du gobelin : une case vers le joueur, sinon l’autre axe, sinon rien', () => {
    const state = bare()
    state.obstacles = [{ x: 7, y: 3 }]
    put(state, 1, { x: 8, y: 3 })
    applyAction(state, { t: 'step', to: state.player })
    expect(state.enemies[0]?.cell).toEqual({ x: 8, y: 4 })
  })

  it('Déplacement du gobelin : peut tuer — vous', () => {
    const state = bare()
    // Le joueur s'avance vers lui : c'est SON pas qui crée l'adjacence.
    put(state, 1, { x: 2, y: 4 })
    applyAction(state, { t: 'step', to: { x: 3, y: 4 } })
    expect(state.over).toBe(true)
  })

  it('Frapper : tue — lui', () => {
    const state = bare()
    put(state, 1, { x: 5, y: 4 })
    applyAction(state, { t: 'step', to: { x: 5, y: 4 } })
    expect(state.enemies).toEqual([])
    expect(state.over).toBe(false)
  })
})
```

- [ ] **Step 6 : écrire `sim/invariants.test.ts`**

Les invariants du §7, sur des parties réelles plutôt que sur des états construits à la main : une partie jouée au hasard traverse des configurations qu'on n'aurait pas pensé à écrire.

```ts
import { describe, expect, it } from 'vitest'
import { type Action, decodeAction } from './action'
import { applyAction, newGame } from './apply'
import { ARDEUR_MAX } from './data/difficulty'
import { allCells, sameCell } from './grid'
import { rngInt } from './rng'
import type { GameState } from './state'

/**
 * Politique minimale de survie : frapper un gobelin adjacent, sinon s'éloigner
 * du plus proche, sinon jouer au hasard.
 *
 * Un pilote **purement** aléatoire ne convient pas, et ça a été mesuré : sur ces
 * graines il meurt aux tours 1 à 4 sans jamais tuer un gobelin, et les invariants
 * n'observent alors qu'une poignée de positions d'ouverture — répétées des
 * centaines de fois, parce qu'une action refusée ne change rien à l'état. Il faut
 * au minimum survivre pour traverser un meurtre, une onde de choc, un renfort et
 * un passage de vague, c'est-à-dire les situations que ces invariants existent
 * pour surveiller.
 */
function choose(state: GameState, rng: number): { action: Action; rng: number } {
  const adjacent = state.enemies.find((e) => manhattan(e.cell, state.player) === 1)
  if (adjacent !== undefined) {
    return { action: { t: 'step', to: adjacent.cell }, rng }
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
      return { action: { t: 'step', to: away }, rng }
    }
  }

  // Plateau vide : une action au hasard, pour que la promenade explore aussi les
  // Bonds et les aspirations plutôt que de seulement fuir et frapper.
  const roll = rngInt(rng, 3 * SIZE * SIZE)
  return { action: decodeAction(roll.value), rng: roll.state }
}

function playGame(seed: number, turns: number): GameState[] {
  const { state } = newGame(seed)
  const seen: GameState[] = [structuredClone(state)]
  let rng = seed ^ 0x9e3779b9
  let attempts = 0
  // Une action refusée ne consomme pas de tour ; elle ne doit donc pas consommer
  // le budget non plus. Le garde-fou sur `attempts` empêche une politique qui ne
  // proposerait que des coups illégaux de boucler indéfiniment.
  while (seen.length <= turns && !state.over && attempts < turns * 50) {
    attempts += 1
    const chosen = choose(state, rng)
    rng = chosen.rng
    if (applyAction(state, chosen.action).ok) {
      seen.push(structuredClone(state))
    }
  }
  return seen
}

const SEEDS = [1, 2, 3, 7, 11, 17, 42, 99, 123, 404, 1337, 2024, 5150, 8080, 9001, 31337]
const RUNS = SEEDS.flatMap((seed) => playGame(seed, 300))

describe('invariants', () => {
  it('a bien traversé des états variés', () => {
    // Compter les états ne suffit pas, et c'est l'erreur que faisait la version
    // précédente : elle en comptait 559, dont environ 540 étaient des doublons
    // produits par des actions refusées, pour six parties mortes au tour 4 sans
    // un seul meurtre. On assure donc que la promenade atteint réellement les
    // situations que les invariants ci-dessous surveillent.
    //
    // Seuils posés sous des valeurs mesurées : 16 graines donnent 214 états,
    // jusqu'au tour 29, avec meurtres, Ardeur, renforts et passage de vague.
    expect(RUNS.length).toBeGreaterThan(150)
    expect(RUNS.some((s) => s.enemies.length > 0)).toBe(true)
    expect(RUNS.some((s) => s.stats.kills > 0)).toBe(true)
    expect(RUNS.some((s) => s.ardeur > 0)).toBe(true)
    expect(RUNS.some((s) => s.wave > 1)).toBe(true)
    expect(RUNS.some((s) => s.turn > 20)).toBe(true)
    expect(RUNS.some((s) => s.over)).toBe(true)
  })

  it('ne met jamais deux gobelins sur la même case', () => {
    for (const state of RUNS) {
      const cells = state.enemies.map((e) => `${e.cell.x},${e.cell.y}`)
      expect(new Set(cells).size).toBe(cells.length)
    }
  })

  it('garde la liste des gobelins triée par id', () => {
    for (const state of RUNS) {
      const ids = state.enemies.map((e) => e.id)
      expect([...ids].sort((a, b) => a - b)).toEqual(ids)
    }
  })

  it('n’attribue jamais deux fois le même id', () => {
    for (const state of RUNS) {
      const ids = [...state.enemies.map((e) => e.id), ...state.embers.map((e) => e.id)]
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('ne pose jamais le joueur sur un obstacle', () => {
    for (const state of RUNS) {
      expect(state.obstacles.some((o) => sameCell(o, state.player))).toBe(false)
    }
  })

  it('ne pose jamais de braise sur une case occupée', () => {
    for (const state of RUNS) {
      for (const ember of state.embers) {
        expect(state.obstacles.some((o) => sameCell(o, ember.cell))).toBe(false)
        expect(state.enemies.some((e) => sameCell(e.cell, ember.cell))).toBe(false)
        expect(state.embers.filter((b) => sameCell(b.cell, ember.cell))).toHaveLength(1)
      }
    }
  })

  it('garde tout le monde sur le plateau', () => {
    const board = new Set(allCells().map((c) => `${c.x},${c.y}`))
    for (const state of RUNS) {
      expect(board.has(`${state.player.x},${state.player.y}`)).toBe(true)
      for (const e of state.enemies) {
        expect(board.has(`${e.cell.x},${e.cell.y}`)).toBe(true)
      }
    }
  })

  it('garde l’Ardeur dans [0, 9] et le score positif', () => {
    for (const state of RUNS) {
      expect(state.ardeur).toBeGreaterThanOrEqual(0)
      expect(state.ardeur).toBeLessThanOrEqual(ARDEUR_MAX)
      expect(state.score).toBeGreaterThanOrEqual(0)
    }
  })

  it('garde les cooldowns positifs et bornés', () => {
    for (const state of RUNS) {
      expect(state.cooldowns.leap).toBeGreaterThanOrEqual(0)
      expect(state.cooldowns.leap).toBeLessThanOrEqual(4)
      expect(state.cooldowns.vortex).toBeGreaterThanOrEqual(0)
      expect(state.cooldowns.vortex).toBeLessThanOrEqual(4)
    }
  })

  it('ne fait jamais reculer le tour ni le niveau', () => {
    for (let i = 1; i < RUNS.length; i += 1) {
      const previous = RUNS[i - 1]
      const current = RUNS[i]
      if (previous === undefined || current === undefined) continue
      if (current.turn === 0) continue // début d'une autre partie
      expect(current.turn).toBeGreaterThanOrEqual(previous.turn)
      expect(current.level).toBeGreaterThanOrEqual(previous.level)
    }
  })
})
```

- [ ] **Step 7 : lancer toute la suite**

```bash
cd front && npm test
```

Attendu : tous les fichiers de test passent.

- [ ] **Step 8 : commit**

```bash
git add sim/apply.ts sim/apply.test.ts sim/interactions.test.ts sim/invariants.test.ts
git commit -m "feat(sim): l'ordre du tour, le tableau des interactions et les invariants"
```

---

## Tâche 17 : `sim/purity.test.ts` — la frontière dure, côté test

**Files:**
- Create: `sim/purity.test.ts`

**Interfaces:**
- Consumes: rien (scan textuel des fichiers de `sim/`)
- Produces: rien à l'exécution — un filet

**Pourquoi un scan textuel en plus de Biome.** Les règles de lint travaillent sur l'AST et ont des angles morts documentés : Biome n'a pas d'équivalent de `no-restricted-properties`, donc `Math.random()` n'est interdit par rien d'autre que ce test ; `noRestrictedImports` n'écoute pas les `import(...)` dynamiques ; et la déstructuration (`const { random } = Math`) comme l'accès par crochets (`Math['random']`) n'ont pas de nœud à intercepter. Un scan textuel ignore la forme syntaxique, donc il attrape tout cela.

**Ce que Dorok ajoute à la liste d'InkPoint : les coordonnées écran.** Le §6.2 l'exige explicitement — `sim/` ne connaît que `(x, y)` sur une grille. L'isométrie est une affaire de rendu, et le jour où une constante de 128 px se glisse ici, la simulation cesse d'être rejouable indépendamment du rendu.

- [ ] **Step 1 : écrire `sim/purity.test.ts`**

```ts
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
    { pattern: /Math\s*\.\s*random\s*\(/, name: 'Math.random()', use: 'sim/rng.ts' },
    {
      pattern: /\{[^}]*\brandom\b[^}]*\}\s*=\s*Math/,
      name: 'déstructuration de Math.random',
      use: 'sim/rng.ts',
    },
    { pattern: /Math\s*\[\s*['"]random['"]\s*\]/, name: "Math['random']", use: 'sim/rng.ts' },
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
        /\b(?:require|from|import)(?:\.resolve)?\s*\(?\s*['"`][^'"`]*\/(render|ui|app|audio)\//,
      name: 'import de render/ui/app/audio',
      use: 'rien — la simulation ne connaît personne',
    },
    {
      // Propre à Dorok (§6.2) : « pas une seule coordonnée écran ». L'isométrie
      // est une affaire de rendu ; le jour où une de ces notions entre ici, la
      // simulation cesse d'être rejouable indépendamment du rendu.
      pattern: /\b(screenX|screenY|toScreen|screenTo|cellToScreen|screenToCell|pixelX|pixelY|isoX|isoY|canvas)\b/i,
      name: 'coordonnée écran ou canvas',
      use: 'front/src/render/iso.ts — sim/ ne connaît que (x, y) sur la grille',
    },
  ]

  it('trouve bien des fichiers à analyser', () => {
    expect(sourceFiles(SIM_DIR).length).toBeGreaterThan(0)
  })

  it.each(FORBIDDEN)('aucun $name dans sim/', ({ pattern, name, use }) => {
    const offenders = sourceFiles(SIM_DIR).filter((file) => pattern.test(readFileSync(file, 'utf8')))
    expect(offenders, `${name} interdit dans sim/ — utiliser ${use} à la place`).toEqual([])
  })

  it('ne laisse sim/ dépendre d’aucun paquet', () => {
    const imports = sourceFiles(SIM_DIR).flatMap((file) => [
      ...readFileSync(file, 'utf8').matchAll(/\bfrom\s+['"]([^'"]+)['"]/g),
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
```

- [ ] **Step 2 : lancer le test et vérifier qu'il passe**

```bash
cd front && npx vitest run sim/purity.test.ts
```

Attendu : tous passent. S'il échoue, **corriger le code fautif**, pas le motif.

- [ ] **Step 3 : vérifier que le filet attrape vraiment quelque chose**

Un filet qui ne se déclenche jamais peut être cassé sans qu'on le sache. Ajouter temporairement `const x = Math.random()` en tête de `sim/grid.ts`, relancer, constater l'échec, puis **retirer la ligne**.

```bash
cd front && npx vitest run sim/purity.test.ts
```

Attendu, avec la ligne : ÉCHEC sur « aucun Math.random() dans sim/ ». Sans elle : succès.

- [ ] **Step 4 : vérifier que Biome dit la même chose**

```bash
cd front && npm run lint
```

Attendu : 0 erreur.

- [ ] **Step 5 : commit**

```bash
git add sim/purity.test.ts
git commit -m "test(sim): filet textuel de pureté, coordonnées écran comprises"
```

---

## Tâche 18 : l'empreinte des règles

**Files:**
- Create: `sim/scripts/sim-source-hash.ts`, `sim/scripts/gen-version.ts`, `sim/version.generated.ts`
- Test: `sim/version.test.ts`

**Interfaces:**
- Consumes: rien
- Produces:
  - `simSourceHash(): string` (`scripts/sim-source-hash.ts`)
  - `SIM_VERSION: string` (`version.generated.ts`)

**Ce que l'empreinte achète.** Le lot 10 va changer `data/difficulty.ts` — c'est même son objet. Sans empreinte, un replay enregistré avant ce changement se rejouerait **sans erreur** et annoncerait un autre score, et rien ne le signalerait (§10.7).

**Plus simple que celle d'InkPoint, et pour une raison précise.** InkPoint hache aussi la version résolue de `bitecs`, parce que sa simulation en dépend : l'allocation des `eid` et l'ordre d'itération des requêtes vivent dans cette bibliothèque. `sim/` de Dorok n'a **aucune dépendance** (§6.5), donc la liste des fichiers est toute l'histoire. La tâche 17 le vérifie déjà.

- [ ] **Step 1 : écrire `sim/scripts/sim-source-hash.ts`**

```ts
/**
 * Calcule l'empreinte des sources de `sim/`. Depuis `front/` : `npm run version:sim`.
 *
 * Cette empreinte identifie la version de simulation qu'un replay suppose. Elle
 * est **gravée au build** parce qu'un navigateur ne peut pas lire les fichiers de
 * `sim/` alors que Node peut : la calculer à l'exécution ferait porter aux deux
 * côtés des valeurs différentes dès qu'un build est périmé.
 *
 * Choix conservateur assumé : *toute* modification de `sim/` change l'empreinte,
 * y compris un commentaire. Une invalidation inutile n'a jamais fait calculer un
 * score faux ; l'inverse, si.
 *
 * Contrairement à InkPoint, aucune dépendance n'entre dans le hachage : `sim/`
 * n'en a aucune (§6.5), et `purity.test.ts` le vérifie.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

const SIM_DIR = fileURLToPath(new URL('..', import.meta.url))

/**
 * Les fichiers dont le contenu décide du comportement d'un rejeu. Sont exclus :
 * les tests (ils n'entrent pas dans une partie), `scripts/` (outillage), et
 * `version.generated.ts` lui-même — l'inclure rendrait l'empreinte impossible à
 * calculer, puisqu'elle dépendrait de sa propre valeur.
 */
function sourceFiles(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`
      if (entry.isDirectory()) {
        return entry.name === 'scripts' ? [] : sourceFiles(join(dir, entry.name), rel)
      }
      if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) {
        return []
      }
      if (rel === 'version.generated.ts') {
        return []
      }
      return [rel]
    })
    .sort()
}

export function simSourceHash(): string {
  const hash = createHash('sha256')
  for (const rel of sourceFiles(SIM_DIR)) {
    // Le chemin entre dans le hachage : renommer un fichier sans toucher son
    // contenu change bel et bien la simulation qu'on rejoue.
    hash.update(rel)
    hash.update('\0')
    hash.update(readFileSync(join(SIM_DIR, rel)))
    hash.update('\0')
  }
  return hash.digest('hex').slice(0, 16)
}
```

- [ ] **Step 2 : écrire `sim/scripts/gen-version.ts`**

```ts
/** Écrit `sim/version.generated.ts`. Depuis `front/` : `npm run version:sim`. */
import { writeFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { simSourceHash } from './sim-source-hash'

const generated = `/**
 * Généré par sim/scripts/gen-version.ts — ne pas éditer à la main.
 * Régénérer avec \`npm run version:sim\` depuis front/, après toute modification
 * volontaire de sim/. La CI vérifie que ce fichier n'a pas dérivé.
 */
export const SIM_VERSION = '${simSourceHash()}'
`

const out = fileURLToPath(new URL('../version.generated.ts', import.meta.url))
writeFileSync(out, generated)
console.log(`écrit : ${out}`)
```

- [ ] **Step 3 : générer l'empreinte**

```bash
cd front && npm run version:sim
```

Attendu : `sim/version.generated.ts` est créé et contient un `SIM_VERSION` de 16 caractères hexadécimaux.

- [ ] **Step 4 : écrire `sim/version.test.ts`**

```ts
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

  it('est stable d’un calcul à l’autre', () => {
    expect(simSourceHash()).toBe(simSourceHash())
  })
})
```

- [ ] **Step 5 : lancer le test et vérifier qu'il passe**

```bash
cd front && npx vitest run sim/version.test.ts
```

Attendu : 3 tests passent.

- [ ] **Step 6 : vérifier que l'empreinte réagit vraiment à un changement**

Ajouter un commentaire à `sim/grid.ts`, relancer le test, constater l'échec avec le message qui dit quoi faire, puis retirer le commentaire.

```bash
cd front && npx vitest run sim/version.test.ts
```

Attendu, avec le commentaire : ÉCHEC sur « correspond aux sources actuelles ». Sans lui : succès.

- [ ] **Step 7 : commit**

```bash
git add sim/scripts/sim-source-hash.ts sim/scripts/gen-version.ts sim/version.generated.ts sim/version.test.ts
git commit -m "feat(sim): empreinte des règles, régénérable et vérifiée"
```

---

## Tâche 19 : `sim/replay/` — enregistrer et rejouer une partie

**Files:**
- Create: `sim/replay/format.ts`, `sim/replay/run.ts`
- Create: `sim/scripts/gen-golden.ts`, `sim/replay/golden.json`
- Test: `sim/replay/format.test.ts`, `sim/replay/run.test.ts`, `sim/replay/golden.test.ts`

**Interfaces:**
- Consumes: `sim/action.ts`, `sim/apply.ts`, `sim/version.generated.ts`
- Produces (`format.ts`) :
  - `REPLAY_FORMAT_VERSION = 1`
  - `interface Replay { readonly v: number; readonly rules: string; readonly seed: number; readonly actions: readonly number[] }`
  - `makeReplay(seed: number): Replay`
  - `withAction(replay: Replay, action: Action): Replay`
  - `assertCompatible(replay: Replay): void` — lance si `v` ou `rules` diffère
- Produces (`run.ts`) :
  - `interface ReplayResult { readonly state: GameState; readonly turns: readonly (readonly SimEvent[])[]; readonly refused: number }`
  - `runReplay(replay: Replay): ReplayResult`

**Ce que le rejeu prépare.** Une partie s'enregistre en quelques dizaines d'entiers. Le rejeu recalcule l'état et le score, ce qui permettra à un serveur (v2) de **revalider** un score au lieu de croire le client. Pour un jeu au tour par tour le coût est quasi nul : contrairement à InkPoint, il n'y a ni flottants dans la logique, ni pas de temps fixe, ni divergence possible entre moteurs JavaScript (§6.2).

- [ ] **Step 1 : écrire `sim/replay/format.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { SIM_VERSION } from '../version.generated'
import { assertCompatible, makeReplay, REPLAY_FORMAT_VERSION, withAction } from './format'

describe('format', () => {
  it('grave la version du format, l’empreinte des règles et la graine', () => {
    const replay = makeReplay(42)
    expect(replay).toEqual({
      v: REPLAY_FORMAT_VERSION,
      rules: SIM_VERSION,
      seed: 42,
      actions: [],
    })
  })

  it('ajoute une action sans muter l’enregistrement précédent', () => {
    const empty = makeReplay(42)
    const one = withAction(empty, { t: 'step', to: { x: 4, y: 4 } })
    expect(empty.actions).toEqual([])
    expect(one.actions).toHaveLength(1)
  })

  it('survit à un aller-retour JSON', () => {
    const replay = withAction(makeReplay(42), { t: 'vortex', target: { x: 6, y: 4 } })
    expect(JSON.parse(JSON.stringify(replay))).toEqual(replay)
  })

  it('accepte un enregistrement de la version et des règles courantes', () => {
    expect(() => assertCompatible(makeReplay(42))).not.toThrow()
  })

  it('refuse un enregistrement d’une autre version de format', () => {
    expect(() => assertCompatible({ ...makeReplay(42), v: 99 })).toThrow(/format/)
  })

  it('refuse un enregistrement produit sous d’autres règles', () => {
    // C'est le cas que le lot 10 va provoquer en changeant difficulty.ts.
    expect(() => assertCompatible({ ...makeReplay(42), rules: 'deadbeefdeadbeef' })).toThrow(
      /règles/,
    )
  })
})
```

- [ ] **Step 2 : écrire `sim/replay/format.ts`**

```ts
/**
 * Le format d'une partie enregistrée : quelques dizaines d'entiers, plus de quoi
 * savoir sous quelles règles ils ont été produits (§10.7).
 *
 * L'empreinte est là parce que le lot 10 va changer `data/difficulty.ts` — c'est
 * son objet. Sans elle, un replay enregistré avant ce changement se rejouerait
 * **sans erreur** et annoncerait un autre score.
 */
import type { Action } from '../action'
import { encodeAction } from '../action'
import { SIM_VERSION } from '../version.generated'

export const REPLAY_FORMAT_VERSION = 1

export interface Replay {
  /** Version du format lui-même, indépendante des règles. */
  readonly v: number
  /** Empreinte de `sim/` au moment de l'enregistrement. */
  readonly rules: string
  readonly seed: number
  readonly actions: readonly number[]
}

export function makeReplay(seed: number): Replay {
  return { v: REPLAY_FORMAT_VERSION, rules: SIM_VERSION, seed, actions: [] }
}

export function withAction(replay: Replay, action: Action): Replay {
  return { ...replay, actions: [...replay.actions, encodeAction(action)] }
}

export function assertCompatible(replay: Replay): void {
  if (replay.v !== REPLAY_FORMAT_VERSION) {
    throw new Error(
      `format d'enregistrement incompatible : v${replay.v}, attendu v${REPLAY_FORMAT_VERSION}`,
    )
  }
  if (replay.rules !== SIM_VERSION) {
    throw new Error(
      `enregistrement produit sous d'autres règles : ${replay.rules}, ` +
        `les règles courantes sont ${SIM_VERSION}`,
    )
  }
}
```

- [ ] **Step 3 : écrire `sim/replay/run.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { applyAction, newGame } from '../apply'
import { makeReplay, withAction } from './format'
import { runReplay } from './run'

describe('runReplay', () => {
  it('reproduit exactement l’état d’une partie jouée directement', () => {
    const attendre = { t: 'step', to: { x: 4, y: 4 } } as const

    const direct = newGame(7).state
    let replay = makeReplay(7)
    for (let i = 0; i < 20 && !direct.over; i += 1) {
      applyAction(direct, attendre)
      replay = withAction(replay, attendre)
    }

    expect(runReplay(replay).state).toEqual(direct)
  })

  it('donne toujours le même résultat pour le même enregistrement', () => {
    const replay = withAction(makeReplay(3), { t: 'step', to: { x: 4, y: 4 } })
    expect(runReplay(replay).state).toEqual(runReplay(replay).state)
  })

  it('rend les événements tour par tour', () => {
    const replay = withAction(makeReplay(3), { t: 'step', to: { x: 4, y: 4 } })
    const result = runReplay(replay)
    expect(result.turns).toHaveLength(1)
    expect(result.turns[0]?.some((e) => e.t === 'player-move')).toBe(true)
  })

  it('compte les actions refusées au lieu de les cacher', () => {
    // Un Bond au tour 1 est légal ; deux d'affilée, non (cooldown).
    let replay = makeReplay(3)
    replay = withAction(replay, { t: 'leap', to: { x: 6, y: 4 } })
    replay = withAction(replay, { t: 'leap', to: { x: 8, y: 4 } })
    expect(runReplay(replay).refused).toBe(1)
  })

  it('s’arrête à la défaite sans consommer le reste des actions', () => {
    // On rejoue une partie assez longue pour mourir en attendant.
    const attendre = { t: 'step', to: { x: 4, y: 4 } } as const
    let replay = makeReplay(11)
    for (let i = 0; i < 200; i += 1) {
      replay = withAction(replay, attendre)
    }
    const result = runReplay(replay)
    expect(result.state.over).toBe(true)
    expect(result.turns.length).toBeLessThan(200)
  })

  it('refuse un enregistrement produit sous d’autres règles', () => {
    expect(() => runReplay({ ...makeReplay(3), rules: 'deadbeefdeadbeef' })).toThrow(/règles/)
  })
})
```

- [ ] **Step 4 : écrire `sim/replay/run.ts`**

```ts
/**
 * Rejoue un enregistrement. Le jeu étant entièrement jouable sans rendu (§6.3),
 * c'est un simple pli sur la liste d'actions.
 *
 * Le rejeu **refuse** un enregistrement produit sous d'autres règles au lieu de
 * le rejouer silencieusement et d'annoncer un autre score.
 */
import { decodeAction } from '../action'
import { applyAction, newGame } from '../apply'
import type { SimEvent } from '../events'
import type { GameState } from '../state'
import { assertCompatible, type Replay } from './format'

export interface ReplayResult {
  readonly state: GameState
  /** Les événements, groupés par tour joué. */
  readonly turns: readonly (readonly SimEvent[])[]
  /**
   * Les actions que la simulation a refusées. Comptées et non ignorées : un
   * enregistrement qui en contient est le signe que les règles ont changé sous
   * lui, ou qu'un enregistreur a laissé passer un coup illégal.
   */
  readonly refused: number
}

export function runReplay(replay: Replay): ReplayResult {
  assertCompatible(replay)

  const first = newGame(replay.seed)
  const state = first.state
  const turns: SimEvent[][] = []
  let refused = 0

  for (const encoded of replay.actions) {
    if (state.over) {
      break
    }
    const result = applyAction(state, decodeAction(encoded))
    if (result.ok) {
      turns.push([...result.events])
    } else {
      refused += 1
    }
  }

  return { state, turns, refused }
}
```

- [ ] **Step 5 : lancer les tests et vérifier qu'ils passent**

```bash
cd front && npx vitest run sim/replay
```

Attendu : 12 tests passent.

- [ ] **Step 6 : régénérer l'empreinte avant de fabriquer la partie de référence**

`sim/replay/format.ts` et `sim/replay/run.ts` viennent d'entrer dans `sim/`, donc `SIM_VERSION` a changé. La partie de référence doit être produite **sous l'empreinte courante**, sinon elle naît déjà périmée.

```bash
cd front && npm run version:sim && npx vitest run sim/version.test.ts
```

Attendu : `version.generated.ts` change, le test repasse au vert.

- [ ] **Step 7 : écrire `sim/scripts/gen-golden.ts`**

La politique du bot vit dans le script, pas dans `golden.json` : le fichier ne contient que la liste d'actions et le résultat attendu, donc le test ne dépend pas de la politique et ne bougera pas si on l'améliore.

```ts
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
```

- [ ] **Step 8 : générer la partie de référence**

```bash
cd front && npm run golden
```

Attendu : `sim/replay/golden.json` est créé, et la ligne affichée annonce un nombre d'actions et un score non nuls.

- [ ] **Step 9 : écrire `sim/replay/golden.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import golden from './golden.json'
import type { Replay } from './format'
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
    expect(state.level).toBeGreaterThanOrEqual(1)
    expect(state.stats.kills).toBeGreaterThan(0)
    expect(state.stats.bestArdeur).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 10 : lancer les tests et vérifier que l'empreinte n'a pas dérivé**

```bash
cd front && npx vitest run sim/replay && cd .. && git diff --exit-code sim/version.generated.ts
```

Attendu : 16 tests passent, et aucun diff — `gen-golden.ts` vit dans `scripts/`, exclu du hachage, donc l'écrire n'a pas changé les règles.

- [ ] **Step 11 : vérifier que le garde-fou du §10.7 mord vraiment**

C'est le scénario exact que le lot 10 provoquera. Ajouter un commentaire à `sim/data/difficulty.ts`, régénérer l'empreinte, et constater que la partie de référence est **refusée** au lieu d'être rejouée sous d'autres règles :

```bash
cd front && npm run version:sim && npx vitest run sim/replay/golden.test.ts
```

Attendu : ÉCHEC sur « enregistrement produit sous d'autres règles ». Retirer le commentaire, régénérer, tout repasse au vert :

```bash
cd front && npm run version:sim && npm test
```

- [ ] **Step 12 : commit**

```bash
git add sim/replay/ sim/scripts/gen-golden.ts sim/version.generated.ts
git commit -m "feat(sim): enregistrement versionné, rejeu et partie de référence"
```

---

## Tâche 20 : `sim/scripts/play.ts` — le joueur en console

**Files:**
- Create: `sim/scripts/play.ts`

**Interfaces:**
- Consumes: `sim/apply.ts`, `sim/state.ts`, `sim/grid.ts`, `sim/replay/format.ts`
- Produces: rien — c'est le **livrable du lot 2**

**C'est ce qui prouve le §6.3.** « Le jeu reste entièrement jouable sans rendu. » Si une partie complète se joue ici — vagues, niveaux, Ardeur, score, défaite — alors les lots 3 à 5 n'ont plus qu'à *montrer* ce que la simulation raconte, sans jamais décider.

- [ ] **Step 1 : écrire `sim/scripts/play.ts`**

```ts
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
```

- [ ] **Step 2 : jouer une partie complète**

```bash
cd front && npm run play
```

Attendu, et **c'est le critère de fin du lot 2**, point par point :

| À vérifier à l'écran | Ce que ça prouve |
|---|---|
| Les braises `*` deviennent des gobelins `g` au tour suivant | §3.4, l'apparition en deux temps |
| Un `g` adjacent meurt quand on appuie vers lui, sans que `@` bouge | §3.3, frapper ne déplace pas |
| Les `g` autour du mort reculent d'une case | §3.5, l'onde de choc |
| L'Ardeur monte de 1 par meurtre et redescend de 1 sinon | §3.6 |
| Deux meurtres enchaînés rapportent 10 puis 20 | §3.6, la série |
| La vague 2 arrive quand la 1 est nettoyée | §3.7 |
| Le niveau 2 replace `@` au centre avec d'autres `#` | §3.7, le passage de niveau |
| Un renfort apparaît en fuyant longtemps | §3.7, le par |
| Deux `g` adjacents en début de tour tuent | §3.4, le corollaire |

- [ ] **Step 3 : vérifier qu'un enregistrement produit en jouant se rejoue**

Jouer jusqu'à la mort, copier la ligne JSON affichée dans `/tmp/replay.json`, puis :

```bash
cd front && npx tsx -e "
import { readFileSync } from 'node:fs'
import { runReplay } from '../sim/replay/run'
const { state } = runReplay(JSON.parse(readFileSync('/tmp/replay.json', 'utf8')))
console.log('score', state.score, '| tours', state.turn, '| kills', state.stats.kills)
"
```

Attendu : le score, le nombre de tours et le nombre de gobelins sont **exactement** ceux de l'écran de fin. C'est la boucle complète du §6.2 — enregistrer, rejouer, retrouver le même score — celle sur laquelle le leaderboard v2 s'appuiera pour revalider au lieu de croire le client.

- [ ] **Step 4 : régénérer l'empreinte et relancer toute la suite**

`sim/scripts/` est exclu du hachage, donc l'empreinte ne devrait pas bouger. Le vérifier plutôt que le supposer :

```bash
cd front && npm run version:sim && git diff --exit-code ../sim/version.generated.ts && npm test
```

Attendu : aucun diff, tous les tests passent.

- [ ] **Step 5 : commit**

```bash
git add sim/scripts/play.ts
git commit -m "feat(sim): joueur en console — le jeu tourne sans rendu"
```

---

## Tâche 21 : la CI, Husky et commitlint

**Files:**
- Create: `.github/workflows/ci.yml`, `commitlint.config.js`, `.husky/commit-msg`

**Interfaces:**
- Consumes: toutes les tâches précédentes
- Produces: la CI verte — le critère de fin du lot 1

**L'empreinte passe en premier.** C'est la vérification la moins chère et celle qui signale la faute la plus facile à commettre : modifier une règle et oublier de régénérer. Si elle passait après les tests, on paierait trois minutes de suite pour apprendre qu'il manquait une commande d'une seconde.

- [ ] **Step 1 : `commitlint.config.js`**

```js
export default { extends: ['@commitlint/config-conventional'] }
```

- [ ] **Step 2 : installer Husky et le hook**

```bash
npx husky init
printf 'npx --no -- commitlint --edit "$1"\n' > .husky/commit-msg
```

- [ ] **Step 3 : vérifier que le hook refuse un message non conforme**

```bash
git commit --allow-empty -m "message qui ne respecte rien"
```

Attendu : ÉCHEC, commitlint refuse. Puis :

```bash
git commit --allow-empty -m "chore: vérifie le hook commitlint"
```

Attendu : succès. Retirer ce commit vide avec `git reset HEAD~1` — **pas `--hard`** : le commit est vide, un reset simple suffit, et `--hard` sur une branche qui porte vingt tâches de travail est un outil disproportionné pour défaire un commit sans contenu.

- [ ] **Step 4 : `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: package-lock.json
      # Installation à la racine : le lockfile des workspaces y vit, et c'est
      # `<racine>/node_modules` qui rend les outils résolvables depuis `sim/`,
      # qui n'a pas de package.json à lui.
      - run: npm ci

      # L'empreinte de `sim/` est committée. Si la régénérer produit un diff,
      # quelqu'un a modifié la simulation sans la régénérer, et les replays
      # enregistrés sous l'ancienne valeur seraient rejoués sous une autre.
      # C'est la vérification la moins chère du lot : elle passe en premier.
      - run: npm run version:sim
        working-directory: front
      - run: git diff --exit-code sim/version.generated.ts

      - run: npm run lint
        working-directory: front
      - run: npm run typecheck
        working-directory: front
      - run: npm test
        working-directory: front
      - run: npm run build
        working-directory: front
```

- [ ] **Step 5 : rejouer la CI localement, dans l'ordre**

```bash
cd front && npm run version:sim && cd .. && git diff --exit-code sim/version.generated.ts \
  && cd front && npm run lint && npm run typecheck && npm test && npm run build
```

Attendu : chaque étape sort en 0.

- [ ] **Step 6 : commit et pousser pour voir la CI**

```bash
git add .github commitlint.config.js .husky
git commit -m "ci: workflow unique, empreinte vérifiée en premier"
git push -u origin main
```

Attendu : le workflow `CI` passe au vert sur GitHub. **C'est le critère de fin du lot 1**, et avec la tâche 20, celui du lot 2.

---

## Ce qui reste après ce plan

| Lot | Contenu | Plan |
|---|---|---|
| 3 | `iso.ts`, `bake-ground.mjs`, sol, falaise, eau, grille, obstacles, échelle entière | Plan 2 |
| 4 | Sprites, animations, tri en profondeur, occlusion, chronologie d'événements | Plan 2 |
| 5 | Modes de visée, prévisualisation, avertissement d'auto-mise-en-danger, menaces | Plan 2 |
| 6 à 9 | Juice, habillage, son, mise en ligne | Plan 3 |
| 10 | Playtest et réglage de `difficulty.ts` | Pas un plan |

**Trois choses que le plan 2 doit hériter d'ici sans les réinventer :**

1. **Les cases menacées se calculent en rejouant « attendre » sur un clone** — `applyAction(structuredClone(state), { t: 'step', to: state.player })`, puis on lit les événements `enemy-move` — et **jamais** par une fonction séparée dans `sim/rules/enemies.ts`. Une seconde implémentation dériverait de la première, et la dérive serait invisible (§5.4).
2. **La prévisualisation d'une aspiration s'écrit pareil**, et l'avertissement obligatoire du §5.4 consiste à vérifier si la case du joueur figure dans les destinations prévues.
3. **Une `Action` porte une case, jamais une direction.** Le schéma d'entrées du §5.1 — `1`/`2`/`3` arment, une case confirme, et les flèches suivent les diagonales de l'écran par une rotation de 45° — vit **entièrement** dans `front/src/app/` et `front/src/render/iso.ts`. La table qui traduit une flèche en case de la grille est du rendu ; `sim/` n'a pas à savoir qu'un clavier existe, et le plan 2 ne doit rien ajouter à `sim/action.ts` pour la porter.

---

## Auto-relecture

**Couverture de la spec.** §3.1 → tâches 3 et 5. §3.2 → tâche 16. §3.3 → tâches 11, 12, 13. §3.4 → tâches 14 et 15. §3.5 → tâche 10. §3.6 → tâche 9. §3.7 → tâches 6 et 15. §3.8 → tâche 16. §3.9 → tâche 16 (`interactions.test.ts`). §6.1 → tâches 1, 2. §6.2 → tâches 1 (Biome) et 17 (`purity.test.ts`). §6.3 → tâche 8 (`events.ts`) et tâche 20 (jouable sans rendu). §6.4 → tâche 7. §6.5 → tâches 1 et 2. §7 → réparti, plus les tâches 16, 17, 18, 19. §10.7 → tâches 18 et 19. §11 → tâche 2.

**Hors périmètre, assumé.** §4 (direction artistique), §5 (contrôles et interface) et §8 (déploiement) appartiennent aux plans 2 et 3. Le §7 mentionne un test d'isométrie et un test de parité i18n : les deux portent sur du code que ce plan ne crée pas.

**Cohérence des types.** `Cell`, `Vec`, `GameState`, `Enemy`, `Ember`, `SimEvent`, `Action`, `ApplyResult`, `StepOutcome`, `Replay`, `ReplayResult` sont définis une fois et consommés sous le même nom partout. Les cooldowns sont posés à `COOLDOWN + 1` dans `leap.ts` et `vortex.ts`, décrémentés une seule fois, à l'étape 4 de `apply.ts`.

