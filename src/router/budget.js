import supabase from '../utils/supabase.js';
import config from '../utils/config.js';
import logger from '../utils/logger.js';

/** Cost per 1 M tokens, by model. */
const COSTS = {
  'claude-haiku-4-5-20251001': { input: 1.0, output: 5.0 },
  'claude-sonnet-4-5-20250514': { input: 3.0, output: 15.0 },
  'claude-opus-4-20250514': { input: 15.0, output: 75.0 },
};

/** In-memory cache of today's spend so we can do sync budget checks. */
let todayCache = { date: null, cost: 0 };

/** Return today's date as YYYY-MM-DD string. */
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

const budget = {
  /**
   * Record token usage for an LLM call.
   */
  async trackUsage(model, inputTokens, outputTokens) {
    const costs = COSTS[model];
    if (!costs) {
      logger.warn({ model }, 'Unknown model — cannot track cost');
      return;
    }

    const estimatedCost =
      (inputTokens / 1_000_000) * costs.input +
      (outputTokens / 1_000_000) * costs.output;

    const { error } = await supabase.rpc('increment_budget', {
      p_date: todayStr(),
      p_input_tokens: inputTokens,
      p_output_tokens: outputTokens,
      p_estimated_cost: estimatedCost,
      p_embedding_calls: 0,
    });

    if (error) {
      logger.error({ error }, 'increment_budget RPC failed');
      throw error;
    }

    todayCache.date = todayStr();
    todayCache.cost += estimatedCost;

    logger.debug(
      { model, inputTokens, outputTokens, estimatedCost, dailyTotal: todayCache.cost },
      'Usage tracked',
    );
  },

  /**
   * Record an embedding API call (cost is negligible, just track the count).
   */
  async trackEmbeddingCall() {
    const { error } = await supabase.rpc('increment_budget', {
      p_date: todayStr(),
      p_input_tokens: 0,
      p_output_tokens: 0,
      p_estimated_cost: 0,
      p_embedding_calls: 1,
    });

    if (error) {
      logger.error({ error }, 'trackEmbeddingCall RPC failed');
    }
  },

  /**
   * Get today's total estimated cost (cached where possible).
   */
  async getDailyCost() {
    if (todayCache.date === todayStr()) {
      return todayCache.cost;
    }

    const { data, error } = await supabase
      .from('daimon_budget')
      .select('estimated_cost_usd')
      .eq('date', todayStr())
      .single();

    if (error && error.code !== 'PGRST116') {
      // PGRST116 = no rows — that just means zero spend
      logger.error({ error }, 'getDailyCost query failed');
      throw error;
    }

    const cost = data?.estimated_cost_usd ?? 0;
    todayCache = { date: todayStr(), cost };
    return cost;
  },

  /**
   * Synchronous budget check using the in-memory cache.
   */
  isWithinBudget() {
    return todayCache.cost < config.budget.dailyUsd;
  },

  /**
   * Sum of estimated_cost_usd for the current calendar month.
   */
  async getMonthlyTotal() {
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const monthEnd = nextMonth.toISOString().slice(0, 10);

    const { data, error } = await supabase
      .from('daimon_budget')
      .select('estimated_cost_usd')
      .gte('date', monthStart)
      .lt('date', monthEnd);

    if (error) {
      logger.error({ error }, 'getMonthlyTotal query failed');
      throw error;
    }

    const total = (data || []).reduce(
      (sum, row) => sum + (row.estimated_cost_usd ?? 0),
      0,
    );

    logger.debug({ monthStart, total }, 'Monthly total calculated');
    return total;
  },
};

export default budget;
