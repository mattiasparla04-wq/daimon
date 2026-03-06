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
  let threshold = 0.5; // Lowered base from 0.6

  // Boredom lowers the bar aggressively — desperate to act
  threshold -= state.boredom * 0.3;

  // Low energy raises the bar only slightly — tiredness shouldn't paralyze
  threshold += (1 - state.energy) * 0.08;

  // Curiosity lowers the bar
  threshold -= state.curiosity * 0.15;

  return clamp(threshold, 0.2, 0.8);
}
