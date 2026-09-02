const rateLimit = require('express-rate-limit');

/**
 * Strict rate limiter for authentication endpoints (login / signup)
 * Defends against credential stuffing and brute-force attacks.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // limit each IP to 15 auth requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many authentication attempts from this IP. Please try again in 15 minutes.'
  }
});

/**
 * Rate limiter for GitHub webhook endpoint
 * Defends against webhook flooding and worker starvation.
 */
const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // limit to 60 webhook events per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many webhook requests from this IP. Please slow down.'
  }
});

/**
 * Rate limiter for repository scan submissions
 * Prevents queue spamming and external API quota exhaustion.
 */
const scanLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // limit to 20 scan submissions per 15 minutes per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many repository scan requests. Please wait a few minutes before submitting another scan.'
  }
});

/**
 * General API rate limiter for all endpoints
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // limit each IP to 200 API requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'API rate limit exceeded. Please try again later.'
  }
});

module.exports = {
  authLimiter,
  webhookLimiter,
  scanLimiter,
  apiLimiter
};
