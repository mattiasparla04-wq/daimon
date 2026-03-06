import config from './utils/config.js';
import logger from './utils/logger.js';
import { idleLoop } from './core/idle-loop.js';
import { stateManager } from './state/state-manager.js';
import { perceptionManager } from './perception/perception-manager.js';
import { spawner } from './agents/spawner.js';
import { createServers } from './io/server.js';
import { setupWebSocket } from './io/websocket.js';
import { setupDashboardAPI } from './io/dashboard-api.js';
import { setupPerceptionAPI } from './io/perception-api.js';
import router from './router/router.js';
import budget from './router/budget.js';
import supabase from './utils/supabase.js';

async function boot() {
  logger.info('=== DAIMON — The Living System ===');
  logger.info('Booting...');

  // 1. Verify Supabase connection
  const state = await stateManager.getCurrent();
  if (!state) {
    logger.fatal('Cannot read daimon_state. Run migrations first: node scripts/migrate.js');
    process.exit(1);
  }
  logger.info({ state }, 'State loaded');

  // 1b. Energy boost if Daimon is nearly dead
  if (state.energy < 0.15) {
    const boost = { energy: 0.4, boredom: -0.2, curiosity: 0.15 };
    await stateManager.update(boost, 'system_reboot', 'energy_boost_on_restart');
    logger.info(boost, 'Applied energy boost — Daimon was nearly depleted');
  }

  // 2. Initialize Graphile Worker (agent spawner)
  try {
    await spawner.init();
    logger.info('Agent spawner ready');
  } catch (err) {
    logger.warn({ error: err.message }, 'Graphile Worker init failed — agents disabled');
  }

  // 3. Create HTTP + WebSocket servers
  const { app, httpServer, wss } = await createServers();

  // 4. Setup API routes
  setupDashboardAPI(app);
  setupPerceptionAPI(app, config.perception.apiKey);

  // 5. Setup WebSocket handler
  setupWebSocket(wss, idleLoop);

  // 6. Wire idle loop events
  idleLoop.on('cycle', async (result) => {
    // After each cycle, gather perceptions for next cycle
    try {
      const currentState = await stateManager.getCurrent();
      const perceptions = await perceptionManager.gather(currentState);
      const activeAgents = await spawner.getActive();
      idleLoop.setContext({ perceptions, activeAgents });

      // If router said to spawn an agent, do it
      if (result.thought?.routerResult?.action === 'spawn') {
        const objectiveId = result.thought.routerResult.objectiveId;
        const state = result.state;
        // Fetch the objective from DB
        const { data: obj } = await supabase
          .from('daimon_objectives')
          .select('*')
          .eq('id', objectiveId)
          .single();

        if (obj) {
          await spawner.spawnAgent(obj, state);
          logger.info({ objective: obj.description }, 'Agent spawned for objective');
        }
      }
    } catch (err) {
      logger.error({ error: err.message }, 'Post-cycle processing error');
    }
  });

  idleLoop.on('error', (err) => {
    logger.error({ error: err.message }, 'Idle loop error');
  });

  // 7. Start HTTP server
  httpServer.listen(config.server.port, () => {
    logger.info({ port: config.server.port }, 'HTTP server listening');
  });

  // 8. Start the idle loop — Daimon begins to think
  logger.info('Starting idle loop — Daimon is waking up...');
  await idleLoop.start();

  // Log budget status
  const dailyCost = await budget.getDailyCost();
  logger.info({ dailyCost, limit: config.budget.dailyUsd }, 'Budget status');

  logger.info('=== DAIMON is alive ===');
}

// Graceful shutdown
async function shutdown(signal) {
  logger.info({ signal }, 'Shutdown signal received');

  idleLoop.stop();
  await spawner.shutdown();

  logger.info('Goodbye.');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', (err) => {
  logger.fatal({ error: err.message, stack: err.stack }, 'Uncaught exception');
  shutdown('uncaughtException');
});
process.on('unhandledRejection', (reason) => {
  logger.error({ reason: String(reason) }, 'Unhandled promise rejection');
});

boot().catch((err) => {
  logger.fatal({ error: err.message, stack: err.stack }, 'Boot failed');
  process.exit(1);
});
