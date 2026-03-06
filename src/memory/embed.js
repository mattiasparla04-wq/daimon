import config from '../utils/config.js';
import logger from '../utils/logger.js';
import budget from '../router/budget.js';

const OPENAI_URL = 'https://api.openai.com/v1/embeddings';
const MODEL = 'text-embedding-3-small';
const DIMENSIONS = 512;

/**
 * Embed a single text string via OpenAI.
 * Returns a 512-dimensional float array.
 */
export async function embed(text) {
  try {
    const response = await fetch(OPENAI_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.openai.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ input: [text], model: MODEL, dimensions: DIMENSIONS }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`OpenAI Embeddings API error ${response.status}: ${body}`);
    }

    const data = await response.json();
    await budget.trackEmbeddingCall();

    logger.debug({ chars: text.length }, 'Embedding generated');
    return data.data[0].embedding;
  } catch (err) {
    logger.error({ err, textLength: text.length }, 'embed() failed');
    throw err;
  }
}

/**
 * Embed an array of texts in a single batch call.
 * Returns an array of 512-dimensional float arrays (one per input text).
 */
export async function embedBatch(texts) {
  try {
    const response = await fetch(OPENAI_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.openai.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ input: texts, model: MODEL, dimensions: DIMENSIONS }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`OpenAI Embeddings API error ${response.status}: ${body}`);
    }

    const data = await response.json();
    await budget.trackEmbeddingCall();

    logger.debug({ count: texts.length }, 'Batch embedding generated');
    return data.data.map((d) => d.embedding);
  } catch (err) {
    logger.error({ err, count: texts.length }, 'embedBatch() failed');
    throw err;
  }
}
