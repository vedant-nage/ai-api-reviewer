process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-jest';

const jwt = require('jsonwebtoken');
const env = require('../src/config/env');
const requireAuth = require('../src/middleware/requireAuth');

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('requireAuth middleware', () => {
  test('returns 401 when no token is provided', () => {
    const req = { cookies: {}, headers: {} };
    const res = createMockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 401 for an invalid Bearer token', () => {
    const req = {
      cookies: {},
      headers: { authorization: 'Bearer invalid.jwt.token' }
    };
    const res = createMockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'Unauthorized: Invalid authentication token.'
      })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 401 for an expired token', () => {
    const expiredToken = jwt.sign(
      { userId: '507f1f77bcf86cd799439011', orgId: '507f1f77bcf86cd799439012' },
      env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const req = {
      cookies: {},
      headers: { authorization: `Bearer ${expiredToken}` }
    };
    const res = createMockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'Unauthorized: Authentication token has expired. Please log in again.'
      })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 401 when token payload lacks userId', () => {
    const tokenWithoutUser = jwt.sign({ role: 'admin' }, env.JWT_SECRET);
    const req = {
      cookies: {},
      headers: { authorization: `Bearer ${tokenWithoutUser}` }
    };
    const res = createMockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'Unauthorized: Invalid token payload.'
      })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('sets req.user and calls next() for valid Bearer token', () => {
    const token = jwt.sign(
      { userId: '507f1f77bcf86cd799439011', orgId: '507f1f77bcf86cd799439012' },
      env.JWT_SECRET
    );
    const req = {
      cookies: {},
      headers: { authorization: `Bearer ${token}` }
    };
    const res = createMockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toEqual({
      userId: '507f1f77bcf86cd799439011',
      orgId: '507f1f77bcf86cd799439012'
    });
    expect(res.status).not.toHaveBeenCalled();
  });

  test('authenticates using httpOnly token cookie', () => {
    const token = jwt.sign(
      { userId: '507f1f77bcf86cd799439099' },
      env.JWT_SECRET
    );
    const req = {
      cookies: { token },
      headers: {}
    };
    const res = createMockRes();
    const next = jest.fn();

    requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toEqual({
      userId: '507f1f77bcf86cd799439099',
      orgId: null
    });
  });
});
