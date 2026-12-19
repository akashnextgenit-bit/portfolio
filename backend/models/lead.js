import mongoose from 'mongoose';

const leadSchema = new mongoose.Schema({
  leadId: { type: String, unique: true, index: true },
  businessName: { type: String, required: true, trim: true, maxlength: 180 },
  contactPerson: { type: String, trim: true, maxlength: 120, default: '' },
  industry: { type: String, trim: true, maxlength: 100, default: '' },
  city: { type: String, trim: true, maxlength: 100, default: '' },
  state: { type: String, trim: true, maxlength: 100, default: '' },
  email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
  phone: { type: String, trim: true, maxlength: 30, default: '' },
  whatsapp: { type: String, trim: true, maxlength: 30, default: '' },
  whatsappOptIn: { type: Boolean, default: false },
  whatsappOptInAt: { type: Date, default: null },
  whatsappConsentSource: { type: String, trim: true, maxlength: 300, default: '' },
  website: { type: String, trim: true, maxlength: 500, default: '' },
  linkedin: { type: String, trim: true, maxlength: 500, default: '' },
  instagram: { type: String, trim: true, maxlength: 500, default: '' },
  requiredService: { type: String, trim: true, maxlength: 160, default: '' },
  businessProblem: { type: String, trim: true, maxlength: 2000, default: '' },
  opportunity: { type: String, trim: true, maxlength: 2000, default: '' },
  leadSource: { type: String, trim: true, maxlength: 160, default: 'Manual' },
  sourceUrl: { type: String, trim: true, maxlength: 500, default: '' },
  budget: { type: Number, min: 0, default: null },
  priority: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
  status: { type: String, enum: ['new','researched','qualified','contacted','reply_received','interested','meeting_scheduled','proposal_sent','negotiation','won','lost','not_interested'], default: 'new', index: true },
  contactDate: { type: Date, default: null },
  followUpDate: { type: Date, default: null, index: true },
  notes: { type: String, trim: true, maxlength: 5000, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' }
}, { timestamps: true });

leadSchema.index({ businessName: 1, city: 1 });
leadSchema.index({ email: 1 });
leadSchema.index({ phone: 1 });
leadSchema.index({ status: 1, followUpDate: 1 });
leadSchema.pre('validate', function(next) {
  if (!this.leadId) this.leadId = `ANIT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  next();
});

export const Lead = mongoose.model('Lead', leadSchema);
