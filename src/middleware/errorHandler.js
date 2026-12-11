const env = require('../config/env');
const logger = require('../config/logger');

/**
 * Centralized Express Error Handling Middleware.
 * Sanitizes error output to prevent internal stack trace leakage in production.
 */
function errorHandler(err, req, res, _next) {
  const reqLogger = req.log || logger;
  reqLogger.error(
    { err, method: req.method, url: req.originalUrl },
    'Unhandled request error'
  );

  // Mongoose Validation Error
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(val => val.message);
    return res.status(400).json({
      success: false,
      error: messages.join('. ')
    });
  }

  // Mongoose Bad ObjectId / CastError
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: `Invalid resource identifier format for field: ${err.path}`
    });
  }

  // MongoDB Duplicate Key Error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      error: `A record with this ${field} already exists.`
    });
  }

  // Malformed JSON Payload
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: 'Malformed JSON payload in request body.'
    });
  }

  // JWT Errors
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: Invalid or expired token.'
    });
  }

  // Default Internal Server Error
  const statusCode = err.status || err.statusCode || 500;
  const message = env.isProd ? 'Internal Server Error' : (err.message || 'Internal Server Error');

  return res.status(statusCode).json({
    success: false,
    error: message
  });
}

module.exports = errorHandler;
