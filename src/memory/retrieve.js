import supabase from '../utils/supabase.js';
import logger from '../utils/logger.js';
import { cosineSimilarity } from '../utils/math.js';
import { embed } from './embed.js';

/**
 * Retrieve and re-rank memories based on semantic similarity and emotional state.
 *
 * @param {string} queryText - Natural-language query to search for.
 * @param {object} state - Current DAIMON state (energy, curiosity, boredom, anxiety, satisfaction, focus).
 * @param {object} options - Retrieval options.
 * @returns {Array} Top re-ranked memory rows.
 */
export async function retrieveMemories(queryText, state, options = {}) {
  const {
    limit = 10,
    matchThreshold = 0.5,
    matchCount = 20,
  } = options;

  const queryEmbedding = await embed(queryText);

  const { data: candidates, error } = await supabase.rpc('match_episodes', {
    query_embedding: queryEmbedding,
    match_threshold: matchThreshold,
    match_count: matchCount,
  });

  if (error) {
    logger.error({ error }, 'match_episodes RPC failed');
    throw error;
  }

  if (!candidates || candidates.length === 0) {
    logger.debug('No matching memories found');
    return [];
  }

  // Re-rank based on emotional state and recency
  const scored = candidates.map((m) => {
    let score = m.similarity; // base score from pgvector

    // Anxiety resonance: surface memories formed during high-anxiety moments
    if (state.anxiety > 0.6 && m.emotional_state?.anxiety) {
      score += 0.2 * m.emotional_state.anxiety;
    }

    // Curiosity boost: favour diversity when curious
    if (state.curiosity > 0.7) {
      score += (1 - m.similarity) * 0.15;
    }

    // Recency bias: slight boost for fresh memories, decaying over hours
    const hoursAgo =
      (Date.now() - new Date(m.created_at).getTime()) / 3_600_000;
    score += Math.max(0, 0.1 - hoursAgo * 0.001);

    return { ...m, adjustedScore: score };
  });

  scored.sort((a, b) => b.adjustedScore - a.adjustedScore);

  const topMemories = scored.slice(0, limit);

  logger.debug(
    {
      candidateCount: candidates.length,
      returnedCount: topMemories.length,
      topScore: topMemories[0]?.adjustedScore,
    },
    'Memories retrieved and re-ranked',
  );

  return topMemories;
}
