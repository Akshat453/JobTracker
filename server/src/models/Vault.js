import mongoose from 'mongoose';

/**
 * Saved job-board passwords, one document per user. Each secret is encrypted with AES-256-GCM
 * (services/vaultCrypto.js); only the label is stored in plain text. The encrypted fields are never
 * selected unless asked for, so they can't leak into an ordinary response.
 */
const entrySchema = new mongoose.Schema({
  label: { type: String, trim: true, maxlength: 60, required: true },
  iv: { type: String, select: false },
  tag: { type: String, select: false },
  data: { type: String, select: false },
  updatedAt: { type: Date, default: Date.now },
  lastCopiedAt: Date,
});

const vaultSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  entries: [entrySchema],
}, { timestamps: true });

vaultSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.user; delete ret.__v;
    ret.entries = (ret.entries || []).map(({ iv, tag, data, ...rest }) => rest); // eslint-disable-line no-unused-vars
    return ret;
  },
});

export const Vault = mongoose.model('Vault', vaultSchema);
