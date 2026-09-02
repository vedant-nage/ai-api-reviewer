const { Queue } = require('bullmq');
const redisConnection = require('../config/redis');

const scanQueue = new Queue('scan-queue', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000
    },
    removeOnComplete: {
      count: 200,
      age: 24 * 3600 // 24 hours
    },
    removeOnFail: {
      count: 500,
      age: 7 * 24 * 3600 // 7 days
    }
  }
});

module.exports = { scanQueue };