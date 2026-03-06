import supabase from '../utils/supabase.js';
import logger from '../utils/logger.js';
import { calculateThreshold } from './threshold.js';
import budget from './budget.js';

/** Track recent spawns for cooldown */
const recentSpawns = [];
const MAX_AGENTS_PER_HOUR = 3;

const router = {
  /**
   * Evaluate whether an objective should be spawned, saved, or rejected.
   *
   * @param {object} objective - { description, priority, reason }
   * @param {object} state - Current DAIMON state.
   * @returns {{ action: string, threshold?: number, objectiveId?: string }}
   */
  async evaluate(objective, state) {
    const threshold = calculateThreshold(state);

    // Cooldown — max N agents per hour
    const oneHourAgo = Date.now() - 3600000;
    const recentCount = recentSpawns.filter(t => t > oneHourAgo).length;
    if (recentCount >= MAX_AGENTS_PER_HOUR) {
      logger.info({ recentCount, max: MAX_AGENTS_PER_HOUR }, 'Agent cooldown — too many spawns this hour');
      return { action: 'cooldown' };
    }

    // Dedup — reject objectives that sound like recent ones (meta/self-referential)
    const metaKeywords = ['silenzio', 'interrompere', 'ciclo', 'auto-', 'ridondant', 'disattiv', 'spegn'];
    const isMeta = metaKeywords.some(kw => objective.description.toLowerCase().includes(kw));
    if (isMeta) {
      logger.info({ objective: objective.description.slice(0, 80) }, 'Rejected meta/self-referential objective');
      return { action: 'rejected_meta' };
    }

    // Below threshold — park the objective for later
    if (objective.priority < threshold) {
      const { data, error } = await supabase
        .from('daimon_objectives')
        .insert({
          description: objective.description,
          priority: objective.priority,
          reason: objective.reason,
          status: 'pending',
        })
        .select()
        .single();

      if (error) {
        logger.error({ error }, 'Failed to save pending objective');
        throw error;
      }

      logger.info(
        { id: data.id, priority: objective.priority, threshold },
        'Objective below threshold — saved as pending',
      );

      return { action: 'saved', threshold };
    }

    // Budget exceeded — save but don't spawn
    if (!budget.isWithinBudget()) {
      const { data, error } = await supabase
        .from('daimon_objectives')
        .insert({
          description: objective.description,
          priority: objective.priority,
          reason: objective.reason,
          status: 'pending',
        })
        .select()
        .single();

      if (error) {
        logger.error({ error }, 'Failed to save objective (budget exceeded)');
        throw error;
      }

      logger.warn(
        { id: data.id, dailyCost: budget.isWithinBudget() },
        'Budget exceeded — objective saved as pending',
      );

      return { action: 'budget_exceeded' };
    }

    // Green light — save as active, caller (cycle.js) will spawn the agent
    const { data, error } = await supabase
      .from('daimon_objectives')
      .insert({
        description: objective.description,
        priority: objective.priority,
        reason: objective.reason,
        status: 'active',
      })
      .select()
      .single();

    if (error) {
      logger.error({ error }, 'Failed to save active objective');
      throw error;
    }

    logger.info(
      { id: data.id, priority: objective.priority, threshold },
      'Objective approved — ready to spawn',
    );

    recentSpawns.push(Date.now());
    return { action: 'spawn', objectiveId: data.id };
  },

  /**
   * Retrieve pending objectives ordered by priority (highest first).
   */
  async getPendingObjectives(limit = 5) {
    const { data, error } = await supabase
      .from('daimon_objectives')
      .select('*')
      .eq('status', 'pending')
      .order('priority', { ascending: false })
      .limit(limit);

    if (error) {
      logger.error({ error }, 'Failed to get pending objectives');
      throw error;
    }

    return data;
  },

  /**
   * Mark an objective as completed with its result.
   */
  async completeObjective(id, result) {
    const { error } = await supabase
      .from('daimon_objectives')
      .update({
        status: 'completed',
        result,
        completed_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) {
      logger.error({ error, id }, 'Failed to complete objective');
      throw error;
    }

    logger.info({ id }, 'Objective completed');
  },

  /**
   * Mark an objective as abandoned with a reason.
   */
  async abandonObjective(id, reason) {
    const { error } = await supabase
      .from('daimon_objectives')
      .update({
        status: 'abandoned',
        result: reason,
      })
      .eq('id', id);

    if (error) {
      logger.error({ error, id }, 'Failed to abandon objective');
      throw error;
    }

    logger.info({ id, reason }, 'Objective abandoned');
  },
};

export default router;
