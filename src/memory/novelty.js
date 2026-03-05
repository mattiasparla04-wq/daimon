import { cosineSimilarity } from '../utils/math.js';
import { embed } from './embed.js';
import { getRecent } from './store.js';
import logger from '../utils/logger.js';

/** Tracks how many consecutive times a thought was deemed non-novel. */
let consecutiveSkips = 0;

/**
 * Determine whether a new text is sufficiently novel compared to recent episodes.
 *
 * @param {string} text - The candidate text to evaluate.
 * @param {number} threshold - Similarity above this value means "not novel" (default 0.92).
 * @returns {{ novel: boolean, maxSimilarity?: number, consecutiveSkips: number }}
 */
export async function isNovel(text, threshold = 0.92) {
  const recentEpisodes = await getRecent(5);

  if (!recentEpisodes || recentEpisodes.length === 0) {
    logger.debug('No recent episodes — treating as novel');
    return { novel: true, consecutiveSkips: 0 };
  }

  const newEmbedding = await embed(text);

  let maxSimilarity = -Infinity;

  for (const episode of recentEpisodes) {
    if (!episode.embedding) continue;
    const sim = cosineSimilarity(newEmbedding, episode.embedding);
    if (sim > maxSimilarity) {
      maxSimilarity = sim;
    }
  }

  if (maxSimilarity > threshold) {
    consecutiveSkips++;
    logger.debug(
      { maxSimilarity, threshold, consecutiveSkips },
      'Text is not novel — skipping',
    );
    return { novel: false, maxSimilarity, consecutiveSkips };
  }

  consecutiveSkips = 0;
  logger.debug(
    { maxSimilarity, threshold },
    'Text is novel',
  );
  return { novel: true, maxSimilarity, consecutiveSkips: 0 };
}

/**
 * Get the current number of consecutive novelty-check skips.
 */
export function getConsecutiveSkips() {
  return consecutiveSkips;
}

/**
 * Reset the consecutive-skip counter to zero.
 */
export function resetSkips() {
  consecutiveSkips = 0;
}
