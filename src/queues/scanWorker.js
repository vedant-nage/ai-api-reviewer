const { Worker } = require('bullmq');
const redisConnection = require('../config/redis');
const Organization = require('../models/Organization');
const RepoScan = require('../models/RepoScan');
const ScanFinding = require('../models/ScanFinding');
const githubService = require('../services/githubService');
const astParser = require('../services/astParser');
const groqService = require('../services/groqService');

function calculateScore(findings) {
  const weights = {
    CRITICAL: 20,
    HIGH: 10,
    MEDIUM: 5,
    LOW: 2,
    critical: 20,
    high: 10,
    medium: 5,
    low: 2
  };

  const deduction = findings.reduce(
    (sum, f) => sum + (weights[f.severity] || weights[String(f.severity).toUpperCase()] || 5),
    0
  );

  return Math.max(0, 100 - deduction);
}

/**
 * BullMQ Worker processing both Pull Request scans and Full Repository scans in the background.
 */
const worker = new Worker(
  'scan-queue',
  async (job) => {
    const { name, data } = job;
    console.log(`[ScanWorker] Processing job #${job.id} (${name})`);

    // ==========================================
    // Flow 1: Webhook PR Analysis
    // ==========================================
    if (name === 'analyze-pr') {
      const { orgId, githubOrgId, repoOwner, repoName, prNumber, headSha } = data;
      console.log(`[PRWorker] Analysing PR #${prNumber} on ${repoOwner}/${repoName}...`);

      const files = await githubService.getPRFiles(repoOwner, repoName, prNumber);
      const allFindings = [];

      for (const file of files) {
        const prunedCode = astParser.extractRelevantCodeBlocks(file.content);
        const fileFindings = await groqService.analyzeCodeSnippet(file.path, prunedCode);

        for (const finding of fileFindings) {
          allFindings.push({
            orgId: orgId || null,
            githubOrgId,
            repoName,
            prNumber,
            filePath: file.path,
            lineNumber: finding.lineNumber || 1,
            severity: finding.severity || 'MEDIUM',
            category: finding.category || 'SECURITY',
            title: finding.title || 'Security Finding',
            description: finding.description || '',
            suggestedFix: finding.suggestedFix || 'Review and remediate this issue.'
          });
        }
      }

      if (allFindings.length > 0) {
        await ScanFinding.insertMany(allFindings);
      }

      // Post inline PR review comments
      if (headSha && allFindings.length > 0) {
        await githubService.postPRReviewComments(repoOwner, repoName, prNumber, headSha, allFindings);
      }

      if (orgId) {
        await Organization.findByIdAndUpdate(orgId, { $inc: { scansUsedThisMonth: 1 } });
      }

      console.log(`[PRWorker] PR #${prNumber} completed with ${allFindings.length} findings.`);
      return { success: true, findingsCount: allFindings.length };
    }

    // ==========================================
    // Flow 2: Full Repository Scan (Decoupled Background Task)
    // ==========================================
    if (name === 'analyze-repo') {
      const { scanId, userId, orgId, owner, repo } = data;
      console.log(`[RepoWorker] Starting background scan ${scanId} for ${owner}/${repo}...`);

      try {
        await RepoScan.findByIdAndUpdate(scanId, {
          status: 'fetching'
        });

        const {
          files,
          totalFound,
          scannedCount,
          capped
        } = await githubService.getRepoFiles(owner, repo);

        await RepoScan.findByIdAndUpdate(scanId, {
          status: 'analyzing',
          totalFiles: scannedCount,
          totalFound,
          capped,
          findingsCount: 0
        });

        const allFindings = [];

        for (const file of files) {
          const content = await githubService.getFileContent(
            owner,
            repo,
            file.path,
            file.sha
          );

          if (!content) {
            await RepoScan.findByIdAndUpdate(scanId, {
              $inc: { scannedFiles: 1 }
            });
            continue;
          }

          const prunedCode = astParser.extractRelevantCodeBlocks(content);
          const fileFindings = await groqService.analyzeCodeSnippet(
            file.path,
            prunedCode
          );

          const records = fileFindings.map((f) => ({
            scanId,
            userId: userId || null,
            orgId: orgId || null,
            filePath: file.path,
            lineNumber: f.lineNumber || 1,
            severity: f.severity || 'MEDIUM',
            category: f.category || 'SECURITY',
            title: f.title || 'Security Finding',
            description: f.description || '',
            suggestedFix: f.suggestedFix || 'Review and remediate this issue.'
          }));

          if (records.length > 0) {
            await ScanFinding.insertMany(records);
            allFindings.push(...records);
          }

          await RepoScan.findByIdAndUpdate(scanId, {
            $inc: { scannedFiles: 1 },
            $set: { findingsCount: allFindings.length }
          });
        }

        const qualityScore = calculateScore(allFindings);

        await RepoScan.findByIdAndUpdate(scanId, {
          status: 'completed',
          findingsCount: allFindings.length,
          qualityScore,
          summary: `Scan completed with ${allFindings.length} issue(s) identified across ${scannedCount} files.`,
          completedAt: new Date()
        });

        console.log(`[RepoWorker] Completed scan ${scanId}: ${allFindings.length} findings, score: ${qualityScore}`);
        return { success: true, scanId, findingsCount: allFindings.length, qualityScore };
      } catch (scanErr) {
        console.error(`[RepoWorker] Scan failed for ${scanId}: ${scanErr.message}`);
        await RepoScan.findByIdAndUpdate(scanId, {
          status: 'failed',
          errorMessage: scanErr.message || 'Scan failed during analysis.',
          completedAt: new Date()
        });
        throw scanErr;
      }
    }

    console.warn(`[ScanWorker] Unknown job name: ${name}`);
    return { ignored: true };
  },
  {
    connection: redisConnection,
    concurrency: 2
  }
);

worker.on('failed', (job, err) => {
  console.error(`[ScanWorker] Job ${job?.id} (${job?.name}) failed: ${err.message}`);
});

worker.on('completed', (job) => {
  console.log(`[ScanWorker] Job ${job?.id} (${job?.name}) finished successfully.`);
});

module.exports = worker;
