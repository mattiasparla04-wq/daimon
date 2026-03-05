import { storeEpisode } from '../../memory/store.js';
import logger from '../../utils/logger.js';

export const noteTakerTool = {
  name: 'save_note',
  description:
    "Salva una nota o un'osservazione nella memoria a lungo termine di Daimon.",
  input_schema: {
    type: 'object',
    properties: {
      content: { type: 'string', description: 'Il contenuto della nota' },
      importance: {
        type: 'number',
        description: 'Importanza da 0 a 1 (default 0.6)',
      },
    },
    required: ['content'],
  },
};

export async function executeNoteTaker({ content, importance = 0.6 }) {
  logger.debug({ contentLength: content.length, importance }, 'Saving agent note');

  const episode = await storeEpisode({
    content: `[Nota agent] ${content}`,
    thoughtType: 'agent_result',
    importance,
  });

  logger.info({ episodeId: episode?.id }, 'Agent note saved');
  return { saved: true, episodeId: episode?.id };
}
