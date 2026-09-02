const mongoose = require('mongoose');

const organizationSchema = new mongoose.Schema({
  githubOrgId: {
    type: String,
    sparse: true,
    unique: true,
    index: true
  },
  name: {
    type: String,
    required: [true, 'Organization name is required'],
    trim: true
  },
  planTier: {
    type: String,
    enum: ['free', 'pro', 'enterprise'],
    default: 'free'
  },
  monthlyScanLimit: {
    type: Number,
    default: 50,
    min: 0
  },
  scansUsedThisMonth: {
    type: Number,
    default: 0,
    min: 0
  },
  billingCycleReset: {
    type: Date,
    default: Date.now
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

organizationSchema.methods.hasRemainingQuota = function () {
  return this.scansUsedThisMonth < this.monthlyScanLimit;
};

const Organization = mongoose.model('Organization', organizationSchema);

module.exports = Organization;