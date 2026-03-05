// attention-filter.js — Filters feed items by semantic relevance to recent thoughts

import { cosineSimilarity } from '../utils/math.js';
import { embed, embedBatch } from '../memory/embed.js';
import { getRecent } from '../memory/store.js';
import logger from '../utils/logger.js';

/**
 * Filters a list of items by their semantic relevance to Daimon's recent thoughts.
 *
 * Uses batch embedding for efficiency: embeds all item texts in a single call
 * and compares them against a combined embedding of recent thoughts.
 *
 * @param {Array<{ title: string, snippet: string, [key: string]: any }>} items
 * @param {object} state - Current emotional state (6 state variables)
 * @param {number} threshold - Minimum cosine similarity to keep an item
 * @returns {Promise<Array<{ title: string, snippet: string, relevance: number, [key: string]: any }>>}
 */
export async function filterByRelevance(items, state, threshold) {
  if (!items || items.length === 0) return [];

  const recentThoughts = await getRecent(5);

  // No recent thoughts — return top 3 items unfiltered
  if (!recentThoughts || recentThoughts.length === 0) {
    logger.info(
      { itemsIn: items.length, threshold, itemsOut: Math.min(3, items.length) },
      'No recent thoughts — returning top items unfiltered',
    );
    return items.slice(0, 3).map((item) => ({ ...item, relevance: 0 }));
  }

  // Build a single text from recent thoughts and embed it
  const combinedText = recentThoughts.map((t) => t.content).join(' ');
  const thoughtEmbedding = await embed(combinedText);

  // Batch-embed all item texts at once
  const itemTexts = items.map((item) => `${item.title} ${item.snippet}`);
  const itemEmbeddings = await embedBatch(itemTexts);

  // Score each item by cosine similarity to recent thoughts
  const scored = items.map((item, i) => ({
    ...item,
    relevance: cosineSimilarity(thoughtEmbedding, itemEmbeddings[i]),
  }));

  // Filter by threshold, sort descending, take top 3
  const filtered = scored
    .filter((item) => item.relevance > threshold)
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 3);

  logger.info(
    { itemsIn: items.length, threshold, itemsOut: filtered.length },
    'Attention filter applied',
  );

  return filtered;
}
