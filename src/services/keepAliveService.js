const logger = require('../config/logger');

/**
 * Keep-Alive Service for Render Free Tier
 *
 * Render puts free-tier web services to sleep after 15 minutes of inactivity.
 * When deployed on Render, Render automatically populates the `RENDER_EXTERNAL_URL`
 * environment variable (e.g., https://ai-api-reviewer.onrender.com).
 *
 * This service automatically pings the /health endpoint every 14 minutes to
 * keep the instance warm and prevent cold starts.
 */
function initKeepAlive() {
  const externalUrl = process.env.RENDER_EXTERNAL_URL || process.env.KEEP_ALIVE_URL;

  if (!externalUrl) {
    return;
  }

  // Normalize target URL to /health
  const baseUrl = externalUrl.replace(/\/+$/, '');
  const targetUrl = baseUrl.endsWith('/health') ? baseUrl : `${baseUrl}/health`;

  // 14 minutes in milliseconds (Render sleep threshold is 15 minutes)
  const PING_INTERVAL_MS = 14 * 60 * 1000;

  logger.info({ targetUrl }, 'KeepAlive initialized; pinging /health every 14 minutes.');

  const intervalId = setInterval(async () => {
    try {
      const res = await fetch(targetUrl);
      logger.info({ targetUrl, status: res.status }, 'KeepAlive ping succeeded.');
    } catch (err) {
      logger.warn({ targetUrl, err }, 'KeepAlive ping failed.');
    }
  }, PING_INTERVAL_MS);

  // Allow Node process to exit gracefully without being held open by timer
  if (intervalId.unref) {
    intervalId.unref();
  }
}

module.exports = initKeepAlive;
