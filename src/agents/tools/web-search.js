import config from '../../utils/config.js';
import logger from '../../utils/logger.js';

export const webSearchTool = {
  name: 'web_search',
  description:
    'Cerca informazioni sul web. Usa quando hai bisogno di dati attuali o vuoi esplorare un argomento.',
  input_schema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'La query di ricerca' },
    },
    required: ['query'],
  },
};

export async function executeWebSearch({ query }) {
  logger.debug({ query }, 'Executing web search');

  // Use Brave Search API if key available, otherwise DuckDuckGo HTML
  if (config.braveSearch.apiKey) {
    const res = await fetch(
      'https://api.search.brave.com/res/v1/web/search?' +
        new URLSearchParams({ q: query, count: 5 }),
      {
        headers: {
          'X-Subscription-Token': config.braveSearch.apiKey,
          Accept: 'application/json',
        },
      },
    );
    const data = await res.json();
    const results = (data.web?.results || []).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: r.description,
    }));
    logger.info({ query, resultCount: results.length }, 'Brave search completed');
    return results;
  }

  // Fallback: DuckDuckGo instant answer API (limited but free)
  const res = await fetch(
    'https://api.duckduckgo.com/?' +
      new URLSearchParams({ q: query, format: 'json', no_html: 1 }),
  );
  const data = await res.json();
  const results = [];
  if (data.AbstractText) {
    results.push({
      title: data.Heading,
      snippet: data.AbstractText,
      url: data.AbstractURL,
    });
  }
  (data.RelatedTopics || []).slice(0, 5).forEach((t) => {
    if (t.Text) {
      results.push({
        title: t.Text.slice(0, 80),
        snippet: t.Text,
        url: t.FirstURL,
      });
    }
  });
  logger.info({ query, resultCount: results.length }, 'DuckDuckGo search completed');
  return results;
}
