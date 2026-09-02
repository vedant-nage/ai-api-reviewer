const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const requireAuth = require('../middleware/requireAuth');

// Findings Routes (JWT Protected & Tenant Scoped)
router.get('/scans/:scanId/findings', requireAuth, dashboardController.getScanFindings);
router.get('/scans/pr/:prNumber', requireAuth, dashboardController.getPRFindings);

// Organization Dashboard API Routes (JWT Protected & Org Scoped)
router.get('/org/:orgId/usage', requireAuth, dashboardController.getOrgUsage);
router.get('/org/:orgId/scans', requireAuth, dashboardController.getOrgScans);

module.exports = router;
