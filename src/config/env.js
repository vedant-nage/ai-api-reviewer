const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Validates critical environment variables at startup.
 * Throws fatal error if mandatory secrets are missing.
 */
function validateEnv() {
  const NODE_ENV = process.env.NODE_ENV || 'development';
  const isProd = NODE_ENV === 'production';
  const isTest = NODE_ENV === 'test';

  // JWT Secret validation: Enforce presence, prevent hardcoded weak defaults
  const JWT_SECRET = process.env.JWT_SECRET;
  if (!JWT_SECRET || JWT_SECRET.trim() === '') {
    const errorMsg = 'FATAL: JWT_SECRET environment variable is missing. Authentication cannot operate securely.';
    console.error(`[Security Fatal] ${errorMsg}`);
    throw new Error(errorMsg);
  }

  if (JWT_SECRET === 'ai-api-reviewer-jwt-secret-key-change-in-prod') {
    const errorMsg = 'FATAL: Insecure default JWT_SECRET detected. Please set a unique cryptographically strong secret.';
    console.error(`[Security Fatal] ${errorMsg}`);
    throw new Error(errorMsg);
  }

  return {
    NODE_ENV,
    isProd,
    isTest,
    LOG_LEVEL: process.env.LOG_LEVEL || (isTest ? 'silent' : 'info'),
    PORT: parseInt(process.env.PORT, 10) || 3000,
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/ai-api-reviewer-db',
    REDIS_URL: process.env.REDIS_URL || '',
    REDIS_HOST: process.env.REDIS_HOST || 'localhost',
    REDIS_PORT: parseInt(process.env.REDIS_PORT, 10) || 6379,
    JWT_SECRET: JWT_SECRET.trim(),
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
    GITHUB_WEBHOOK_SECRET: process.env.GITHUB_WEBHOOK_SECRET || '',
    GITHUB_TOKEN: process.env.GITHUB_TOKEN || '',
    GROQ_API_KEY: process.env.GROQ_API_KEY || '',
    GROQ_MODEL: process.env.GROQ_MODEL || 'qwen/qwen3.8-27b',
    CORS_ORIGIN: process.env.CORS_ORIGIN || '*'
  };
}

const env = validateEnv();

module.exports = env;
