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
