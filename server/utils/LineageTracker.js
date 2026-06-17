const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class LineageTracker {
  constructor(options = {}) {
    this.storageDir = options.storageDir || path.join(__dirname, '../data/lineage');
    this.maxRecords = options.maxRecords || 1000;
    this.enabled = options.enabled !== false;
    this._ensureStorageDir();
  }

  _ensureStorageDir() {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
  }

  _getBatchesFile() {
    return path.join(this.storageDir, 'batches.json');
  }

  _getRecordsFile() {
    return path.join(this.storageDir, 'records.json');
  }

  _readJSON(filePath) {
    if (!fs.existsSync(filePath)) {
      return [];
    }
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(content);
    } catch (e) {
      return [];
    }
  }

  _writeJSON(filePath, data) {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  _generateId(prefix = 'batch') {
    const timestamp = Date.now();
    const random = crypto.randomBytes(4).toString('hex');
    return `${prefix}-${timestamp}-${random}`;
  }

  createBatch(options = {}) {
    if (!this.enabled) return null;

    const batches = this._readJSON(this._getBatchesFile());
    
    const batch = {
      id: this._generateId('batch'),
      templateName: options.templateName || 'custom',
      model: options.model || null,
      seed: options.seed || null,
      count: options.count || 0,
      createdAt: new Date().toISOString(),
      generatedBy: options.generatedBy || 'api',
      generationNumber: batches.length + 1,
      metadata: options.metadata || {}
    };

    batches.unshift(batch);
    
    if (batches.length > this.maxRecords) {
      batches.splice(this.maxRecords);
    }

    this._writeJSON(this._getBatchesFile(), batches);

    return batch;
  }

  addRecords(batchId, records, startIndex = 0) {
    if (!this.enabled || !batchId || !records || records.length === 0) return;

    const allRecords = this._readJSON(this._getRecordsFile());
    
    const newRecords = records.map((record, index) => ({
      id: this._generateId('rec'),
      batchId: batchId,
      rowIndex: startIndex + index,
      dataHash: this._hashData(record),
      dataPreview: this._truncateData(record, 200),
      createdAt: new Date().toISOString()
    }));

    const result = [...newRecords, ...allRecords];
    
    if (result.length > this.maxRecords * 10) {
      result.splice(this.maxRecords * 10);
    }

    this._writeJSON(this._getRecordsFile(), result);
  }

  _hashData(data) {
    return crypto.createHash('md5').update(JSON.stringify(data)).digest('hex');
  }

  _truncateData(data, maxLength) {
    const str = JSON.stringify(data);
    if (str.length <= maxLength) return data;
    return str.substring(0, maxLength) + '...';
  }

  getBatches(options = {}) {
    let batches = this._readJSON(this._getBatchesFile());

    if (options.templateName) {
      batches = batches.filter(b => 
        b.templateName && b.templateName.toLowerCase().includes(options.templateName.toLowerCase())
      );
    }

    if (options.seed) {
      batches = batches.filter(b => String(b.seed) === String(options.seed));
    }

    if (options.generationNumber) {
      batches = batches.filter(b => b.generationNumber === options.generationNumber);
    }

    const page = options.page || 1;
    const pageSize = options.pageSize || 20;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;

    return {
      data: batches.slice(start, end),
      total: batches.length,
      page: page,
      pageSize: pageSize
    };
  }

  getBatchById(batchId) {
    const batches = this._readJSON(this._getBatchesFile());
    return batches.find(b => b.id === batchId) || null;
  }

  getRecordsByBatchId(batchId, options = {}) {
    let records = this._readJSON(this._getRecordsFile());
    records = records.filter(r => r.batchId === batchId);

    const page = options.page || 1;
    const pageSize = options.pageSize || 20;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;

    return {
      data: records.slice(start, end),
      total: records.length,
      page: page,
      pageSize: pageSize
    };
  }

  traceByData(data) {
    if (!data) return [];
    
    const hash = this._hashData(data);
    const allRecords = this._readJSON(this._getRecordsFile());
    const matchingRecords = allRecords.filter(r => r.dataHash === hash);

    const batches = this._readJSON(this._getBatchesFile());
    const batchMap = {};
    batches.forEach(b => {
      batchMap[b.id] = b;
    });

    return matchingRecords.map(record => ({
      record: record,
      batch: batchMap[record.batchId] || null
    }));
  }

  traceByDataHash(dataHash) {
    if (!dataHash) return [];
    
    const allRecords = this._readJSON(this._getRecordsFile());
    const matchingRecords = allRecords.filter(r => r.dataHash === dataHash);

    const batches = this._readJSON(this._getBatchesFile());
    const batchMap = {};
    batches.forEach(b => {
      batchMap[b.id] = b;
    });

    return matchingRecords.map(record => ({
      record: record,
      batch: batchMap[record.batchId] || null
    }));
  }

  getStats() {
    const batches = this._readJSON(this._getBatchesFile());
    const records = this._readJSON(this._getRecordsFile());
    
    const templateStats = {};
    batches.forEach(b => {
      const name = b.templateName || 'unknown';
      if (!templateStats[name]) {
        templateStats[name] = { count: 0, records: 0 };
      }
      templateStats[name].count++;
      templateStats[name].records += b.count || 0;
    });

    return {
      totalBatches: batches.length,
      totalRecords: records.length,
      templateStats: templateStats,
      enabled: this.enabled
    };
  }

  clearAll() {
    this._writeJSON(this._getBatchesFile(), []);
    this._writeJSON(this._getRecordsFile(), []);
    return true;
  }

  clearOld(keepCount = 100) {
    const batches = this._readJSON(this._getBatchesFile());
    const records = this._readJSON(this._getRecordsFile());

    const keptBatches = batches.slice(0, keepCount);
    const keptBatchIds = new Set(keptBatches.map(b => b.id));
    const keptRecords = records.filter(r => keptBatchIds.has(r.batchId));

    this._writeJSON(this._getBatchesFile(), keptBatches);
    this._writeJSON(this._getRecordsFile(), keptRecords);

    return {
      removedBatches: batches.length - keptBatches.length,
      removedRecords: records.length - keptRecords.length
    };
  }
}

const defaultTracker = new LineageTracker();

module.exports = LineageTracker;
module.exports.default = defaultTracker;
