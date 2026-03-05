import logger from '../utils/logger.js';

let interactionCount = 0;
let lastInteraction = null;

export function recordInteraction(humanMessage, daimonResponse) {
  interactionCount++;
  lastInteraction = {
    human: humanMessage,
    daimon: daimonResponse,
    at: new Date().toISOString(),
  };
}

export function getInteractionStats() {
  return { interactionCount, lastInteraction };
}
