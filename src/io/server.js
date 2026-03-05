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

  // WebSocket server on separate port
  const wss = new WebSocketServer({ port: config.server.wsPort });

  // CORS middleware (allow all origins for prototype)
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  // JSON body parser
  app.use(express.json());

  // Serve dashboard static files
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const dashboardDir = path.resolve(currentDir, '../../dashboard');
  app.use('/', express.static(dashboardDir));

  return { app, httpServer, wss };
}
