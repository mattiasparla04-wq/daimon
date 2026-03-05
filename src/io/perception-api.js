import express from 'express';
import { perceptionManager } from '../perception/perception-manager.js';
import logger from '../utils/logger.js';

export function setupPerceptionAPI(app, apiKey) {
  // Auth middleware
  const authMiddleware = (req, res, next) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (token !== apiKey) {
      return res.status(401).json({ error: 'Invalid API key' });
    }
    next();
  };

  // POST /api/perception/eye — receive screenshot
  app.post('/api/perception/eye', authMiddleware, express.json({ limit: '10mb' }), (req, res) => {
    const { screenshot, device, timestamp } = req.body;
    if (!screenshot) return res.status(400).json({ error: 'screenshot (base64) required' });

    perceptionManager.queueScreenshot(screenshot, device || 'unknown');
    logger.info({ device }, 'Screenshot queued for processing');
    res.json({ queued: true, timestamp: timestamp || new Date().toISOString() });
  });
}
