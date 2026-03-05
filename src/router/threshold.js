import { clamp } from '../utils/math.js';

/**
 * Calculate the activation threshold for spawning an objective.
 *
 * The threshold determines the minimum priority an objective needs to be acted upon.
 * Internal state modulates this: boredom and curiosity lower it (easier to act),
 * while low energy raises it (harder to act).
 *
 * @param {object} state - Current DAIMON state { energy, curiosity, boredom, anxiety, satisfaction, focus }.
 * @returns {number} Threshold value clamped to [0.3, 0.9].
 */
export function calculateThreshold(state) {
  let threshold = 0.6;

  // Boredom lowers the bar — when bored, DAIMON acts on weaker impulses
  threshold -= state.boredom * 0.2;

  // Low energy raises the bar — when tired, only high-priority objectives pass
  threshold += (1 - state.energy) * 0.15;

  // Curiosity lowers the bar — when curious, DAIMON is more willing to explore
  threshold -= state.curiosity * 0.1;

  return clamp(threshold, 0.3, 0.9);
}
