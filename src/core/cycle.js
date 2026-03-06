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

/** Tracks consecutive cycles where thought was null/empty. */
let silentCycleCount = 0;

/** Max messages in the sliding window before consolidation. */
const MAX_CONVERSATION_MESSAGES = 40;

/** Messages to keep after consolidation (the most recent ones). */
const KEEP_AFTER_CONSOLIDATION = 10;

/**
 * Consolidate older messages into a summary to keep the conversation
 * window manageable. Keeps the last KEEP_AFTER_CONSOLIDATION messages
 * and summarizes everything before that into a single assistant message.
 *
 * @param {Array} history - The full conversation history (user/assistant pairs).
 * @returns {Array} Consolidated history.
 */
function consolidateHistory(history) {
  if (history.length <= MAX_CONVERSATION_MESSAGES) return history;

  // Find a cutoff that lands on a user message boundary (even index = user)
  let cutoff = history.length - KEEP_AFTER_CONSOLIDATION;
  // Ensure cutoff is even so recentMessages starts with a user message
  if (cutoff % 2 !== 0) cutoff++;
  if (cutoff <= 0) return history;

  const oldMessages = history.slice(0, cutoff);
  const recentMessages = history.slice(cutoff);

  // Extract thoughts from old assistant messages for the summary
  const oldThoughts = oldMessages
    .filter(m => m.role === 'assistant')
    .map(m => {
      try {
        const parsed = JSON.parse(m.content);
        return parsed.thought || null;
      } catch {
        return m.content.slice(0, 100);
      }
    })
    .filter(Boolean)
    .slice(-8); // Keep last 8 thought summaries

  // Build a consolidation pair (user + assistant) to maintain alternation
  const consolidationPair = [
    {
      role: 'user',
      content: JSON.stringify({
        _consolidamento: true,
        riassunto_cicli_precedenti: `Hai pensato per ${Math.floor(oldMessages.length / 2)} cicli. Ecco i tuoi ultimi pensieri prima di questo punto:`,
        pensieri_passati: oldThoughts,
      }),
    },
    {
      role: 'assistant',
      content: JSON.stringify({
        thought: `Ho consolidato i miei ${Math.floor(oldMessages.length / 2)} cicli precedenti. Continuo da qui.`,
        stateChanges: {},
        emergingObjective: null,
        meta: 'consolidamento memoria conversazionale',
      }),
    },
  ];

  logger.info(
    { oldCount: oldMessages.length, keptCount: recentMessages.length },
    'Conversation history consolidated',
  );

  return [...consolidationPair, ...recentMessages];
}

/**
 * Run a single idle thinking cycle with sliding window conversation.
 *
 * @param {object} options
 * @param {Array}  options.perceptions - External perceptions for this cycle.
 * @param {Array}  options.activeAgents - Currently running agent tasks.
 * @param {Array}  options.conversationHistory - Ongoing conversation history.
 * @returns {Promise<{ thought: object, state: object, effects: object, cycleCount: number, conversationHistory: Array }>}
 */
