import logger from '../../utils/logger.js';

export const readFeedDetailTool = {
  name: 'read_feed_detail',
  description:
    'Leggi il contenuto completo di un articolo o pagina web dato il suo URL. Utile per approfondire un titolo interessante da un feed.',
  input_schema: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: "L'URL dell'articolo da leggere",
      },
    },
    required: ['url'],
  },
};

export async function executeReadFeedDetail({ url }) {
  logger.debug({ url }, 'Fetching feed detail');

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Daimon/0.1 (research bot)',
        Accept: 'text/html,application/xhtml+xml,text/plain',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      return { error: `HTTP ${res.status}`, url };
    }

    const html = await res.text();

    // Extract text content — strip HTML tags, scripts, styles
    const text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 8000); // Limit to ~8K chars to keep agent context manageable

    logger.info({ url, chars: text.length }, 'Feed detail fetched');
    return { url, content: text, chars: text.length };
  } catch (err) {
    logger.error({ url, error: err.message }, 'Feed detail fetch failed');
    return { error: err.message, url };
  }
}
