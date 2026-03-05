// screen-observer.js — Processes screenshots sent via the perception API

import { callLLM } from '../utils/llm.js';
import logger from '../utils/logger.js';

/**
 * Sends a screenshot to Claude Haiku for visual interpretation.
 * Returns a brief Italian-language description of what the user is doing.
 *
 * @param {string} base64Image - JPEG image encoded as base64
 * @param {string} [device='unknown'] - Device identifier (e.g. 'laptop', 'phone')
 * @returns {Promise<{ description: string, device: string, timestamp: string }>}
 */
export async function processScreenshot(base64Image, device = 'unknown') {
  const response = await callLLM({
    model: 'claude-haiku-4-5-20251001',
    system:
      "Sei l'occhio di Daimon. Descrivi brevemente cosa vedi sullo schermo. " +
      'Concentrati su: cosa sta facendo l\'umano, quale applicazione usa, che contenuto c\'è. ' +
      'Rispondi in 2-3 frasi in italiano. Non descrivere elementi dell\'interfaccia in dettaglio.',
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: 'image/jpeg',
              data: base64Image,
            },
          },
          {
            type: 'text',
            text: `Screenshot dal dispositivo: ${device}. Cosa sta succedendo?`,
          },
        ],
      },
    ],
    maxTokens: 300,
  });

  const description = response.content[0].text;

  logger.info({ device }, 'Screenshot processed from device');

  return {
    description,
    device,
    timestamp: new Date().toISOString(),
  };
}
