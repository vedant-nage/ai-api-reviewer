const Redis = require('ioredis');
const env = require('./env');
const logger = require('./logger');

const isTest = process.env.NODE_ENV === 'test';

const redisOptions = {
  maxRetriesPerRequest: null, // Required by BullMQ
  enableReadyCheck: false,
  lazyConnect: true
};

const redisConnection = env.REDIS_URL
  ? new Redis(env.REDIS_URL, redisOptions)
  : new Redis({
      host: env.REDIS_HOST,
      port: env.REDIS_PORT,
      ...redisOptions
    });

if (!isTest) {
  redisConnection.connect().catch((err) => {
    logger.warn({ err }, 'Redis initial connection failed.');
  });

  redisConnection.on('connect', () => logger.info('Redis connected successfully.'));
  redisConnection.on('error', (err) => logger.error({ err }, 'Redis connection error.'));
}

module.exports = redisConnection;
