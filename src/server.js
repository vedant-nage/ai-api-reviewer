const env = require('./config/env');
const logger = require('./config/logger');
const connectDB = require('./config/db');
const app = require('./app');
const initKeepAlive = require('./services/keepAliveService');

const PORT = env.PORT;
const SHUTDOWN_TIMEOUT_MS = 10000;

const startServer = async () => {
  try {
    // 1. Connect to MongoDB
    await connectDB();

    // 2. Start BullMQ worker (runs in-process with API server)
    const scanWorker = require('./queues/scanWorker');

    // 3. Start HTTP server
    const server = app.listen(PORT, () => {
      logger.info(
        { port: PORT, mode: env.NODE_ENV },
        `AI API Reviewer running in ${env.NODE_ENV} mode on port ${PORT}`
      );

      initKeepAlive();
    });

    let isShuttingDown = false;

    const handleShutdown = async (signal) => {
      if (isShuttingDown) {
        return;
      }
      isShuttingDown = true;

      logger.info({ signal }, 'Received shutdown signal. Starting graceful shutdown...');

      const forceExitTimer = setTimeout(() => {
        logger.error({ signal }, 'Graceful shutdown timed out; forcing exit.');
        process.exit(1);
      }, SHUTDOWN_TIMEOUT_MS);
      if (forceExitTimer.unref) {
        forceExitTimer.unref();
      }

      try {
        // 1. Stop accepting new HTTP connections and wait for in-flight requests
        await new Promise((resolve, reject) => {
          server.close((err) => (err ? reject(err) : resolve()));
          if (typeof server.closeIdleConnections === 'function') {
            server.closeIdleConnections();
          }
        });
        logger.info('HTTP server closed.');

        // 2. Close BullMQ worker gracefully (wait for active jobs)
        if (scanWorker && typeof scanWorker.close === 'function') {
          await scanWorker.close();
          logger.info('BullMQ worker closed.');
        }

        // 3. Close MongoDB connection
        const mongoose = require('mongoose');
        if (mongoose.connection.readyState !== 0) {
          await mongoose.connection.close(false);
          logger.info('MongoDB connection closed.');
        }

        // 4. Close Redis connection
        const redis = require('./config/redis');
        if (redis && redis.status !== 'end') {
          await redis.quit();
          logger.info('Redis connection closed.');
        }

        clearTimeout(forceExitTimer);
        process.exit(0);
      } catch (err) {
        clearTimeout(forceExitTimer);
        logger.error({ err }, 'Error during graceful shutdown.');
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
    process.on('SIGINT', () => handleShutdown('SIGINT'));

    return server;
  } catch (error) {
    logger.error({ err: error }, 'Server startup failed.');
    process.exit(1);
  }
};

startServer();
