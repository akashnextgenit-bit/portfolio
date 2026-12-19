import mongoose from 'mongoose';

export const LEAD_STATUSES = ['new', 'qualified', 'contacted', 'follow_up', 'interested', 'meeting_scheduled', 'proposal_sent', 'converted', 'not_interested'];
export const WEBSITE_STATUSES = ['missing', 'ok', 'broken', 'unreachable', 'blocked', 'unchecked', 'found', 'not_found', 'unknown'];

// Existing fields are kept as they were so records from the earlier Google Places
// version still load. New fields are optional, so old documents are unaffected.
const schema = new mongoose.Schema({
  placeId: { type: String, unique: true, sparse: true, index: true },
  sourceId: { type: String, unique: true, sparse: true, index: true },
  sourceType: { type: String, enum: ['osm', 'google_places', 'manual', 'csv'], default: 'osm' },
  fingerprint: { type: String, default: '', index: true },
  businessName: { type: String, required: true, trim: true, maxlength: 180 },
  leadType: { type: String, enum: ['business', 'college', 'agency_partner'], default: 'business', index: true },
  contactPerson: { type: String, default: '' },
  industry: { type: String, default: '' }, city: { type: String, default: '' }, state: { type: String, default: '' },
  address: { type: String, default: '' }, website: { type: String, default: '' }, phone: { type: String, default: '' },
  email: { type: String, default: '' }, emailValid: { type: Boolean, default: false },
  whatsapp: { type: String, default: '' }, linkedin: { type: String, default: '' }, instagram: { type: String, default: '' },
  lat: { type: Number, default: null }, lon: { type: Number, default: null },
  sourceUrl: { type: String, default: '' }, source: { type: String, default: 'OpenStreetMap (Overpass API)' },
  websiteAvailability: { type: String, enum: ['found', 'not_found', 'unknown'], default: 'unknown' },
  websiteStatus: { type: String, enum: WEBSITE_STATUSES, default: 'unchecked', index: true },
  siteCheck: { type: mongoose.Schema.Types.Mixed, default: null },
  opportunity: { type: String, default: '' }, recommendedService: { type: String, default: '' },
  opportunityType: { type: String, default: 'review' }, approach: { type: String, default: '' },
  aiPotential: { type: Boolean, default: false },
  reasons: [{ type: String }], evidence: [{ type: String }],
  score: { type: Number, min: 0, max: 100, default: 0, index: true },
  verificationStatus: { type: String, enum: ['api_verified', 'source_listed', 'needs_review'], default: 'needs_review' },
  leadStatus: { type: String, enum: LEAD_STATUSES, default: 'new', index: true },
  followUpDate: { type: Date, default: null }, lastContactedAt: { type: Date, default: null },
  notes: { type: String, default: '', maxlength: 2000 },
  promotedLead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
  researchedAt: { type: Date, default: Date.now, index: true },
  rawTypes: [{ type: String }]
}, { timestamps: true });

schema.index({ businessName: 1, city: 1 });
export const DiscoveredBusiness = mongoose.model('DiscoveredBusiness', schema);
