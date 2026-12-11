const pino = require('pino');
const env = require('./env');

/**
 * Structured JSON logger powered by Pino.
 * Redacts sensitive authentication headers and cookies automatically.
 */
const logger = pino({
  level: env.LOG_LEVEL,
  base: {
    service: 'ai-api-reviewer',
    env: env.NODE_ENV
  },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]'
    ],
    censor: '[REDACTED]'
  },
  timestamp: pino.stdTimeFunctions.isoTime
});

module.exports = logger;
