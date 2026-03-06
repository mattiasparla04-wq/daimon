import { appendFile } from 'node:fs/promises';
import supabase from '../../utils/supabase.js';
import logger from '../../utils/logger.js';

const MESSAGES_FALLBACK_PATH = '/opt/daimon/workspace/messages.jsonl';

export const sendMessageTool = {
  name: 'send_message',
  description:
    "Lascia un messaggio per l'umano. Non è una chat — è un messaggio asincrono che l'umano leggerà quando vuole.",
  input_schema: {
    type: 'object',
    properties: {
      message: {
        type: 'string',
        description: 'Il contenuto del messaggio',
      },
      priority: {
        type: 'string',
        description: "Priorità: 'normal' o 'important' (default 'normal')",
      },
    },
    required: ['message'],
  },
};

export async function executeSendMessage({ message, priority = 'normal' }) {
  logger.debug({ messageLength: message.length, priority }, 'Sending message to human');

  const timestamp = new Date().toISOString();

  // Store in interactions table as outbound message
  try {
    const { error } = await supabase.from('daimon_interactions').insert({
      direction: 'outbound',
      content: `[${priority === 'important' ? 'IMPORTANTE' : 'MSG'}] ${message}`,
      emotional_context: { priority, source: 'agent_tool' },
    });

    if (error) throw error;

    logger.info({ priority, method: 'db' }, 'Message sent via database');
    return { sent: true, method: 'db', timestamp };
  } catch (dbError) {
    logger.warn(
      { error: dbError.message },
      'Database insert failed, falling back to file',
    );

    // Fallback: append to JSONL file
    try {
      const line = JSON.stringify({
        content: message,
        priority,
        read: false,
        created_at: timestamp,
      });

      await appendFile(MESSAGES_FALLBACK_PATH, line + '\n', 'utf-8');

      logger.info({ priority, method: 'file' }, 'Message saved to file fallback');
      return { sent: true, method: 'file', timestamp };
    } catch (fileError) {
      logger.error({ error: fileError.message }, 'Failed to send message');
      return { sent: false, error: fileError.message };
    }
  }
}
