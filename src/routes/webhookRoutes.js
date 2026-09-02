const express = require('express');
const router = express.Router();
const webhookController = require('../controllers/webhookController');
const { webhookLimiter } = require('../middleware/rateLimiter');

// Public Webhook Route (Rate-limited, HMAC verified in controller)
router.post('/github/webhook', webhookLimiter, webhookController.handleGitHubWebhook);

module.exports = router;
