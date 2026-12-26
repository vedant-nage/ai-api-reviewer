const mongoose = require('mongoose');

const repoScanSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    index: true
  },
  repoUrl: {
    type: String,
    required: true,
    trim: true
  },
  owner: {
    type: String,
    required: true,
    trim: true
  },
  repo: {
    type: String,
    required: true,
    trim: true
  },
  branch: {
    type: String,
    default: null
  },
  commitSha: String,
  skippedFiles: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['queued', 'fetching', 'analyzing', 'completed', 'failed'],
    default: 'queued',
    index: true
  },
  totalFiles: {
    type: Number,
    default: 0
  },
  totalFound: {
    type: Number,
    default: 0
  },
  scannedFiles: {
    type: Number,
    default: 0
  },
  capped: {
    type: Boolean,
    default: false
  },
  findingsCount: {
    type: Number,
    default: 0
  },
  qualityScore: {
    type: Number,
    default: null
  },
  summary: {
    type: String,
    default: ''
  },
  errorMessage: {
    type: String
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  completedAt: {
    type: Date
  }
});

repoScanSchema.index({ orgId: 1, createdAt: -1 });
repoScanSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('RepoScan', repoScanSchema);
