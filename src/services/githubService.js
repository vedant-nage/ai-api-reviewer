const { Octokit } = require('@octokit/rest');
const env = require('../config/env');
const logger = require('../config/logger');

function getOctokit() {
  const token = env.GITHUB_TOKEN || process.env.GITHUB_TOKEN;
  return new Octokit(token ? { auth: token } : {});
}

const FILE_LIMIT = 30;

// Strict alphanumeric + hyphen/underscore validation for GitHub owner & repository
const GITHUB_NAME_REGEX = /^[a-zA-Z0-9_.-]+$/;

/**
 * Validates and parses GitHub repository URL into { owner, repo }.
 * Prevents SSRF, path traversal, and protocol injection.
 *
 * @param {string} url
 * @returns {{ owner: string, repo: string }}
 */
exports.parseRepoUrl = (url) => {
  if (!url || typeof url !== 'string') {
    throw new Error('Please provide a valid repository URL.');
  }

  const cleaned = url.trim().replace(/\/+$/, '').replace(/\.git$/, '');

  let parsedUrl;
  try {
    parsedUrl = new URL(cleaned);
  } catch {
    throw new Error('Invalid URL format. Use: https://github.com/owner/repo');
  }

  if (parsedUrl.hostname !== 'github.com' && parsedUrl.hostname !== 'www.github.com') {
    throw new Error('Only github.com repository URLs are supported.');
  }

  const pathSegments = parsedUrl.pathname.split('/').filter(Boolean);
  if (pathSegments.length < 2) {
    throw new Error('Invalid GitHub URL path. Use: https://github.com/owner/repo');
  }

  const [owner, repo] = pathSegments;

  if (!GITHUB_NAME_REGEX.test(owner) || !GITHUB_NAME_REGEX.test(repo)) {
    throw new Error('Invalid characters in GitHub repository owner or name.');
  }

  return { owner, repo };
};

/**
 * File path ignore patterns (test files, mocks, build artifacts, dotfiles, lock files).
 */
const isIgnoredPath = (filePath) => {
  return (
    /(^|\/)(tests?|__tests__|spec|specs|e2e|dist|build|\.next|\.nuxt|out|coverage|node_modules|vendor|mocks?|fixtures|examples?|docs?|\.github|\.vscode)\//i.test(filePath) ||
    /\.(test|spec|d)\.[a-z]+$/i.test(filePath) ||
    /\.(min|bundle|chunk)\.[a-z]+$/i.test(filePath) ||
    /(webpack|vite|rollup|babel|jest|eslint|prettier|tailwind|postcss)\.config\.[a-z]+$/i.test(filePath) ||
    /(\.env|\.pem|\.key|id_rsa|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/i.test(filePath)
  );
};

const getFilePriority = (filePath) => {
  const lower = filePath.toLowerCase();
  // Tier 1: Security Critical (Routes, Controllers, API handlers, Auth, Entrypoints)
  if (/(routes?|controllers?|api|endpoints?|handlers?|auth|middleware|server\.[a-z]+|app\.[a-z]+|index\.[a-z]+)/i.test(lower)) {
    return 100;
  }
  // Tier 2: Core Data / Logic (Models, Services, DB, Config)
  if (/(models?|services?|db|database|config|helpers?|utils?)/i.test(lower)) {
    return 50;
  }
  // Tier 3: General application code
  if (lower.startsWith('src/') || lower.startsWith('lib/')) {
    return 20;
  }
  return 10;
};

/**
 * Fetches JS/TS source files from the default branch of a GitHub repository.
 */
exports.getRepoFiles = async (owner, repo) => {
  try {
    const octokit = getOctokit();
    const { data: repoData } = await octokit.repos.get({
      owner,
      repo
    });

    const branch = repoData.default_branch || 'main';

    const { data: branchData } = await octokit.repos.getBranch({
      owner,
      repo,
      branch
    });

    const sha = branchData.commit.sha;

    const { data: treeData } = await octokit.git.getTree({
      owner,
      repo,
      tree_sha: sha,
      recursive: 'true'
    });

    if (treeData.truncated) throw new Error('Incomplete repository tree.');
    const allSourceFiles = (treeData.tree || [])
      .filter(
        item =>
          item.type === 'blob' &&
          /\.(js|ts|jsx|tsx|mjs|cjs)$/.test(item.path) &&
          !isIgnoredPath(item.path)
      )
      .sort((a, b) => getFilePriority(b.path) - getFilePriority(a.path));

    const totalFound = allSourceFiles.length;
    const capped = totalFound > FILE_LIMIT;
    const filesToScan = allSourceFiles.slice(0, FILE_LIMIT);

    return {
      branch,
      commitSha: sha,
      files: filesToScan.map(file => ({
        path: file.path,
        sha: file.sha
      })),
      totalFound,
      scannedCount: filesToScan.length,
      capped
    };
  } catch (error) {
    logger.error({ err: error, owner, repo }, 'GitHub getRepoFiles failed.');
    throw error;
  }
};

/**
 * Fetches raw content of a specific file blob.
 */
exports.getFileContent = async (owner, repo, filePath, fileSha) => {
  try {
    const octokit = getOctokit();
    const { data } = await octokit.git.getBlob({
      owner,
      repo,
      file_sha: fileSha
    });

    if (!data || typeof data.content !== 'string') {
      return null;
    }

    return data.encoding === 'base64'
      ? Buffer.from(data.content, 'base64').toString('utf-8')
      : data.content;
  } catch (error) {
    logger.error({ err: error, filePath }, 'GitHub getFileContent failed.');
    return null;
  }
};

/**
 * Fetches modified/added JS/TS files in a Pull Request.
 */
exports.getPRFiles = async (owner, repo, pullNumber) => {
  try {
    const octokit = getOctokit();
    const files = await octokit.paginate(
      octokit.pulls.listFiles,
      {
        owner,
        repo,
        pull_number: pullNumber,
        per_page: 100
      }
    );

    const fileDetails = [];

    for (const file of files) {
      if (
        ['added', 'modified'].includes(file.status) &&
        /\.(js|ts|jsx|tsx)$/.test(file.filename) &&
        !isIgnoredPath(file.filename)
      ) {
        const content = await exports.getFileContent(
          owner,
          repo,
          file.filename,
          file.sha
        );

        if (content === null) throw new Error('Unable to read pull request file.');
        if (content) {
          fileDetails.push({
            path: file.filename,
            content
          });
        }
      }
    }

    return fileDetails;
  } catch (error) {
    logger.error({ err: error, owner, repo, pullNumber }, 'GitHub getPRFiles failed.');
    throw error;
  }
};

/**
 * Posts inline review comments to a Pull Request.
 */
exports.postPRReviewComments = async (owner, repo, pullNumber, commitSha, findings) => {
  if (!findings || findings.length === 0) {
    return;
  }

  const comments = findings.map(f => ({
    path: f.filePath,
    line: Math.max(1, f.lineNumber || 1),
    body: `**[${String(f.severity).toUpperCase()}] ${f.title || 'Security Finding'}**\n\n${f.description}\n\n\`\`\`javascript\n// Suggested Remediation\n${f.suggestedFix || 'No fix provided'}\n\`\`\``
  }));

  try {
    const octokit = getOctokit();
    await octokit.pulls.createReview({
      owner,
      repo,
      pull_number: pullNumber,
      commit_id: commitSha,
      event: 'COMMENT',
      comments
    });
  } catch (error) {
    logger.error({ err: error, owner, repo, pullNumber }, 'GitHub postPRReviewComments failed.');
  }
};
