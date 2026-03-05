import { stateManager } from '../state/state-manager.js';
import { storeEpisode, getRecent } from '../memory/store.js';
import { retrieveMemories } from '../memory/retrieve.js';
import { embed } from '../memory/embed.js';
import { buildInteractionPrompt } from '../core/prompt-builder.js';
import { callLLM } from '../utils/llm.js';
import { spawner } from '../agents/spawner.js';
import logger from '../utils/logger.js';

export function setupWebSocket(wss, idleLoop) {
  wss.on('connection', (ws) => {
    logger.info('Human connected via WebSocket');

    // Send current state on connect
    (async () => {
      const state = await stateManager.getCurrent();
      ws.send(JSON.stringify({ type: 'state', data: state }));
    })();

    ws.on('message', async (raw) => {
      try {
        const message = JSON.parse(raw.toString());

        if (message.type === 'chat') {
          // Pause idle loop
          const cyclePromise = idleLoop.pause();
          if (cyclePromise) await cyclePromise; // Wait for current cycle

          // Get context
          const state = await stateManager.getCurrent();
          const recentThoughts = await getRecent(10);
          const activeAgents = await spawner.getActive();
          const relevantMemories = await retrieveMemories(message.content, state, { limit: 5 });

          // Build interaction prompt
          const { system, userMessage } = buildInteractionPrompt({
            humanMessage: message.content,
            state,
            recentThoughts,
            relevantMemories,
            activeAgents,
          });

          // Call Sonnet for interactions (higher quality)
          const response = await callLLM({
            model: 'claude-sonnet-4-5-20250514',
            system,
            messages: [{ role: 'user', content: userMessage }],
            maxTokens: 1500,
          });

          const responseText = response.content[0].text;

          // Store interaction
          await storeEpisode({
            content: `[Interazione] Umano: "${message.content.slice(0, 200)}" → Daimon: "${responseText.slice(0, 200)}"`,
            thoughtType: 'interaction',
            emotionalState: state,
            importance: 0.9,
          });

          // Update state
          await stateManager.update({
            boredom: -0.3,
            energy: 0.1,
            curiosity: 0.1,
          }, 'external_input', message.content.slice(0, 100));

          // Reply
          ws.send(JSON.stringify({
            type: 'chat_response',
            data: {
              response: responseText,
              state: await stateManager.getCurrent(),
              wasThinkingAbout: recentThoughts[0]?.content || null,
            },
          }));

          // Resume idle loop
          idleLoop.resume();
        }
      } catch (error) {
        logger.error({ error: error.message }, 'WebSocket message error');
        ws.send(JSON.stringify({ type: 'error', data: { message: error.message } }));
        idleLoop.resume(); // Ensure loop resumes even on error
      }
    });

    ws.on('close', () => {
      logger.info('Human disconnected');
    });
  });
}
