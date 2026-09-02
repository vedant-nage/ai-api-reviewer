const jwt = require('jsonwebtoken');
const env = require('../src/config/env');
const requireAuth = require('../src/middleware/requireAuth');
const dashboardController = require('../src/controllers/dashboardController');
const repoController = require('../src/controllers/repoController');

describe('Authentication & IDOR / Access Control Middleware', () => {
  test('requireAuth should reject requests without token with 401', () => {
    const req = { cookies: {}, headers: {} };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, error: expect.stringContaining('Unauthorized') })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('requireAuth should accept valid JWT and attach req.user', () => {
    const userId = '507f1f77bcf86cd799439011';
    const orgId = '507f1f77bcf86cd799439022';
    const token = jwt.sign({ userId, orgId }, env.JWT_SECRET, { expiresIn: '1h' });

    const req = {
      cookies: { token },
      headers: {}
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toBeDefined();
    expect(req.user.userId).toBe(userId);
    expect(req.user.orgId).toBe(orgId);
  });

  test('requireAuth should reject tampered / invalid JWT with 401', () => {
    const req = {
      cookies: { token: 'tampered.jwt.token' },
      headers: {}
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('getOrgUsage should reject user trying to access unauthorized org with 403 (Anti-IDOR)', async () => {
    const req = {
      user: { userId: '507f1f77bcf86cd799439011', orgId: '507f1f77bcf86cd799439022' },
      params: { orgId: '507f1f77bcf86cd799439099' } // Different Org ID!
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    await dashboardController.getOrgUsage(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, error: expect.stringContaining('Forbidden') })
    );
  });

  test('getOrgScans should reject user trying to access unauthorized org scans with 403 (Anti-IDOR)', async () => {
    const req = {
      user: { userId: '507f1f77bcf86cd799439011', orgId: '507f1f77bcf86cd799439022' },
      params: { orgId: '507f1f77bcf86cd799439088' } // Different Org ID!
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    await dashboardController.getOrgScans(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, error: expect.stringContaining('Forbidden') })
    );
  });
});
