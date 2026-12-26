const mongoose = require('mongoose');
const RepoScan = require('../models/RepoScan');
const Organization = require('../models/Organization');
const User = require('../models/User');
const githubService = require('../services/githubService');
const { scanQueue } = require('../queues/scanQueue');

const ONE_SCAN_LIMIT_ERROR = 'Scan limit exceeded: your account has already used its one repository scan.';

/**
 * POST /api/v1/repo/scan
 * Triggers a manual repository scan via background BullMQ queue with quota enforcement.
 */
exports.scanRepo = async (req, res, next) => {
  try {
    const rawUrl = req.body?.repoUrl;
    const repoUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';

    if (!repoUrl) {
      return res.status(400).json({
        success: false,
        error: 'Please provide a GitHub repository URL (e.g. https://github.com/owner/repo).'
      });
    }

    let owner;
    let repo;

    try {
      ({ owner, repo } = githubService.parseRepoUrl(repoUrl));
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: err.message
      });
    }

    const userId = req.user?.userId;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: User not identified.'
      });
    }

    const previousScan = await RepoScan.exists({ userId });
    if (previousScan) {
      return res.status(429).json({
        success: false,
        error: ONE_SCAN_LIMIT_ERROR
      });
    }

    const userHasUsedScan = await User.exists({ _id: userId, hasUsedScan: true });
    if (userHasUsedScan) {
      return res.status(429).json({
        success: false,
        error: ONE_SCAN_LIMIT_ERROR
      });
    }

    let orgId = req.user?.orgId;

    // Resolve or verify organization quota
    let org = null;
    if (orgId && mongoose.Types.ObjectId.isValid(orgId)) {
      org = await Organization.findById(orgId);
    }

    if (!org) {
      // Fallback: create default organization for the user if none linked
      org = await Organization.create({
        name: `${owner}-org`,
        monthlyScanLimit: 50,
        scansUsedThisMonth: 0
      });
      orgId = org._id.toString();
    }

    // Enforce monthly quota limit
    if (org.scansUsedThisMonth >= org.monthlyScanLimit) {
      return res.status(429).json({
        success: false,
        error: `Monthly scan quota limit reached (${org.scansUsedThisMonth}/${org.monthlyScanLimit}). Please upgrade your plan.`
      });
    }

    // Atomically reserve the account's one scan so concurrent requests cannot bypass the limit.
    const scanClaim = await User.findOneAndUpdate(
      { _id: userId, hasUsedScan: { $ne: true } },
      { $set: { hasUsedScan: true } },
      { new: true }
    );
    if (!scanClaim) {
      return res.status(429).json({
        success: false,
        error: ONE_SCAN_LIMIT_ERROR
      });
    }

    let reserved = false;
    let scan;
    try {
      const slot = await Organization.findOneAndUpdate(
        { _id: org._id, $expr: { $lt: ['$scansUsedThisMonth', '$monthlyScanLimit'] } },
        { $inc: { scansUsedThisMonth: 1 } }
      );
      if (!slot) {
        await User.updateOne({ _id: userId }, { $set: { hasUsedScan: false } });
        return res.status(429).json({ success: false, error: 'Monthly scan quota reached.' });
      }
      reserved = true;
      scan = await RepoScan.create({
        userId: new mongoose.Types.ObjectId(userId),
        orgId: org._id, repoUrl, owner, repo, status: 'queued'
      });

      const scanId = scan._id.toString();
      let timer;
      try {
        await Promise.race([
          scanQueue.add('analyze-repo', {
            scanId, userId: userId.toString(), orgId: org._id.toString(), owner, repo, repoUrl
          }, { jobId: scanId }),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Scan queue timed out')), 10000);
          })
        ]);
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      // Either the worker claimed the record or we can safely cancel it.
      const cancelled = !scan || await RepoScan.findOneAndDelete({
        _id: scan._id, userId, status: 'queued'
      });
      if (cancelled) {
        try {
          if (reserved) {
            await Organization.updateOne(
              { _id: org._id, scansUsedThisMonth: { $gt: 0 } },
              { $inc: { scansUsedThisMonth: -1 } }
            );
          }
        } finally {
          await User.updateOne({ _id: userId }, { $set: { hasUsedScan: false } });
        }
        if (!scan) throw err;
        return res.status(503).json({ success: false, error: 'Queue unavailable. Please retry.' });
      }
    }

    return res.status(202).json({
      success: true,
      scanId: scan._id.toString(),
      status: 'queued',
      message: 'Repository scan queued successfully.'
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/v1/repo/scan/:scanId/status
 * Returns scan status with strict ownership check to prevent IDOR/BOLA.
 */
exports.getScanStatus = async (req, res, next) => {
  try {
    const { scanId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(scanId)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid scan ID format.'
      });
    }

    const scan = await RepoScan.findById(scanId).select(
      'userId orgId status branch commitSha skippedFiles totalFiles totalFound scannedFiles capped findingsCount qualityScore errorMessage completedAt'
    );

    if (!scan) {
      return res.status(404).json({
        success: false,
        error: 'Scan not found.'
      });
    }

    // Access Control: Verify requester is the owner or member of the organization
    const requestingUserId = req.user?.userId;
    const requestingOrgId = req.user?.orgId;

    const isOwner = scan.userId && scan.userId.toString() === requestingUserId;
    const isOrgMember = scan.orgId && requestingOrgId && scan.orgId.toString() === requestingOrgId;

    if (!isOwner && !isOrgMember) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You do not have permission to view this scan.'
      });
    }

    return res.status(200).json({
      branch: scan.branch, commitSha: scan.commitSha, skippedFiles: scan.skippedFiles,
      status: scan.status,
      totalFiles: scan.totalFiles,
      totalFound: scan.totalFound,
      scannedFiles: scan.scannedFiles,
      capped: scan.capped,
      findingsCount: scan.findingsCount,
      qualityScore: scan.qualityScore,
      errorMessage: scan.errorMessage,
      completedAt: scan.completedAt
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/v1/repo/recent
 * Returns the user's recently scanned repositories (deduplicated by repoUrl, latest first).
 */
exports.getRecentScans = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: User not identified.'
      });
    }

    // Query scans initiated by this user, ordered by most recent first
    const scans = await RepoScan.find({ userId })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('repoUrl owner repo branch commitSha status findingsCount qualityScore createdAt completedAt');

    // Deduplicate by repoUrl so the user sees the latest scan for each unique repository
    const seenUrls = new Set();
    const recentRepos = [];

    for (const scan of scans) {
      if (!seenUrls.has(scan.repoUrl)) {
        seenUrls.add(scan.repoUrl);
        recentRepos.push({
          scanId: scan._id.toString(),
          repoUrl: scan.repoUrl,
          owner: scan.owner,
          repo: scan.repo,
          branch: scan.branch,
          commitSha: scan.commitSha,
          status: scan.status,
          findingsCount: scan.findingsCount,
          qualityScore: scan.qualityScore,
          createdAt: scan.createdAt,
          completedAt: scan.completedAt
        });
      }
      if (recentRepos.length >= 6) {
        break;
      }
    }

    return res.status(200).json({
      success: true,
      repos: recentRepos
    });
  } catch (err) {
    return next(err);
  }
};
