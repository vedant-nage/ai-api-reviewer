const express = require('express');
const router = express.Router();
const repoController = require('../controllers/repoController');
const requireAuth = require('../middleware/requireAuth');
const { scanLimiter } = require('../middleware/rateLimiter');

// All repo scan routes require authentication
router.post('/scan', requireAuth, scanLimiter, repoController.scanRepo);
router.get('/recent', requireAuth, repoController.getRecentScans);
router.get('/scan/:scanId/status', requireAuth, repoController.getScanStatus);

module.exports = router;
