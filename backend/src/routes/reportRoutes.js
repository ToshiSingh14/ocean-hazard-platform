const express = require('express');
const {
  getReports,
  getReportById,
  createReport,
  analyzeReportPreview,
  updateReport,
  deleteReport
} = require('../controllers/reportController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const reportSubmitLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  message: 'Too many hazard reports submitted from this IP. Please wait a minute.'
});

const analyzeLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  message: 'Too many NLP analysis requests. Please wait a minute.'
});

router.get('/', getReports);

// Preview NLP analysis endpoint
router.post('/analyze', analyzeLimiter, analyzeReportPreview);

router.get('/:id', getReportById);

// Citizen report submission in Phase 1 & 2 is unauthenticated
router.post('/', reportSubmitLimiter, createReport);
router.put('/:id', requireAuth, requireRole('admin'), updateReport);
router.patch('/:id', requireAuth, requireRole('admin'), updateReport);
router.delete('/:id', requireAuth, requireRole('admin'), deleteReport);

module.exports = router;
