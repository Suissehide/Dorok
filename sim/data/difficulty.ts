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
