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

/**
 * GET /health and GET /api/v1/health
 * Lightweight health check endpoint for container orchestrators (Docker, Kubernetes, Render)
 * and uptime monitors (UptimeRobot, cron-job.org) to keep the service awake.
 */
router.get('/', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = DB_STATUS_MAP[dbState] || 'unknown';
  const redisStatus = redisConnection?.status || 'ready';

  return res.status(200).json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    services: {
      database: dbStatus,
      redis: redisStatus
    }
  });
});

module.exports = router;
