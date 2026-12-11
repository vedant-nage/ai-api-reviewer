const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Organization = require('../models/Organization');

const COOKIE_NAME = 'token';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
};

// RFC 5322 compliant email regex pattern
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

function generateToken(userId, orgId) {
  return jwt.sign(
    {
      userId: userId.toString(),
      orgId: orgId ? orgId.toString() : null
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * POST /api/v1/auth/signup
 * Body: { email, password }
 */
exports.signup = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email and password are required.'
      });
    }

    const trimmedEmail = String(email).trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 254) {
      return res.status(400).json({
        success: false,
        error: 'Please provide a valid email address.'
      });
    }

    if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
      return res.status(400).json({
        success: false,
        error: 'Password must be between 6 and 72 characters long.'
      });
    }

    const existingUser = await User.findOne({ email: trimmedEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email address already exists.'
      });
    }

    // Hash password with bcrypt cost factor 12
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    // Auto-create default Organization for the user
    const orgName = trimmedEmail.split('@')[0] || 'Default Org';
    const org = await Organization.create({
      name: orgName,
      monthlyScanLimit: 50,
      scansUsedThisMonth: 0
    });

    // Create User record linked to Org
    const user = await User.create({
      email: trimmedEmail,
      passwordHash,
      orgId: org._id
    });

    const token = generateToken(user._id, org._id);
    res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS);

    return res.status(201).json({
      success: true,
      user: {
        id: user._id.toString(),
        email: user.email
      },
      org: {
        id: org._id.toString(),
        name: org.name
      }
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/v1/auth/login
 * Body: { email, password }
 */
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email and password are required.'
      });
    }

    const trimmedEmail = String(email).trim().toLowerCase();

    const user = await User.findOne({ email: trimmedEmail }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.'
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.'
      });
    }

    let org = null;
    if (user.orgId) {
      org = await Organization.findById(user.orgId);
    }

    if (!org) {
      const orgName = trimmedEmail.split('@')[0] || 'Default Org';
      org = await Organization.create({
        name: orgName,
        monthlyScanLimit: 50,
        scansUsedThisMonth: 0
      });
      user.orgId = org._id;
      await user.save();
    }

    const token = generateToken(user._id, org._id);
    res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS);

    return res.status(200).json({
      success: true,
      user: {
        id: user._id.toString(),
        email: user.email
      },
      org: {
        id: org._id.toString(),
        name: org.name
      }
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/v1/auth/logout
 */
exports.logout = (req, res) => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/'
  });

  return res.status(200).json({
    success: true,
    message: 'Logged out successfully'
  });
};

/**
 * GET /api/v1/auth/me
 */
exports.getMe = async (req, res, _next) => {
  const token =
    req.cookies?.token ||
    req.cookies?.jwt ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.split(' ')[1]
      : null);

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: Not logged in.'
    });
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);

    if (!decoded || !decoded.userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Invalid token payload.'
      });
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      res.clearCookie(COOKIE_NAME);
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: User account not found.'
      });
    }

    let org = null;
    if (decoded.orgId || user.orgId) {
      org = await Organization.findById(decoded.orgId || user.orgId);
    }

    if (!org) {
      const orgName = user.email.split('@')[0] || 'Default Org';
      org = await Organization.create({
        name: orgName,
        monthlyScanLimit: 50,
        scansUsedThisMonth: 0
      });
      user.orgId = org._id;
      await user.save();
    }

    return res.status(200).json({
      success: true,
      user: {
        id: user._id.toString(),
        email: user.email
      },
      org: {
        id: org._id.toString(),
        name: org.name
      }
    });
  } catch (_error) {
    res.clearCookie(COOKIE_NAME);
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: Session expired or invalid token.'
    });
  }
};
