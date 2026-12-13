process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-jest';

jest.mock('../src/queues/scanQueue', () => ({
  scanQueue: {
    add: jest.fn(),
    close: jest.fn()
  }
}));

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const redisConnection = require('../src/config/redis');

describe('Health API', () => {
  const originalReadyState = mongoose.connection.readyState;
  const originalDb = mongoose.connection.db;
  const originalRedisStatus = redisConnection.status;

  afterEach(() => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: originalReadyState,
      configurable: true,
      writable: true
    });
    Object.defineProperty(mongoose.connection, 'db', {
      value: originalDb,
      configurable: true,
      writable: true
    });
    Object.defineProperty(redisConnection, 'status', {
      value: originalRedisStatus,
      configurable: true,
      writable: true
    });
    jest.restoreAllMocks();
  });

  function mockHealthyDependencies() {
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: 1,
      configurable: true,
      writable: true
    });
    Object.defineProperty(mongoose.connection, 'db', {
      value: {
        admin: () => ({
          ping: jest.fn().mockResolvedValue({ ok: 1 })
        })
      },
      configurable: true,
      writable: true
    });
    Object.defineProperty(redisConnection, 'status', {
      value: 'ready',
      configurable: true,
      writable: true
    });
    jest.spyOn(redisConnection, 'ping').mockResolvedValue('PONG');
  }

  test('GET /health returns 200 when MongoDB and Redis are healthy', async () => {
    mockHealthyDependencies();

    const response = await request(app).get('/health');

    expect(response.statusCode).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.services).toEqual({
      database: 'connected',
      redis: 'ready'
    });
    expect(typeof response.body.uptime).toBe('number');
    expect(response.body.timestamp).toBeDefined();
  });

  test('GET /api/v1/health returns 200 when healthy', async () => {
    mockHealthyDependencies();

    const response = await request(app).get('/api/v1/health');

    expect(response.statusCode).toBe(200);
    expect(response.body.status).toBe('ok');
  });

  test.each(['/login', '/signup'])('GET %s serves the authentication form', async (path) => {
    const response = await request(app).get(path);

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('id="auth-form"');
  });

  test('GET /health returns 503 when MongoDB is disconnected', async () => {
    mockHealthyDependencies();
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: 0,
      configurable: true,
      writable: true
    });

    const response = await request(app).get('/health');

    expect(response.statusCode).toBe(503);
    expect(response.body.status).toBe('unhealthy');
    expect(response.body.services.database).toBe('disconnected');
  });

  test('GET /health returns 503 when Redis is not ready', async () => {
    mockHealthyDependencies();
    Object.defineProperty(redisConnection, 'status', {
      value: 'close',
      configurable: true,
      writable: true
    });

    const response = await request(app).get('/health');

    expect(response.statusCode).toBe(503);
    expect(response.body.status).toBe('unhealthy');
    expect(response.body.services.redis).toBe('close');
  });
});
