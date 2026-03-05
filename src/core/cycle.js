import { stateManager } from '../state/state-manager.js';
import { storeEpisode, getRecent } from '../memory/store.js';
import { retrieveMemories } from '../memory/retrieve.js';
import { isNovel, getConsecutiveSkips } from '../memory/novelty.js';
import { buildIdlePrompt } from './prompt-builder.js';
import { computeEffects } from '../state/state-effects.js';
import { callLLM } from '../utils/llm.js';
import router from '../router/router.js';
import logger from '../utils/logger.js';

/** Module-level cycle counter. */
let cycleCount = 0;

/**
 * Run a single idle thinking cycle.
 *
 * @param {object} options
 * @param {Array}  options.perceptions - External perceptions for this cycle.
 * @param {Array}  options.activeAgents - Currently running agent tasks.
 * @returns {Promise<{ thought: object, state: object, effects: object, cycleCount: number }>}
 */
export async function runCycle({ perceptions = [], activeAgents = [] } = {}) {
  // 1. Apply natural decay
  await stateManager.applyDecay();

  // 2. Get current state
  const state = await stateManager.getCurrent();

  // 3. Get recent thoughts
  const recentThoughts = await getRecent(5);

  // 4. Retrieve relevant memories
  const relevantMemories = await retrieveMemories(
    recentThoughts[0]?.content || 'inizio',
    state,
  );

  // 5. Build prompt
  const { system, userMessage } = buildIdlePrompt({
    state,
    recentThoughts,
    relevantMemories,
    perceptions,
    activeAgents,
    isFirstCycle: cycleCount === 0,
  });

  // 6. Call LLM (Haiku)
  const response = await callLLM({
    model: 'claude-haiku-4-5-20251001',
    system,
    messages: [{ role: 'user', content: userMessage }],
    maxTokens: 800,
  });

  // 7. Parse JSON response with regex fallback
  let thought;
  try {
    const text = response.content[0].text;
    thought = JSON.parse(text);
  } catch (e) {
    const match = response.content[0].text.match(
      /"thought"\s*:\s*"([^"]*(?:\\"[^"]*)*)"/,
    );
    thought = {
      thought: match ? match[1] : response.content[0].text.slice(0, 200),
      stateChanges: {},
      emergingObjective: null,
      meta: null,
    };
    logger.warn({ error: e.message }, 'JSON parse failed, used regex fallback');
  }

  // 8. Novelty check and episode storage
  if (thought.thought) {
    const { novel, consecutiveSkips } = await isNovel(thought.thought);

    if (!novel) {
      logger.info({ consecutiveSkips }, 'Thought not novel, skipping store');

      // Boost boredom for repetitive thoughts
      await stateManager.update(
        { boredom: 0.05 },
        'idle_cycle',
        'repetitive_thought',
      );

      // After 3 consecutive skips, flag for topic injection
      if (consecutiveSkips >= 3) {
        thought.needsTopicInjection = true;
      }
    } else {
      // Store the episode
      await storeEpisode({
        content: thought.thought,
        thoughtType: 'idle',
        emotionalState: state,
        importance: thought.emergingObjective ? 0.8 : 0.5,
      });
    }
  }

  // 9. Apply state changes from the thought
  if (thought.stateChanges && Object.keys(thought.stateChanges).length > 0) {
    await stateManager.update(
      thought.stateChanges,
      'idle_cycle',
      thought.thought?.slice(0, 100),
    );
  }

  // 10. Evaluate emerging objective
  if (thought.emergingObjective) {
    const result = await router.evaluate(thought.emergingObjective, state);
    thought.routerResult = result;
  }

  // 11. Increment cycle counter
  cycleCount++;

  // 12. Compute effects for next interval
  const currentState = await stateManager.getCurrent();
  const effects = computeEffects(currentState);

  // 13. Log cycle summary
  logger.info(
    {
      cycleCount,
      thoughtSnippet: thought.thought?.slice(0, 80) || '(silenzio)',
      stateChanges: thought.stateChanges,
      nextIntervalMs: effects.cycleInterval,
      hasObjective: !!thought.emergingObjective,
      routerAction: thought.routerResult?.action,
    },
    'Cycle complete',
  );

  // 14. Return result
  return {
    thought,
    state: currentState,
    effects,
    cycleCount,
  };
}

/**
 * Get the current cycle count.
 */
export function getCycleCount() {
  return cycleCount;
}
