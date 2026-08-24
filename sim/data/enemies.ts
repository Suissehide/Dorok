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
