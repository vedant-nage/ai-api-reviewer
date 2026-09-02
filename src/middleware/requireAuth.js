const jwt = require('jsonwebtoken');
const env = require('../config/env');

/**
 * Authentication middleware that extracts and validates JWT from httpOnly cookie or Authorization header.
 * Attaches req.user = { userId, orgId } to request.
 * Returns 401 Unauthorized with standardized error format if missing or invalid.
 */
const requireAuth = (req, res, next) => {
  try {
    const token =
      req.cookies?.token ||
      req.cookies?.jwt ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.split(' ')[1]
        : null);

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: No authentication token provided. Please log in.'
      });
    }

    // Verify token using strictly validated JWT_SECRET (no hardcoded fallbacks)
    const decoded = jwt.verify(token, env.JWT_SECRET);

    if (!decoded || !decoded.userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Invalid token payload.'
      });
    }

    req.user = {
      userId: decoded.userId.toString(),
      orgId: decoded.orgId ? decoded.orgId.toString() : null
    };

    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Authentication token has expired. Please log in again.'
      });
    }

    return res.status(401).json({
      success: false,
      error: 'Unauthorized: Invalid authentication token.'
    });
  }
};

module.exports = requireAuth;
module.exports.requireAuth = requireAuth;
