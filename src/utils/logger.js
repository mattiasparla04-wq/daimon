import pino from 'pino';
import config from './config.js';

const logger = pino({
  level: config.nodeEnv === 'production' ? 'info' : 'debug',
  ...(config.nodeEnv !== 'production' && {
    transport: {
      target: 'pino-pretty',
    },
  }),
});

export default logger;
