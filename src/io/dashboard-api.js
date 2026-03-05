import { stateManager } from '../state/state-manager.js';
import { getRecent } from '../memory/store.js';
import { spawner } from '../agents/spawner.js';
import budget from '../router/budget.js';
import logger from '../utils/logger.js';

export function setupDashboardAPI(app) {
  // SSE endpoint — real-time state stream
  app.get('/api/stream', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });

    // Send state every 5 seconds
    const interval = setInterval(async () => {
      try {
        const state = await stateManager.getCurrent();
        const recent = await getRecent(1);
        const agents = await spawner.getActive();
        const dailyCost = await budget.getDailyCost();

        res.write(`data: ${JSON.stringify({
          type: 'update',
          state,
          lastThought: recent[0]?.content || null,
          lastThoughtAt: recent[0]?.created_at || null,
          activeAgents: agents,
          dailyCost,
          budgetLimit: (await import('../utils/config.js')).default.budget.dailyUsd,
        })}\n\n`);
      } catch (e) {
        logger.error({ error: e.message }, 'SSE update error');
      }
    }, 5000);

    req.on('close', () => clearInterval(interval));
  });

  // REST — current state
  app.get('/api/state', async (req, res) => {
    try {
      const state = await stateManager.getCurrent();
      res.json(state);
    } catch (e) {
      logger.error({ error: e.message }, 'GET /api/state error');
      res.status(500).json({ error: e.message });
    }
  });

  // REST — recent thoughts
  app.get('/api/thoughts', async (req, res) => {
    try {
      const limit = parseInt(req.query.limit, 10) || 50;
      const thoughts = await getRecent(limit);
      res.json(thoughts);
    } catch (e) {
      logger.error({ error: e.message }, 'GET /api/thoughts error');
      res.status(500).json({ error: e.message });
    }
  });

  // REST — active agents
  app.get('/api/agents', async (req, res) => {
    try {
      const agents = await spawner.getActive();
      res.json(agents);
    } catch (e) {
      logger.error({ error: e.message }, 'GET /api/agents error');
      res.status(500).json({ error: e.message });
    }
  });

  // REST — budget info
  app.get('/api/budget', async (req, res) => {
    try {
      const dailyCost = await budget.getDailyCost();
      const monthlyCost = await budget.getMonthlyTotal();
      const config = (await import('../utils/config.js')).default;
      res.json({
        daily: { spent: dailyCost, limit: config.budget.dailyUsd },
        monthly: { spent: monthlyCost, limit: config.budget.monthlyUsd },
      });
    } catch (e) {
      logger.error({ error: e.message }, 'GET /api/budget error');
      res.status(500).json({ error: e.message });
    }
  });

  // REST — health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'alive', uptime: process.uptime() });
  });
}
