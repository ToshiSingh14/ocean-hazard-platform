const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      index: true,
      trim: true
    },

    actorId: {
      type: String,
      default: null,
      index: true
    },

    actorEmail: {
      type: String,
      default: null
    },

    actorRole: {
      type: String,
      default: null
    },

    targetType: {
      type: String,
      default: null
    },

    targetId: {
      type: String,
      default: null
    },

    status: {
      type: String,
      enum: ['success', 'failure'],
      default: 'success',
      index: true
    },

    ipAddress: {
      type: String,
      default: null
    },

    userAgent: {
      type: String,
      default: null
    },

    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

auditLogSchema.index({ createdAt: -1 });

// Prevent accidental modification of audit records via Mongoose instance methods
auditLogSchema.pre('findOneAndUpdate', function () {
  throw new Error('Audit logs are immutable and cannot be modified');
});

auditLogSchema.pre('updateOne', function () {
  throw new Error('Audit logs are immutable and cannot be modified');
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
