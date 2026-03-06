import express from 'express';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { fileURLToPath } from 'url';
import path from 'path';
import config from '../utils/config.js';
import logger from '../utils/logger.js';

export async function createServers() {
  const app = express();
  const httpServer = createServer(app);

  // WebSocket server attached to the same HTTP server (no extra port needed)
  const wss = new WebSocketServer({ server: httpServer });

  // CORS middleware (allow all origins for prototype)
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  // JSON body parser (10MB for screenshot payloads)
  app.use(express.json({ limit: '10mb' }));

  // Serve dashboard static files
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const dashboardDir = path.resolve(currentDir, '../../dashboard');
  app.use('/', express.static(dashboardDir));

  return { app, httpServer, wss };
}
