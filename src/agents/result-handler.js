import { storeEpisode } from '../memory/store.js';
import { stateManager } from '../state/state-manager.js';
import router from '../router/router.js';
import logger from '../utils/logger.js';

/**
 * Process the result of an agent run: persist to memory, update emotional
 * state, and mark the originating objective as completed or abandoned.
 *
 * @param {string} objectiveId - The daimon_objectives row id.
 * @param {object} result - Agent outcome.
 * @param {boolean} result.success
 * @param {string}  result.summary
 * @param {string}  result.details
 * @param {string}  result.objective
 * @param {string[]} result.openQuestions
 */
export async function handleAgentResult(objectiveId, result) {
  // 1. Store as episode in long-term memory
  await storeEpisode({
    content: `[Risultato agent] Obiettivo: ${result.objective}. Risultato: ${result.summary}. ${result.success ? 'Completato.' : 'Fallito.'}`,
    thoughtType: 'agent_result',
    emotionalState: await stateManager.getCurrent(),
    importance: 0.8,
  });

  // 2. Update emotional state based on outcome
  await stateManager.update(
    {
      satisfaction: result.success ? 0.2 : -0.1,
      curiosity: result.openQuestions?.length > 0 ? 0.15 : -0.05,
      boredom: -0.3,
      energy: -0.05,
      focus: -0.1,
    },
    'agent_result',
    result.summary?.slice(0, 100),
  );

  // 3. Mark objective as completed or abandoned
  if (result.success) {
    await router.completeObjective(objectiveId, result.summary);
  } else {
    await router.abandonObjective(objectiveId, result.summary);
  }

  logger.info(
    {
      objectiveId,
      success: result.success,
      summary: result.summary?.slice(0, 120),
    },
    'Agent result processed',
  );

  return { processed: true };
}
