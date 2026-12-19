import mongoose from 'mongoose';
const outreachMessageSchema = new mongoose.Schema({
  lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true, index: true },
  channel: { type: String, enum: ['email','whatsapp','linkedin','follow_up','proposal'], required: true },
  subject: { type: String, maxlength: 250, default: '' },
  message: { type: String, required: true, maxlength: 10000 },
  status: { type: String, enum: ['draft','sent','replied','failed','cancelled'], default: 'draft', index: true },
  sentAt: { type: Date, default: null },
  providerMessageId: { type: String, maxlength: 200, default: '' },
  failureReason: { type: String, maxlength: 1000, default: '' },
  notes: { type: String, maxlength: 1000, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' }
}, { timestamps: true });
outreachMessageSchema.index({ lead: 1, createdAt: -1 });
export const OutreachMessage = mongoose.model('OutreachMessage', outreachMessageSchema);
