import Anthropic from '@anthropic-ai/sdk';
import config from './config.js';
import logger from './logger.js';
import budget from '../router/budget.js';

const anthropic = new Anthropic({ apiKey: config.anthropic.apiKey });

const COSTS = {
  'claude-haiku-4-5-20251001': { input: 1.0, output: 5.0 },
  'claude-sonnet-4-5-20250514': { input: 3.0, output: 15.0 },
  'claude-opus-4-20250514': { input: 15.0, output: 75.0 },
};

/**
 * Call the Anthropic Messages API with budget enforcement.
 */
export async function callLLM({ model, system, messages, tools, maxTokens = 1024 }) {
  if (!budget.isWithinBudget()) {
    throw new Error('Daily budget exceeded');
  }

  const response = await anthropic.messages.create({
    model,
    system,
    messages,
    tools,
    max_tokens: maxTokens,
  });

  await budget.trackUsage(model, response.usage.input_tokens, response.usage.output_tokens);

  logger.info({
    model,
    input_tokens: response.usage.input_tokens,
    output_tokens: response.usage.output_tokens,
  }, 'LLM call completed');

  return response;
}

/**
 * Rough token estimate: ~4 characters per token.
 */
export function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

/**
 * Estimate USD cost for a given model and token counts.
 */
export function estimateCost(model, inputTokens, outputTokens) {
  const cost = COSTS[model];
  if (!cost) return 0;

  return (inputTokens / 1_000_000) * cost.input + (outputTokens / 1_000_000) * cost.output;
}
