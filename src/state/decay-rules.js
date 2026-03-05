export const DECAY_RULES = {
  energy: -0.01,
  curiosity: 0,
  boredom: +0.02,
  anxiety: -0.005,
  satisfaction: -0.01,
  focus: -0.01,
};

export const HOMEOSTASIS_FORCE = 0.005;

export const STATE_BOUNDS = { min: 0.05, max: 0.95 };
