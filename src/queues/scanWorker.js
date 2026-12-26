const { Worker } = require('bullmq');
const redisConnection = require('../config/redis');
const logger = require('../config/logger');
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
    logger.info({ jobId: job.id, jobName: name }, 'Processing scan job.');

    // ==========================================
    // Flow 1: Webhook PR Analysis
    // ==========================================
    if (name === 'analyze-pr') {
      const { orgId, githubOrgId, repoOwner, repoName, prNumber, headSha } = data;
      logger.info({ jobId: job.id, prNumber, repoOwner, repoName }, 'Analysing pull request.');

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

      logger.info(
        { jobId: job.id, prNumber, repoOwner, repoName, findingsCount: allFindings.length },
        'PR analysis completed.'
      );
      return { success: true, findingsCount: allFindings.length };
    }

    // ==========================================
    // Flow 2: Full Repository Scan (Decoupled Background Task)
    // ==========================================
    if (name === 'analyze-repo') {
      const { scanId, userId, orgId, owner, repo } = data;
      logger.info({ jobId: job.id, scanId, owner, repo }, 'Starting background repository scan.');

      try {
        // A timed-out enqueue can reach Redis after the API cancelled the scan.
        const claimed = await RepoScan.findByIdAndUpdate(scanId, {
          status: 'fetching', scannedFiles: 0, skippedFiles: 0, findingsCount: 0,
          qualityScore: null, errorMessage: '', completedAt: null, summary: '',
          totalFiles: 0, totalFound: 0, capped: false, branch: null, commitSha: null
        });
        if (!claimed) return { cancelled: true };

        // Replace only this scan’s output on replay after an interrupted write.
        await ScanFinding.deleteMany({ scanId });
        const {
          files, branch, commitSha,
          totalFound,
          scannedCount,
          capped
        } = await githubService.getRepoFiles(owner, repo);

        await RepoScan.findByIdAndUpdate(scanId, {
          status: 'analyzing', branch, commitSha,
          totalFiles: scannedCount,
          totalFound,
          capped,
          findingsCount: 0
        });

        const allFindings = [];

        let skippedFiles = 0;
        for (const file of files) {
          const content = await githubService.getFileContent(
            owner,
            repo,
            file.path,
            file.sha
          );

          if (content == null) throw new Error('Unable to read a source file. Scan incomplete.');
          if (!content.trim()) {
            skippedFiles++;
            await RepoScan.findByIdAndUpdate(scanId, {
              $inc: { skippedFiles: 1 }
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
            allFindings.push(...records);
          }

          await RepoScan.findByIdAndUpdate(scanId, {
            $inc: { scannedFiles: 1 },
            $set: { findingsCount: allFindings.length }
          });
        }

        const analyzed = files.length - skippedFiles;
        if (!analyzed) throw new Error('No non-empty supported source files found.');
        if (allFindings.length) await ScanFinding.insertMany(allFindings);
        const qualityScore = calculateScore(allFindings);

        await RepoScan.findByIdAndUpdate(scanId, {
          status: 'completed',
          findingsCount: allFindings.length,
          qualityScore,
          summary: `Scan completed with ${allFindings.length} issue(s) identified across ${analyzed} files.`,
          completedAt: new Date()
        });

        logger.info(
          { jobId: job.id, scanId, findingsCount: allFindings.length, qualityScore },
          'Repository scan completed.'
        );
        return { success: true, scanId, findingsCount: allFindings.length, qualityScore };
      } catch (scanErr) {
        logger.error({ err: scanErr, jobId: job.id, scanId }, 'Repository scan failed.');
        await RepoScan.findByIdAndUpdate(scanId, {
          status: job.attemptsMade + 1 < (job.opts?.attempts || 1) ? 'queued' : 'failed',
          errorMessage: scanErr.message || 'Scan failed during analysis.',
          completedAt: job.attemptsMade + 1 < (job.opts?.attempts || 1) ? null : new Date()
        });
        throw scanErr;
      }
    }

    logger.warn({ jobId: job.id, jobName: name }, 'Unknown job name received by ScanWorker.');
    return { ignored: true };
  },
  {
    connection: redisConnection,
    concurrency: 2
  }
);

worker.on('failed', (job, err) => {
  logger.error({ err, jobId: job?.id, jobName: job?.name }, 'ScanWorker job failed.');
});

worker.on('completed', (job) => {
  logger.info({ jobId: job?.id, jobName: job?.name }, 'ScanWorker job completed.');
});

module.exports = worker;
