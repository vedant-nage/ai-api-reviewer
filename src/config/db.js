const mongoose = require('mongoose');
const env = require('./env');
const logger = require('./logger');

const connectDB = async () => {
  try {
    const mongoURI = env.MONGODB_URI;

    const conn = await mongoose.connect(mongoURI);

    logger.info({ host: conn.connection.host }, 'MongoDB connected.');

    // Drop legacy non-sparse index on githubOrgId if it exists in the database
    try {
      const collections = await conn.connection.db.listCollections({ name: 'organizations' }).toArray();
      if (collections.length > 0) {
        const indexes = await conn.connection.db.collection('organizations').indexes();
        const legacyIndex = indexes.find(idx => idx.name === 'githubOrgId_1');
        if (legacyIndex && !legacyIndex.sparse) {
          logger.info('Dropping legacy non-sparse githubOrgId_1 index...');
          await conn.connection.db.collection('organizations').dropIndex('githubOrgId_1');
          logger.info('Successfully dropped legacy githubOrgId_1 index.');
        }
      }
    } catch (indexErr) {
      logger.warn({ err: indexErr }, 'MongoDB index cleanup warning.');
    }
    return conn;
  } catch (error) {
    logger.error({ err: error }, 'MongoDB connection error.');
    if (env.isProd) {
      process.exit(1);
    }
  }
};

module.exports = connectDB;
