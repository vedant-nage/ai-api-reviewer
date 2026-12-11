const express = require('express');
const mongoose = require('mongoose');
const redisConnection = require('../config/redis');

const router = express.Router();

const DB_STATUS_MAP = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

const HEALTH_TIMEOUT_MS = 1500;

function withTimeout(promise, ms) {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error('Health check timed out')), ms);
    if (timerId.unref) {
      timerId.unref();
    }
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timerId);
  });
}

/**
 * GET /health and GET /api/v1/health
 * Verifies MongoDB and Redis connectivity and returns 200 (ok) or 503 (unhealthy).
 */
router.get('/', async (req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = DB_STATUS_MAP[dbState] || 'unknown';

  let dbHealthy = false;
  if (dbState === 1 && mongoose.connection.db) {
    try {
      await withTimeout(mongoose.connection.db.admin().ping(), HEALTH_TIMEOUT_MS);
      dbHealthy = true;
    } catch {
      dbHealthy = false;
    }
  }

  const redisStatus = redisConnection?.status || 'disconnected';
  let redisHealthy = false;
  if (redisConnection && redisStatus === 'ready') {
    try {
      const pong = await withTimeout(redisConnection.ping(), HEALTH_TIMEOUT_MS);
      redisHealthy = pong === 'PONG';
    } catch {
      redisHealthy = false;
    }
  }

  const healthy = dbHealthy && redisHealthy;

  return res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'unhealthy',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    services: {
      database: dbHealthy ? 'connected' : dbStatus,
      redis: redisHealthy ? 'ready' : redisStatus
    }
  });
});

module.exports = router;
