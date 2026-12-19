import mongoose from 'mongoose';

// One row per search attempt. Gives the admin a discovery history and makes failures visible.
const schema = new mongoose.Schema({
  trigger: { type: String, enum: ['manual', 'scheduled'], default: 'manual' },
  provider: { type: String, default: 'osm' },
  category: { type: String, default: '' },
  city: { type: String, default: '' },
  status: { type: String, enum: ['running', 'success', 'partial', 'failed'], default: 'running', index: true },
  found: { type: Number, default: 0 }, added: { type: Number, default: 0 },
  duplicates: { type: Number, default: 0 }, websitesChecked: { type: Number, default: 0 },
  error: { type: String, default: '' },
  startedAt: { type: Date, default: Date.now }, finishedAt: { type: Date, default: null },
  triggeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null }
}, { timestamps: true });

schema.index({ startedAt: -1 });
export const DiscoveryRun = mongoose.model('DiscoveryRun', schema);
