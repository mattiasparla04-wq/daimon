// perception-manager.js — Orchestrates all perception sources for each idle cycle

import { getAmbientData } from './ambient-sensors.js';
import { fetchFeeds } from './feed-watcher.js';
import { filterByRelevance } from './attention-filter.js';
import { processScreenshot } from './screen-observer.js';
import { storeEpisode } from '../memory/store.js';
import logger from '../utils/logger.js';

/** @type {Array<{ base64: string, device: string }>} */
let pendingScreenshots = [];

let lastFeedScan = 0;
const FEED_SCAN_INTERVAL = 10 * 60 * 1000; // 10 minutes

export const perceptionManager = {
  /**
   * Queues a screenshot for processing on the next gather() cycle.
   * Synchronous — does not await anything.
   *
   * @param {string} base64 - JPEG image encoded as base64
   * @param {string} device - Device identifier
   */
  queueScreenshot(base64, device) {
    pendingScreenshots.push({ base64, device });
  },

  /**
   * Main perception method — called each idle cycle.
   * Gathers ambient data, processes queued screenshots, and scans feeds.
   *
   * @param {object} state - Current emotional state (6 state variables)
   * @returns {Promise<{
   *   ambient: object,
   *   screens: Array<{ description: string, device: string, timestamp: string }>,
   *   feeds: Array<{ title: string, source: string, relevance: number }>,
   * }>}
   */
  async gather(state) {
    // 1. Ambient data (always)
    const ambientData = await getAmbientData();

    // 2. Process queued screenshots
    const screenResults = [];
    while (pendingScreenshots.length > 0) {
      const { base64, device } = pendingScreenshots.shift();
      try {
        const result = await processScreenshot(base64, device);
        screenResults.push(result);

        // Store as perception episode
        await storeEpisode({
          content: `[Percezione visiva - ${device}] ${result.description}`,
          thoughtType: 'perception',
          emotionalState: state,
          importance: 0.6,
        });
      } catch (e) {
        logger.error({ error: e.message }, 'Screenshot processing failed');
      }
    }

    // 3. Scan feeds (if interval elapsed)
    let feedPerceptions = [];
    if (Date.now() - lastFeedScan > FEED_SCAN_INTERVAL) {
      const feeds = await fetchFeeds();
      const attentionThreshold = 0.4;
      feedPerceptions = await filterByRelevance(feeds, state, attentionThreshold);
      lastFeedScan = Date.now();

      // Store interesting feed items as perceptions
      for (const item of feedPerceptions) {
        await storeEpisode({
          content: `[Feed - ${item.source}] ${item.title}: ${item.snippet}`,
          thoughtType: 'perception',
          emotionalState: state,
          importance: 0.4,
        });
      }
    }

    // 4. Return aggregated perceptions
    return {
      ambient: ambientData,
      screens: screenResults,
      feeds: feedPerceptions.map((f) => ({
        title: f.title,
        source: f.source,
        relevance: f.relevance,
      })),
    };
  },
};
