import { EventEmitter } from 'node:events';
import { runCycle, getCycleCount } from './cycle.js';
import { computeEffects } from '../state/state-effects.js';
import { stateManager } from '../state/state-manager.js';
import { randomJitter } from '../utils/math.js';
import logger from '../utils/logger.js';

class IdleLoop extends EventEmitter {
  constructor() {
    super();
    this.running = false;
    this.paused = false;
    this.timer = null;
    this.cyclePromise = null;
    this.currentPerceptions = [];
    this.currentActiveAgents = [];
    /** Sliding window conversation history — persists across cycles */
    this.conversationHistory = [];
  }

  /**
   * Start the idle loop. Fetches initial state to compute the first interval,
   * then schedules the first cycle.
   */
  async start() {
    this.running = true;
    this.paused = false;

    logger.info('Daimon idle loop started');

    const state = await stateManager.getCurrent();
    const effects = computeEffects(state);
    this._scheduleNext(effects.cycleInterval);

    this.emit('started');
  }

  /**
   * Schedule the next cycle after intervalMs (with jitter).
   */
  _scheduleNext(intervalMs) {
    if (!this.running || this.paused) return;

    this.timer = setTimeout(
      () => this._runCycle(),
      randomJitter(intervalMs),
    );
  }

  /**
   * Execute a single cycle and schedule the next one.
   * Passes and receives the sliding window conversation history.
   */
  async _runCycle({ perceptions, activeAgents } = {}) {
    if (this.paused) return;

    try {
      this.cyclePromise = runCycle({
        perceptions: perceptions || this.currentPerceptions,
        activeAgents: activeAgents || this.currentActiveAgents,
        conversationHistory: this.conversationHistory,
      });

      const result = await this.cyclePromise;
      this.cyclePromise = null;

      // Update the persistent conversation history from the cycle result
      this.conversationHistory = result.conversationHistory || [];

      this.emit('cycle', result);

      // Schedule next cycle based on the effects computed from the new state
      const nextInterval = result.effects.cycleInterval;
      this._scheduleNext(nextInterval);
    } catch (error) {
      this.cyclePromise = null;
      logger.error({ error: error.message, stack: error.stack }, 'Cycle error');
      this.emit('error', error);

      // On error, keep conversation history but retry after 60 seconds
      this._scheduleNext(60000);
    }
  }

  /**
   * Pause the idle loop. If a cycle is currently running,
   * returns a promise that resolves when it completes.
   *
   * @returns {Promise|undefined} The running cycle promise, if any.
   */
  pause() {
    this.paused = true;

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    logger.info('Idle loop paused');
    this.emit('paused');

    return this.cyclePromise || undefined;
  }

  /**
   * Resume the idle loop after a pause.
   */
  async resume() {
    this.paused = false;

    logger.info('Idle loop resumed');

    const state = await stateManager.getCurrent();
    const effects = computeEffects(state);
    this._scheduleNext(effects.cycleInterval);

    this.emit('resumed');
  }

  /**
   * Stop the idle loop entirely.
   */
  stop() {
    this.running = false;
    this.paused = false;

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    logger.info('Idle loop stopped');
    this.emit('stopped');
  }

  /**
   * Set external context that will be passed to each cycle.
   *
   * @param {object} context
   * @param {Array}  context.perceptions - External perceptions.
   * @param {Array}  context.activeAgents - Currently running agent tasks.
   */
  setContext({ perceptions, activeAgents } = {}) {
    if (perceptions !== undefined) this.currentPerceptions = perceptions;
    if (activeAgents !== undefined) this.currentActiveAgents = activeAgents;
  }

  /**
   * Reset the conversation history (e.g. after a long pause or restart).
   * Daimon "wakes up fresh" but retains episodic memory in the DB.
   */
  resetConversation() {
    this.conversationHistory = [];
    logger.info('Conversation history reset — fresh window');
  }

  /**
   * Get the current status of the idle loop.
   *
   * @returns {{ running: boolean, paused: boolean, cycleCount: number, conversationLength: number }}
   */
  getStatus() {
    return {
      running: this.running,
      paused: this.paused,
      cycleCount: getCycleCount(),
      conversationLength: this.conversationHistory.length,
    };
  }
}

export const idleLoop = new IdleLoop();