export async function runCycle({ perceptions = [], activeAgents = [], conversationHistory = [] } = {}) {
  // 1. Apply natural decay
  await stateManager.applyDecay();

  // 2. Get current state
  const state = await stateManager.getCurrent();

  // 3. Get recent thoughts (only used for memory retrieval and first-cycle context)
  const recentThoughts = await getRecent(5);

  // 4. Retrieve relevant memories
  const relevantMemories = await retrieveMemories(
    recentThoughts[0]?.content || 'inizio',
    state,
  );

  // 5. Build prompt
  const { system, userMessage } = buildIdlePrompt({
    state,
    recentThoughts: conversationHistory.length > 4 ? [] : recentThoughts, // Skip if conversation has enough context
    relevantMemories,
    perceptions,
    activeAgents,
    isFirstCycle: cycleCount === 0,
    silentCycles: silentCycleCount,
  });

  // 6. Build sliding window messages
  //    Append the new user message to the ongoing conversation
  const updatedHistory = [...conversationHistory, { role: 'user', content: userMessage }];

  // 7. Call LLM (Haiku) with full conversation history
  const response = await callLLM({
    model: 'claude-haiku-4-5-20251001',
    system,
    messages: updatedHistory,
    maxTokens: 800,
  });

  // 8. Parse JSON response — strip markdown fences if present
  let thought;
  try {
    let text = response.content[0].text.trim();
    // Strip markdown fences: find first { and last }
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace > 0 && lastBrace > firstBrace) {
      text = text.slice(firstBrace, lastBrace + 1);
    }
    // Fix common LLM JSON quirks: +0.08 → 0.08
    text = text.replace(/:\s*\+(\d)/g, ': $1');
    thought = JSON.parse(text);
  } catch (e) {
    // Regex fallback: extract individual fields
    const raw = response.content[0].text;
    const thoughtMatch = raw.match(/"thought"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const objMatch = raw.match(/"emergingObjective"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    const stateMatch = raw.match(/"stateChanges"\s*:\s*(\{[^}]*\})/);
    let stateChanges = {};
    if (stateMatch) {
      try { stateChanges = JSON.parse(stateMatch[1]); } catch (_) {}
    }
    thought = {
      thought: thoughtMatch ? thoughtMatch[1] : raw.slice(0, 200),
      stateChanges,
      emergingObjective: objMatch ? objMatch[1] : null,
      meta: null,
    };
    logger.warn({ error: e.message }, 'JSON parse failed, used regex fallback');
  }

  // 9. Novelty check and episode storage
  if (thought.thought) {
    silentCycleCount = 0; // Reset silent counter on real thought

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
  } else {
    // Null/empty thought — Daimon is silent. Count as stagnation.
    silentCycleCount++;
    logger.info({ silentCycleCount }, 'Silent thought — Daimon chose silence');

    await stateManager.update(
      { boredom: 0.08, energy: 0.02 },
      'idle_cycle',
      'silent_thought_stagnation',
    );
  }

  // 10. Apply state changes from the thought
  if (thought.stateChanges && Object.keys(thought.stateChanges).length > 0) {
    await stateManager.update(
      thought.stateChanges,
      'idle_cycle',
      thought.thought?.slice(0, 100),
    );
  }

  // 11. Evaluate emerging objective
  if (thought.emergingObjective) {
    const result = await router.evaluate(thought.emergingObjective, state);
    thought.routerResult = result;
  }

  // 12. Increment cycle counter
  cycleCount++;

  // 13. Compute effects for next interval
  const currentState = await stateManager.getCurrent();
  const effects = computeEffects(currentState);

  // 14. Append assistant response to conversation history (skip silent responses)
  let finalHistory;
  if (thought.thought) {
    const assistantContent = response.content[0].text;
    updatedHistory.push({ role: 'assistant', content: assistantContent });
    // 15. Consolidate if history is too long
    finalHistory = consolidateHistory(updatedHistory);
  } else {
    // Silent response — don't pollute the conversation with empty exchanges
    // Remove the last user message we just added (since there's no meaningful assistant reply)
    finalHistory = conversationHistory; // Keep the previous history as-is
  }

  // 16. Log cycle summary
  logger.info(
    {
      cycleCount,
      thoughtSnippet: thought.thought?.slice(0, 80) || '(silenzio)',
      stateChanges: thought.stateChanges,
      nextIntervalMs: effects.cycleInterval,
      hasObjective: !!thought.emergingObjective,
      routerAction: thought.routerResult?.action,
      conversationLength: finalHistory.length,
    },
    'Cycle complete',
  );

  // 17. Return result with updated conversation history
  return {
    thought,
    state: currentState,
    effects,
    cycleCount,
    conversationHistory: finalHistory,
  };
}

/**
 * Get the current cycle count.
 */
export function getCycleCount() {
  return cycleCount;
}
