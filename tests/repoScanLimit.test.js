process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-jest';

jest.mock('../src/models/RepoScan', () => ({
  findOneAndDelete: jest.fn(),
  exists: jest.fn(),
  create: jest.fn()
}));
jest.mock('../src/models/Organization', () => ({
  updateOne: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  findOneAndUpdate: jest.fn()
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
    Organization.findOneAndUpdate.mockResolvedValue({ _id: orgId });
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
    expect(User.updateOne).not.toHaveBeenCalled();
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
    expect(Organization.findOneAndUpdate).not.toHaveBeenCalled();
    expect(RepoScan.create).not.toHaveBeenCalled();
    expect(scanQueue.add).not.toHaveBeenCalled();
  });

  test('releases the account if the last org slot was taken', async () => {
    Organization.findOneAndUpdate.mockResolvedValueOnce(null);
    const res = createResponse();
    await repoController.scanRepo(createRequest(), res, jest.fn());
    expect(Organization.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: orgId, $expr: { $lt: ['$scansUsedThisMonth', '$monthlyScanLimit'] } },
      { $inc: { scansUsedThisMonth: 1 } }
    );
    expect(res.status).toHaveBeenCalledWith(429);
    expect(User.updateOne).toHaveBeenCalledWith({ _id: userId }, { $set: { hasUsedScan: false } });
    expect(RepoScan.create).not.toHaveBeenCalled();
  });

  test('refunds a rejected enqueue and allows retry', async () => {
    scanQueue.add.mockRejectedValueOnce(new Error('offline'));
    RepoScan.findOneAndDelete.mockResolvedValueOnce({ _id: scanId });
    const res = createResponse();
    await repoController.scanRepo(createRequest(), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(503);
    expect(RepoScan.findOneAndDelete).toHaveBeenCalledWith({ _id: scanId, userId, status: 'queued' });
    expect(Organization.updateOne).toHaveBeenCalledWith(
      { _id: orgId, scansUsedThisMonth: { $gt: 0 } }, { $inc: { scansUsedThisMonth: -1 } }
    );
    expect(User.updateOne).toHaveBeenCalledWith({ _id: userId }, { $set: { hasUsedScan: false } });
    await repoController.scanRepo(createRequest(), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(202);
  });

  test('keeps the reservation when a worker already took the job', async () => {
    scanQueue.add.mockRejectedValueOnce(new Error('lost acknowledgement'));
    RepoScan.findOneAndDelete.mockResolvedValueOnce(null);
    const res = createResponse();
    await repoController.scanRepo(createRequest(), res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(202);
    expect(Organization.updateOne).not.toHaveBeenCalled();
    expect(User.updateOne).not.toHaveBeenCalled();
  });
});
