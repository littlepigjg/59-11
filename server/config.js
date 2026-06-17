const path = require('path');

module.exports = {
  server: {
    port: process.env.PORT || 3000,
    host: process.env.HOST || '0.0.0.0'
  },
  limits: {
    maxGenerateCount: 10000,
    maxPageSize: 1000,
    maxFields: 100,
    maxStringLength: 10000
  },
  lineage: {
    enabled: process.env.LINEAGE_ENABLED !== 'false',
    storageDir: process.env.LINEAGE_STORAGE_DIR || path.join(__dirname, 'data/lineage'),
    maxBatches: parseInt(process.env.LINEAGE_MAX_BATCHES) || 1000
  }
};
