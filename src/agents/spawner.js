import { run as runGraphileWorker, makeWorkerUtils } from 'graphile-worker';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import config from '../utils/config.js';
import logger from '../utils/logger.js';
import supabase from '../utils/supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const taskDir = join(__dirname, 'tasks');

let workerUtils = null;
let worker = null;

export const spawner = {
  /**
   * Initialize Graphile Worker: connect to Postgres and start polling for jobs.
   */
  async init() {
    workerUtils = await makeWorkerUtils({
      connectionString: config.database.url,
    });

    worker = await runGraphileWorker({
      connectionString: config.database.url,
      concurrency: 2,
      taskDirectory: taskDir,
      pollInterval: 5000,
    });

    logger.info({ taskDir }, 'Graphile Worker initialized');
  },

  /**
   * Enqueue a new agent job for the given objective.
   *
   * @param {object} objective - { id, description, reason, priority }
   * @param {object} state - Current DAIMON emotional state (passed as context).
   * @returns {object} The Graphile Worker job row.
   */
  async spawnAgent(objective, state) {
    const job = await workerUtils.addJob('run-agent', {
      objective: objective.description,
      reason: objective.reason,
      parentState: state,
      objectiveId: objective.id,
      budget: {
        maxSteps: 15,
        maxTokens: 50000,
        model: 'claude-sonnet-4-5-20250514',
      },
    });

    logger.info(
      { jobId: job.id, objective: objective.description },
      'Agent spawned',
    );
    return job;
  },

  /**
   * Return objectives currently in "active" status (i.e. being worked on by agents).
   */
  async getActive() {
    const { data, error } = await supabase
      .from('daimon_objectives')
      .select('id, description, created_at')
      .eq('status', 'active');

    if (error) {
      logger.error({ error }, 'Failed to query active objectives');
      return [];
    }

    return (data || []).map((o) => ({
      id: o.id,
      description: o.description,
      since: o.created_at,
    }));
  },

  /**
   * Gracefully stop the worker and release the utils connection.
   */
  async shutdown() {
    if (worker) {
      await worker.stop();
    }
    if (workerUtils) {
      await workerUtils.release();
    }
    logger.info('Graphile Worker stopped');
  },
};
