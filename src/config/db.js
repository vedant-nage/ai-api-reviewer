const mongoose = require('mongoose');
const env = require('./env');

const connectDB = async () => {
  try {
    const mongoURI = env.MONGODB_URI;

    const conn = await mongoose.connect(mongoURI);

    console.log(`[MongoDB Connected] Host: ${conn.connection.host}`);

    // Drop legacy non-sparse index on githubOrgId if it exists in the database
    try {
      const collections = await conn.connection.db.listCollections({ name: 'organizations' }).toArray();
      if (collections.length > 0) {
        const indexes = await conn.connection.db.collection('organizations').indexes();
        const legacyIndex = indexes.find(idx => idx.name === 'githubOrgId_1');
        if (legacyIndex && !legacyIndex.sparse) {
          console.log('[MongoDB] Dropping legacy non-sparse githubOrgId_1 index...');
          await conn.connection.db.collection('organizations').dropIndex('githubOrgId_1');
          console.log('[MongoDB] Successfully dropped legacy githubOrgId_1 index.');
        }
      }
    } catch (indexErr) {
      console.warn('[MongoDB Index Cleanup]', indexErr.message);
    }
    return conn;
  } catch (error) {
    console.error(`[MongoDB Connection Error] ${error.message}`);
    if (env.isProd) {
      process.exit(1);
    }
  }
};

module.exports = connectDB;