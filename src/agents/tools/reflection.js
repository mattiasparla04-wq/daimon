import { getRecent } from '../../memory/store.js';
import { retrieveMemories } from '../../memory/retrieve.js';
import { stateManager } from '../../state/state-manager.js';
import logger from '../../utils/logger.js';

export const reflectionTool = {
  name: 'self_reflect',
  description:
    'Analizza la storia dei pensieri recenti e lo stato interno di Daimon. Utile per meta-cognizione.',
  input_schema: {
    type: 'object',
    properties: {
      topic: {
        type: 'string',
        description: 'Argomento su cui riflettere (opzionale)',
      },
      depth: {
        type: 'number',
        description: 'Quanti pensieri recenti analizzare (default 20)',
      },
    },
    required: [],
  },
};

export async function executeReflection({ topic, depth = 20 }) {
  logger.debug({ topic, depth }, 'Executing self-reflection');

  const state = await stateManager.getCurrent();
  const recentThoughts = await getRecent(depth);

  let topicMemories = [];
  if (topic) {
    topicMemories = await retrieveMemories(topic, state, { limit: 10 });
  }

  const result = {
    currentState: state,
    recentThoughts: recentThoughts.map((t) => ({
      content: t.content,
      type: t.thought_type,
      when: t.created_at,
    })),
    topicMemories: topicMemories.map((m) => ({
      content: m.content,
      similarity: m.adjustedScore || m.similarity,
      when: m.created_at,
    })),
    thoughtCount: recentThoughts.length,
    dominantTypes: countTypes(recentThoughts),
  };

  logger.info(
    { thoughtCount: result.thoughtCount, topicMemoryCount: topicMemories.length },
    'Self-reflection completed',
  );

  return result;
}

function countTypes(thoughts) {
  const counts = {};
  thoughts.forEach((t) => {
    counts[t.thought_type] = (counts[t.thought_type] || 0) + 1;
  });
  return counts;
}
