process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-jest';

jest.mock('../src/models/RepoScan', () => ({
  exists: jest.fn(),
  create: jest.fn()
}));
jest.mock('../src/models/Organization', () => ({
  findById: jest.fn(),
  create: jest.fn(),
  findByIdAndUpdate: jest.fn()
}));
jest.mock('../src/models/User', () => ({
  exists: jest.fn(),
  updateOne: jest.fn(),
  findOneAndUpdate: jest.fn()
}));
jest.mock('../src/services/githubService', () => ({
  parseRepoUrl: jest.fn()
}));
jest.mock('../src/queues/scanQueue', () => ({
  scanQueue: { add: jest.fn() }
}));

const mongoose = require('mongoose');
const RepoScan = require('../src/models/RepoScan');
const Organization = require('../src/models/Organization');
const User = require('../src/models/User');
const githubService = require('../src/services/githubService');
const { scanQueue } = require('../src/queues/scanQueue');
const repoController = require('../src/controllers/repoController');

const userId = new mongoose.Types.ObjectId().toString();
const orgId = new mongoose.Types.ObjectId().toString();
const scanId = new mongoose.Types.ObjectId().toString();

function createResponse() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function createRequest() {
  return {
    body: { repoUrl: 'https://github.com/example/api' },
    user: { userId, orgId }
  };
}

describe('one repository scan per user', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    githubService.parseRepoUrl.mockReturnValue({ owner: 'example', repo: 'api' });
    RepoScan.exists.mockResolvedValue(null);
    RepoScan.create.mockResolvedValue({ _id: scanId });
    Organization.findById.mockResolvedValue({
      _id: orgId,
      scansUsedThisMonth: 0,
      monthlyScanLimit: 50
    });
    Organization.findByIdAndUpdate.mockResolvedValue(null);
    User.exists.mockResolvedValue(null);
    User.findOneAndUpdate.mockResolvedValue({ _id: userId });
    User.updateOne.mockResolvedValue(null);
    scanQueue.add.mockResolvedValue(null);
  });

  test('allows the first scan and atomically marks the account as used', async () => {
    const res = createResponse();

    await repoController.scanRepo(createRequest(), res, jest.fn());

    expect(User.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: userId, hasUsedScan: { $ne: true } },
      { $set: { hasUsedScan: true } },
      { new: true }
    );
    expect(RepoScan.create).toHaveBeenCalledTimes(1);
    expect(scanQueue.add).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(202);
  });

  test('rejects users who already have a scan record', async () => {
    RepoScan.exists.mockResolvedValue({ _id: scanId });
    const res = createResponse();

    await repoController.scanRepo(createRequest(), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: 'Scan limit exceeded: your account has already used its one repository scan.'
    });
    expect(User.updateOne).toHaveBeenCalledWith(
      { _id: userId },
      { $set: { hasUsedScan: true } }
    );
    expect(Organization.findById).not.toHaveBeenCalled();
    expect(scanQueue.add).not.toHaveBeenCalled();
  });

  test('rejects accounts already marked as having used their scan', async () => {
    User.exists.mockResolvedValue({ _id: userId });
    const res = createResponse();

    await repoController.scanRepo(createRequest(), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: 'Scan limit exceeded: your account has already used its one repository scan.'
    });
    expect(Organization.findById).not.toHaveBeenCalled();
    expect(scanQueue.add).not.toHaveBeenCalled();
  });

  test('rejects a concurrent request when another request claimed the scan', async () => {
    User.findOneAndUpdate.mockResolvedValue(null);
    const res = createResponse();

    await repoController.scanRepo(createRequest(), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: 'Scan limit exceeded: your account has already used its one repository scan.'
    });
    expect(Organization.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(RepoScan.create).not.toHaveBeenCalled();
    expect(scanQueue.add).not.toHaveBeenCalled();
  });
});
