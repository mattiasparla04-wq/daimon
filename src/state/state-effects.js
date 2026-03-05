import { clamp } from '../utils/math.js';

/**
 * Compute derived effects from the current DAIMON state.
 * These values influence idle-loop timing, retrieval, prompt tone, and perception.
 */
export function computeEffects(state) {
  return {
    // Cycle interval: low energy = slower, high boredom = faster
    cycleInterval: clamp(
      45000 + (1 - state.energy) * 45000 - state.boredom * 20000,
      15000,
      120000,
    ),

    // Retrieval diversity: high curiosity = more diverse results
    retrievalDiversity: clamp(
      0.3 + state.curiosity * 0.4,
      0.2,
      0.9,
    ),

    // Prompt tone keyword
    promptTone: state.anxiety > 0.6
      ? 'anxious'
      : state.boredom > 0.7
        ? 'restless'
        : state.satisfaction > 0.7
          ? 'content'
          : state.energy < 0.3
            ? 'tired'
            : 'neutral',

    // Attention threshold for perception
    attentionThreshold: clamp(
      0.5 + state.focus * 0.2 - state.boredom * 0.25 - state.curiosity * 0.1 + (1 - state.energy) * 0.1,
      0.3,
      0.8,
    ),
  };
}
