// feed-watcher.js — Watches RSS feeds and returns deduplicated items

import RssParser from 'rss-parser';
import logger from '../utils/logger.js';

const parser = new RssParser();

/** @type {{ items: Array, fetchedAt: number }} */
let feedCache = { items: [], fetchedAt: 0 };

const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

const FEED_SOURCES = [
  { url: 'https://hnrss.org/newest?points=50', source: 'hackernews' },
  { url: 'https://hnrss.org/best', source: 'hackernews' },
];

/**
 * Fetches RSS feeds, deduplicates, and caches results for 10 minutes.
 * Returns up to 30 items.
 *
 * @returns {Promise<Array<{
 *   title: string,
 *   link: string,
 *   source: string,
 *   snippet: string,
 *   publishedAt: string|undefined,
 * }>>}
 */
export async function fetchFeeds() {
  // Return cache if still fresh
  if (Date.now() - feedCache.fetchedAt < CACHE_TTL) {
    return feedCache.items;
  }

  const allItems = [];

  for (const { url, source } of FEED_SOURCES) {
    try {
      const feed = await parser.parseURL(url);
      for (const item of feed.items) {
        allItems.push({
          title: item.title || '',
          link: item.link || '',
          source,
          snippet: item.contentSnippet?.slice(0, 200) || '',
          publishedAt: item.isoDate,
        });
      }
    } catch (_err) {
      // Silently ignore feed errors — network may be unavailable
    }
  }

  // Deduplicate by link
  const seen = new Set();
  const unique = [];
  for (const item of allItems) {
    if (item.link && !seen.has(item.link)) {
      seen.add(item.link);
      unique.push(item);
    }
  }

  // Cap at 30 items
  const result = unique.slice(0, 30);

  feedCache = { items: result, fetchedAt: Date.now() };
  logger.info({ count: result.length }, 'Feeds fetched');

  return result;
}
