import supabase from '../utils/supabase.js';
import logger from '../utils/logger.js';
import { embed } from './embed.js';

/**
 * Store a new episode in long-term memory with its embedding.
 */
export async function storeEpisode({
  content,
  thoughtType = 'idle',
  emotionalState = null,
  importance = 0.5,
}) {
  const vector = await embed(content);

  const { data, error } = await supabase
    .from('daimon_episodes')
    .insert({
      content,
      embedding: vector,
      thought_type: thoughtType,
      emotional_state: emotionalState,
      importance,
    })
    .select()
    .single();

  if (error) {
    logger.error({ error, thoughtType }, 'Failed to store episode');
    throw error;
  }

  logger.info(
    { id: data.id, thoughtType, importance },
    'Episode stored',
  );

  return data;
}

/**
 * Retrieve the most recent episodes, ordered newest-first.
 */
export async function getRecent(limit = 5) {
  const { data, error } = await supabase
    .from('daimon_episodes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    logger.error({ error }, 'Failed to get recent episodes');
    throw error;
  }

  return data;
}
