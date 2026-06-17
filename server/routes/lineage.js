const express = require('express');
const router = express.Router();
const LineageTracker = require('../utils/LineageTracker');
const config = require('../config');

const tracker = new LineageTracker({
  storageDir: config.lineage?.storageDir,
  maxRecords: config.lineage?.maxBatches || 1000,
  enabled: config.lineage?.enabled !== false
});

router.get('/stats', (req, res) => {
  try {
    const stats = tracker.getStats();
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/batches', (req, res) => {
  try {
    const { templateName, seed, generationNumber, page = 1, pageSize = 20 } = req.query;
    
    const result = tracker.getBatches({
      templateName,
      seed: seed ? String(seed) : undefined,
      generationNumber: generationNumber ? parseInt(generationNumber) : undefined,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    });

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/batches/:batchId', (req, res) => {
  try {
    const { batchId } = req.params;
    const batch = tracker.getBatchById(batchId);

    if (!batch) {
      return res.status(404).json({
        success: false,
        error: '批次不存在'
      });
    }

    res.json({
      success: true,
      data: batch
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/batches/:batchId/records', (req, res) => {
  try {
    const { batchId } = req.params;
    const { page = 1, pageSize = 20 } = req.query;

    const batch = tracker.getBatchById(batchId);
    if (!batch) {
      return res.status(404).json({
        success: false,
        error: '批次不存在'
      });
    }

    const result = tracker.getRecordsByBatchId(batchId, {
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    });

    res.json({
      success: true,
      data: {
        batch: batch,
        records: result
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.post('/trace', (req, res) => {
  try {
    const { data, dataHash } = req.body;

    let results = [];
    if (dataHash) {
      results = tracker.traceByDataHash(dataHash);
    } else if (data) {
      results = tracker.traceByData(data);
    } else {
      return res.status(400).json({
        success: false,
        error: '请提供 data 或 dataHash 参数'
      });
    }

    res.json({
      success: true,
      data: {
        count: results.length,
        results: results
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.delete('/clear', (req, res) => {
  try {
    const { keepCount } = req.body;
    
    let result;
    if (keepCount !== undefined) {
      result = tracker.clearOld(parseInt(keepCount));
    } else {
      tracker.clearAll();
      result = { cleared: true };
    }

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
module.exports.tracker = tracker;
