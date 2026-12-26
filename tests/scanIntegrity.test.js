const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Isolate the queue processor from Redis, MongoDB and external providers.
function load(file, dependencies) {
  const module = { exports: {} };
  const source = fs.readFileSync(require.resolve(file), 'utf8');
  vm.runInNewContext(source, {
    module, process: { env: {} },
    require(name) {
      if (!(name in dependencies)) throw new Error('Unexpected dependency ' + name);
      return dependencies[name];
    }
  });
  return module.exports;
}

const logger = { info() {}, warn() {}, error() {} };

function fixture() {
  const scan = {};
  const rows = [];
  const github = {
    getRepoFiles: () => ({
      branch: 'develop', commitSha: 'abc', scannedCount: 2, totalFound: 2,
      files: [{ path: 'a.js' }, { path: 'b.js' }]
    }),
    getFileContent: () => 'code'
  };
  const worker = load('../src/queues/scanWorker', {
    bullmq: { Worker: class {
      constructor(name, run) { this.run = run; }
      on() {}
    } },
    '../config/redis': {}, '../config/logger': logger, '../models/Organization': {},
    '../models/RepoScan': {
      findByIdAndUpdate(id, update) {
        for (const [key, value] of Object.entries(update.$inc || {})) scan[key] += value;
        if (!update.$inc || update.$set) Object.assign(scan, update.$set || update);
        return scan;
      }
    },
    '../models/ScanFinding': {
      deleteMany(filter) { assert.equal(filter.scanId, 'one'); rows.length = 0; },
      insertMany(records) { rows.push(...records); }
    },
    '../services/githubService': github,
    '../services/astParser': { extractRelevantCodeBlocks: s => s },
    '../services/groqService': { analyzeCodeSnippet: () => [{ severity: 'HIGH' }] }
  });
  const run = () => worker.run({ name: 'analyze-repo', data: { scanId: 'one' }, attemptsMade: 0 });
  return { run, scan, rows, github };
}

test('replay replaces previous findings and resets progress', async () => {
  const { run, rows, scan } = fixture();
  await run();
  await run();
  assert.equal(rows.length, 2);
  assert.equal(scan.scannedFiles, 2);
  assert.equal(scan.qualityScore, 80);
});

test('records actual revision and skips empty files', async () => {
  const { run, scan, github } = fixture();
  github.getFileContent = (owner, repo, path) => path === 'a.js' ? '' : 'code';
  await run();
  assert.equal(scan.branch, 'develop');
  assert.equal(scan.commitSha, 'abc');
  assert.equal(scan.skippedFiles, 1);
  assert.equal(scan.scannedFiles, 1);
});

test('unreadable files and empty scans cannot earn scores', async () => {
  for (const content of [null, '']) {
    const { run, scan, github } = fixture();
    github.getFileContent = () => content;
    await assert.rejects(run);
    assert.equal(scan.status, 'failed');
    assert.equal(scan.scannedFiles, 0);
    assert.equal(scan.qualityScore, null);
  }
});

test('missing credentials, malformed responses and provider outages fail closed', async () => {
  const env = {};
  const service = load('../src/services/groqService', {
    'groq-sdk': class {
      constructor() {
        this.chat = { completions: { create() { throw new Error('offline'); } } };
      }
    },
    '../config/env': env, '../config/logger': logger, '../schemas/analysisSchema': {}
  });
  for (const raw of ['', '{}', 'bad data', '{"issues":[]']) {
    assert.throws(() => service.parseAndValidateResponse(raw, 'a.js'));
  }
  await assert.rejects(service.analyzeCodeSnippet('a.js', 'code'), /configured/);
  env.GROQ_API_KEY = 'test';
  await assert.rejects(service.analyzeCodeSnippet('a.js', 'code'), /unavailable/);
});
