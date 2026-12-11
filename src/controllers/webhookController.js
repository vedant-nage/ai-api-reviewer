const crypto = require('crypto');
const env = require('../config/env');
const logger = require('../config/logger');
const Organization = require('../models/Organization');
const { scanQueue } = require('../queues/scanQueue');

/**
 * Validates GitHub Webhook HMAC SHA-256 signature using constant-time comparison.
 *
 * @param {import('express').Request} req
 * @param {string} secret
 * @returns {boolean}
 */
function verifyGitHubSignature(req, secret) {
  if (!secret) {
    // If webhook secret is not configured in development, warn and bypass
    if (!env.isProd) {
      logger.warn('GITHUB_WEBHOOK_SECRET is not configured; skipping HMAC validation in development.');
      return true;
    }
    return false;
  }

  const signatureHeader = req.headers['x-hub-signature-256'];
  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return false;
  }

  const parts = signatureHeader.split('=');
  if (parts.length !== 2 || parts[0] !== 'sha256') {
    return false;
  }

  const receivedSignature = parts[1];

  // Derive payload buffer (prefer rawBody captured during JSON parsing)
  const payloadBuffer = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));

  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payloadBuffer)
    .digest('hex');

  const receivedBuffer = Buffer.from(receivedSignature, 'utf8');
  const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

  if (receivedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

/**
 * POST /api/v1/github/webhook
 * Handles GitHub Pull Request webhooks with HMAC verification and schema safety.
 */
exports.handleGitHubWebhook = async (req, res, next) => {
  try {
    // 1. HMAC SHA-256 Signature Verification
    const isValidSignature = verifyGitHubSignature(req, env.GITHUB_WEBHOOK_SECRET);
    if (!isValidSignature) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Invalid or missing X-Hub-Signature-256 webhook signature.'
      });
    }

    const event = req.headers['x-github-event'];
    const payload = req.body;

    // 2. Schema and Event Type Validation
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({
        success: false,
        error: 'Invalid webhook payload structure.'
      });
    }

    if (event !== 'pull_request') {
      return res.status(200).json({
        success: true,
        message: `Ignored event: ${event || 'unknown'}`
      });
    }

    if (!payload.repository || !payload.repository.owner) {
      return res.status(400).json({
        success: false,
        error: 'Malformed webhook: repository or repository.owner object missing.'
      });
    }

    const action = payload.action;
    if (!['opened', 'synchronize', 'reopened'].includes(action)) {
      return res.status(200).json({
        success: true,
        message: `Ignored PR action: ${action}`
      });
    }

    const repoOwner = payload.repository.owner.login || payload.repository.owner.name || 'unknown';
    const repoName = payload.repository.name;
    const prNumber = payload.number || payload.pull_request?.number;
    const headSha = payload.pull_request?.head?.sha;
    const installationId = payload.installation?.id;

    if (!repoName || !prNumber) {
      return res.status(400).json({
        success: false,
        error: 'Missing required pull request metadata (repository name or PR number).'
      });
    }

    const githubOrgId = payload.organization?.id
      ? String(payload.organization.id)
      : String(payload.repository.owner.id || repoOwner);

    // 3. Resolve Organization & Check Quota Limits
    let org = await Organization.findOne({ githubOrgId });
    if (!org) {
      org = await Organization.create({
        githubOrgId,
        name: repoOwner,
        monthlyScanLimit: 50,
        scansUsedThisMonth: 0
      });
    }

    if (org.scansUsedThisMonth >= org.monthlyScanLimit) {
      logger.warn(
        { orgName: org.name, scansUsedThisMonth: org.scansUsedThisMonth, monthlyScanLimit: org.monthlyScanLimit },
        'Organization exceeded monthly scan quota limit.'
      );
      return res.status(429).json({
        success: false,
        error: 'Monthly scan quota limit reached for this organization.'
      });
    }

    // 4. Dispatch Async Job to BullMQ Queue
    await scanQueue.add('analyze-pr', {
      orgId: org._id.toString(),
      githubOrgId,
      repoOwner,
      repoName,
      prNumber: Number(prNumber),
      headSha,
      installationId
    });

    return res.status(202).json({
      success: true,
      status: 'Queued',
      message: `PR #${prNumber} on ${repoOwner}/${repoName} queued for analysis.`
    });
  } catch (error) {
    return next(error);
  }
};

module.exports.verifyGitHubSignature = verifyGitHubSignature;
