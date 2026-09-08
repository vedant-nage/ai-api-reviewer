const env = require('./config/env');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const cors = require('cors');
const connectDB = require('./config/db');

// Route Modules
const authRoutes = require('./routes/authRoutes');
const repoRoutes = require('./routes/repoRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const healthRoutes = require('./routes/healthRoutes');
const errorHandler = require('./middleware/errorHandler');
const initKeepAlive = require('./services/keepAliveService');

// Initialize Background BullMQ Worker
require('./queues/scanWorker');

const app = express();
app.set('trust proxy', 1);

// Security: Disable Express fingerprinting header
app.disable('x-powered-by');

// Security: HTTP Security Headers via Helmet with customized CSP allowing inline handlers & Tailwind CDN
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://cdn.tailwindcss.com'],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        styleSrcAttr: ["'unsafe-inline'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https://*'],
        connectSrc: ["'self'"]
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// Security: CORS Configuration
app.use(
  cors({
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
  })
);

// Body Parsers with Raw Body Capture for Webhook HMAC Signature Verification
app.use(
  express.json({
    limit: '2mb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    }
  })
);
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

// Connect to MongoDB
connectDB();

// Serve Static Frontend Assets
app.use(express.static(path.join(__dirname, '../public')));

// --- API ROUTES ---
app.use('/health', healthRoutes);
app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/auth', authRoutes); // backward compatibility
app.use('/api/v1/repo', repoRoutes);
app.use('/api/v1', dashboardRoutes);
app.use('/api/v1', webhookRoutes);

// Fallback to SPA Frontend for unmatched GET requests
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Centralized Error Handler
app.use(errorHandler);

const PORT = env.PORT;
const server = app.listen(PORT, () => {
  console.log(`[Server] AI API Reviewer running in ${env.NODE_ENV} mode on port ${PORT}`);
  // Initialize Render Keep-Alive Service
  initKeepAlive();
});

// Graceful Shutdown Handling
const handleShutdown = async (signal) => {
  console.log(`[Server] Received ${signal}. Starting graceful shutdown...`);
  server.close(async () => {
    console.log('[Server] HTTP server closed.');
    try {
      const mongoose = require('mongoose');
      await mongoose.connection.close(false);
      console.log('[MongoDB] Connection closed.');
      const redis = require('./config/redis');
      await redis.quit();
      console.log('[Redis] Connection closed.');
      process.exit(0);
    } catch (err) {
      console.error('[Server Shutdown Error]', err);
      process.exit(1);
    }
  });
};

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

module.exports = app;
