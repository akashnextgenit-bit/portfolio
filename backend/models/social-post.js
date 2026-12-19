import mongoose from 'mongoose';
const socialPostSchema = new mongoose.Schema({
  platform: { type: String, enum: ['linkedin_founder','linkedin_company','instagram','facebook','youtube','google_business'], required: true, index: true },
  title: { type: String, trim: true, maxlength: 180, default: '' },
  caption: { type: String, trim: true, maxlength: 10000, required: true },
  hashtags: { type: [String], default: [] },
  contentType: { type: String, enum: ['educational','case_study','promotion','behind_scenes','announcement','video','other'], default: 'educational' },
  scheduledAt: { type: Date, default: null, index: true },
  status: { type: String, enum: ['idea','draft','scheduled','published','cancelled'], default: 'draft', index: true },
  publishedUrl: { type: String, trim: true, maxlength: 1000, default: '' },
  notes: { type: String, trim: true, maxlength: 2000, default: '' },
  performance: { impressions: { type: Number, min: 0, default: 0 }, likes: { type: Number, min: 0, default: 0 }, comments: { type: Number, min: 0, default: 0 }, clicks: { type: Number, min: 0, default: 0 } },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' }
}, { timestamps: true });
socialPostSchema.index({ platform: 1, scheduledAt: 1, status: 1 });
export const SocialPost = mongoose.model('SocialPost', socialPostSchema);
