import Anthropic from '@anthropic-ai/sdk';
import { webSearchTool, executeWebSearch } from '../tools/web-search.js';
import { noteTakerTool, executeNoteTaker } from '../tools/note-taker.js';
import { reflectionTool, executeReflection } from '../tools/reflection.js';
import { writeFileTool, executeWriteFile } from '../tools/write-file.js';
import { readFeedDetailTool, executeReadFeedDetail } from '../tools/read-feed-detail.js';
import { codeExecuteTool, executeCodeExecute } from '../tools/code-execute.js';
import { sendMessageTool, executeSendMessage } from '../tools/send-message.js';
import { handleAgentResult } from '../result-handler.js';

const TOOL_MAP = {
  web_search: executeWebSearch,
  save_note: executeNoteTaker,
  self_reflect: executeReflection,
  write_file: executeWriteFile,
  read_feed_detail: executeReadFeedDetail,
  code_execute: executeCodeExecute,
  send_message: executeSendMessage,
};

const TOOL_DEFINITIONS = [
  webSearchTool, noteTakerTool, reflectionTool,
  writeFileTool, readFeedDetailTool, codeExecuteTool, sendMessageTool,
];

/**
 * Graphile Worker task — runs a full agentic loop for a single objective.
 *
 * The pattern: while(iterations < MAX) -> Claude call -> tool_use? ->
 * execute tool -> push result -> repeat. Bail after 3 consecutive errors.
 */
export default async function runAgent(payload, helpers) {
  const { objective, reason, parentState, budget, objectiveId } = payload;
  const { logger: gLogger } = helpers;

  const anthropic = new Anthropic(); // Uses ANTHROPIC_API_KEY env

  const systemPrompt = `Sei un agent di Daimon. Il tuo compito è esplorare un obiettivo che è emerso dal flusso di pensiero di Daimon.

Obiettivo: ${objective}
Motivo: ${reason}

Hai a disposizione dei tool. Usali quando serve.
Quando hai raggiunto una conclusione o hai raccolto abbastanza informazioni, termina con un messaggio finale che riassume cosa hai trovato.
Sii conciso ma completo.`;

  const messages = [
    { role: 'user', content: `Esplora questo obiettivo: ${objective}` },
  ];

  let iterations = 0;
  let consecutiveErrors = 0;
  let tokensUsed = 0;
  const maxIterations = budget?.maxSteps || 15;
  const maxTokens = budget?.maxTokens || 50000;
  const model = budget?.model || 'claude-sonnet-4-6';

  while (iterations < maxIterations && tokensUsed < maxTokens) {
    // --- Claude call ---
    let response;
    try {
      response = await anthropic.messages.create({
        model,
        system: systemPrompt,
        messages,
        tools: TOOL_DEFINITIONS,
        max_tokens: 2000,
      });
      consecutiveErrors = 0;
    } catch (error) {
      consecutiveErrors++;
      gLogger.error(`Agent error (${consecutiveErrors}/3): ${error.message}`);
      if (consecutiveErrors >= 3) {
        gLogger.error('3 consecutive errors, bailing out');
        break;
      }
      // Push error into context for self-healing
      messages.push({
        role: 'assistant',
        content: [
          {
            type: 'text',
            text: `Errore: ${error.message}. Provo un approccio diverso.`,
          },
        ],
      });
      messages.push({
        role: 'user',
        content: `L'ultima azione ha generato un errore: ${error.message}. Prova un approccio diverso o concludi con quello che hai.`,
      });
      iterations++;
      continue;
    }

    tokensUsed +=
      (response.usage?.input_tokens || 0) + (response.usage?.output_tokens || 0);

    // --- Check stop_reason ---

    if (response.stop_reason === 'end_turn') {
      // Agent finished naturally
      messages.push({ role: 'assistant', content: response.content });
      break;
    }

    if (response.stop_reason === 'tool_use') {
      messages.push({ role: 'assistant', content: response.content });

      // Execute all tool calls in this turn
      const toolResults = [];
      for (const block of response.content) {
        if (block.type === 'tool_use') {
          const executor = TOOL_MAP[block.name];
          let result;
          try {
            result = executor
              ? await executor(block.input)
              : { error: `Unknown tool: ${block.name}` };
            consecutiveErrors = 0;
          } catch (error) {
            result = { error: error.message };
            consecutiveErrors++;
            gLogger.error(`Tool ${block.name} error: ${error.message}`);
          }
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: JSON.stringify(result).slice(0, 4000), // Trim large results
          });
        }
      }
      messages.push({ role: 'user', content: toolResults });

      if (consecutiveErrors >= 3) {
        gLogger.error('3 consecutive tool errors, bailing');
        break;
      }
    }

    // max_tokens recovery: if truncated mid-response, try to salvage tool calls
    if (response.stop_reason === 'max_tokens') {
      const toolBlocks = response.content.filter((b) => b.type === 'tool_use');
      if (toolBlocks.length > 0) {
        messages.push({ role: 'assistant', content: response.content });
        const toolResults = [];
        for (const block of toolBlocks) {
          const executor = TOOL_MAP[block.name];
          try {
            const result = executor
              ? await executor(block.input)
              : { error: 'Unknown tool' };
            toolResults.push({
              type: 'tool_result',
              tool_use_id: block.id,
              content: JSON.stringify(result).slice(0, 4000),
            });
          } catch (error) {
            toolResults.push({
              type: 'tool_result',
              tool_use_id: block.id,
              content: JSON.stringify({ error: error.message }),
            });
          }
        }
        messages.push({ role: 'user', content: toolResults });
      } else {
        // No tool calls to salvage — treat as end
        messages.push({ role: 'assistant', content: response.content });
        break;
      }
    }

    iterations++;
  }

  // --- Extract final result from last assistant message ---
  const lastAssistant = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');
  const summaryText =
    lastAssistant?.content
      ?.filter((b) => b.type === 'text')
      ?.map((b) => b.text)
      ?.join('\n') || 'Agent completed without summary';

  const result = {
    success: consecutiveErrors < 3,
    summary: summaryText.slice(0, 500),
    details: summaryText,
    objective,
    openQuestions: [],
    tokensUsed,
    iterations,
  };

  // Handle result (update memory + state + objective)
  if (objectiveId) {
    await handleAgentResult(objectiveId, result);
  }

  gLogger.info(
    `Agent completed: ${iterations} iterations, ${tokensUsed} tokens, success=${result.success}`,
  );
  return result;
}
