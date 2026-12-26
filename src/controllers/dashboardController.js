const mongoose = require('mongoose');
const Organization = require('../models/Organization');
const ScanFinding = require('../models/ScanFinding');
const RepoScan = require('../models/RepoScan');

/**
 * Helper to verify organization membership.
 */
function verifyOrgAccess(req, targetOrgId) {
  const userOrgId = req.user?.orgId;
  if (!userOrgId) return false;
  return userOrgId.toString() === targetOrgId.toString();
}

/**
 * GET /api/v1/org/:orgId/usage
 * Returns org scan usage & tier limit with strict authorization check.
 */
exports.getOrgUsage = async (req, res, next) => {
  try {
    const { orgId } = req.params;

    // Authorization: User must belong to the requested organization
    if (!verifyOrgAccess(req, orgId)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You do not have access to this organization.'
      });
    }

    let org = null;
    if (mongoose.Types.ObjectId.isValid(orgId)) {
      org = await Organization.findById(orgId);
    }

    if (!org) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found.'
      });
    }

    return res.status(200).json({
      id: org._id.toString(),
      name: org.name,
      planTier: org.planTier,
      monthlyScanLimit: org.monthlyScanLimit,
      scansUsedThisMonth: org.scansUsedThisMonth
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/v1/org/:orgId/scans
 * Returns list of PRs scanned for an organization with strict tenancy check.
 */
exports.getOrgScans = async (req, res, next) => {
  try {
    const { orgId } = req.params;

    // Authorization check
    if (!verifyOrgAccess(req, orgId)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You do not have access to scans for this organization.'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(orgId)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid organization ID format.'
      });
    }

    const orgObjectId = new mongoose.Types.ObjectId(orgId);

    const prs = await ScanFinding.aggregate([
      {
        $match: {
          orgId: orgObjectId
        }
      },
      {
        $group: {
          _id: '$prNumber',
          prNumber: { $first: '$prNumber' },
          repoName: { $first: '$repoName' },
          createdAt: { $max: '$createdAt' },
          findingsCount: { $sum: 1 }
        }
      },
      {
        $sort: { createdAt: -1 }
      }
    ]);

    return res.status(200).json(prs);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/v1/scans/pr/:prNumber
 * Returns findings for a specific PR with tenant verification.
 */
exports.getPRFindings = async (req, res, next) => {
  try {
    const { prNumber } = req.params;
    const userOrgId = req.user?.orgId;

    const parsedPRNumber = Number(prNumber);
    if (isNaN(parsedPRNumber) || parsedPRNumber <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid pull request number.'
      });
    }

    const query = {
      prNumber: parsedPRNumber
    };

    if (userOrgId && mongoose.Types.ObjectId.isValid(userOrgId)) {
      query.orgId = new mongoose.Types.ObjectId(userOrgId);
    }

    const findings = await ScanFinding.find(query).sort({
      createdAt: -1
    });

    return res.status(200).json(findings);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/v1/scans/:scanId/findings
 * Returns findings for a manual repository scan with ownership validation (anti-IDOR/BOLA).
 */
exports.getScanFindings = async (req, res, next) => {
  try {
    const { scanId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(scanId)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid scan ID format.'
      });
    }

    const scan = await RepoScan.findById(scanId);

    if (!scan) {
      return res.status(404).json({
        success: false,
        error: 'Scan not found.'
      });
    }

    // Authorization: Verify user ownership or organization membership
    const requestingUserId = req.user?.userId;
    const requestingOrgId = req.user?.orgId;

    const isOwner = scan.userId && scan.userId.toString() === requestingUserId;
    const isOrgMember = scan.orgId && requestingOrgId && scan.orgId.toString() === requestingOrgId;

    if (!isOwner && !isOrgMember) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You do not have permission to view findings for this scan.'
      });
    }

    const findings = await ScanFinding.find({ scanId }).sort({
      severity: 1,
      createdAt: -1
    });

    return res.status(200).json({
      scan: {
        repoUrl: scan.repoUrl,
        owner: scan.owner,
        repo: scan.repo,
        branch: scan.branch,
        commitSha: scan.commitSha,
        skippedFiles: scan.skippedFiles,
        status: scan.status,
        totalFiles: scan.totalFiles,
        totalFound: scan.totalFound,
        scannedFiles: scan.scannedFiles,
        capped: scan.capped,
        findingsCount: scan.findingsCount,
        qualityScore: scan.qualityScore,
        summary: scan.summary,
        completedAt: scan.completedAt,
        errorMessage: scan.errorMessage
      },
      findings
    });
  } catch (error) {
    return next(error);
  }
};
