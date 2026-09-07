const Redis = require('ioredis');
const env = require('./env');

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
    console.warn('[Redis Initial Connect Note]', err.message);
  });

  redisConnection.on('connect', () => console.log('[Redis] Connected successfully.'));
  redisConnection.on('error', (err) => console.error('[Redis Connection Error]', err.message));
}

module.exports = redisConnection;