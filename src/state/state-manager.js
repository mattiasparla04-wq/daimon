import supabase from '../utils/supabase.js';
import logger from '../utils/logger.js';
import { clamp } from '../utils/math.js';
import { DECAY_RULES, HOMEOSTASIS_FORCE, STATE_BOUNDS } from './decay-rules.js';

const STATE_VARS = ['energy', 'curiosity', 'boredom', 'anxiety', 'satisfaction', 'focus'];

export const stateManager = {
  /**
   * Fetch the current DAIMON state from the database.
   */
  async getCurrent() {
    const { data, error } = await supabase
      .from('daimon_state')
      .select('energy, curiosity, boredom, anxiety, satisfaction, focus')
      .single();

    if (error) {
      logger.error({ error }, 'Failed to fetch daimon state');
      throw error;
    }

    return data;
  },

  /**
   * Apply deltas to the current state, clamp, persist, and log.
   */
  async update(deltas, triggerType = 'idle_cycle', triggerDetail = '') {
    const current = await this.getCurrent();

    const newState = {};
    for (const key of STATE_VARS) {
      const delta = deltas[key] || 0;
      newState[key] = clamp(current[key] + delta, STATE_BOUNDS.min, STATE_BOUNDS.max);
    }

    const { error: updateError } = await supabase
      .from('daimon_state')
      .update(newState)
      .eq('id', '00000000-0000-0000-0000-000000000001');

    if (updateError) {
      logger.error({ error: updateError }, 'Failed to update daimon state');
      throw updateError;
    }

    const { error: logError } = await supabase
      .from('daimon_state_log')
      .insert({
        ...newState,
        trigger_type: triggerType,
        trigger_detail: triggerDetail,
      });

    if (logError) {
      logger.warn({ error: logError }, 'Failed to insert state log entry');
    }

    logger.debug({ triggerType, deltas, newState }, 'State updated');

    return newState;
  },

  /**
   * Apply natural decay and homeostasis pull toward 0.5.
   */
  async applyDecay() {
    const current = await this.getCurrent();

    const deltas = {};
    for (const key of STATE_VARS) {
      const decayDelta = DECAY_RULES[key] || 0;
      const homeostasisDelta = HOMEOSTASIS_FORCE * (0.5 - current[key]);
      deltas[key] = decayDelta + homeostasisDelta;
    }

    return this.update(deltas, 'decay');
  },
};
