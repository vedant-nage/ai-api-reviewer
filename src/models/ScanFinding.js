const mongoose = require('mongoose');

const scanFindingSchema = new mongoose.Schema({
  // Tenancy References
  scanId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RepoScan',
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    index: true
  },

  // Webhook-specific fields
  githubOrgId: {
    type: String,
    index: true
  },
  repoName: {
    type: String,
    trim: true
  },
  prNumber: {
    type: Number,
    index: true
  },

  // Issue Details
  filePath: {
    type: String,
    required: true,
    trim: true
  },
  lineNumber: {
    type: Number,
    default: 1
  },
  severity: {
    type: String,
    enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'critical', 'high', 'medium', 'low'],
    default: 'MEDIUM'
  },
  category: {
    type: String,
    enum: ['SECURITY', 'PERFORMANCE', 'DESIGN', 'STYLE', 'BUG', 'security', 'performance', 'design', 'style', 'bug'],
    default: 'SECURITY'
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  suggestedFix: {
    type: String,
    trim: true
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

scanFindingSchema.index({ orgId: 1, createdAt: -1 });
scanFindingSchema.index({ githubOrgId: 1, createdAt: -1 });
scanFindingSchema.index({ scanId: 1, severity: 1 });
scanFindingSchema.index({ prNumber: 1, orgId: 1 });

module.exports = mongoose.model('ScanFinding', scanFindingSchema);
