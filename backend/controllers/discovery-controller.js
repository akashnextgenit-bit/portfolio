import { DiscoveredBusiness, LEAD_STATUSES } from '../models/discovered-business.js';
import { DiscoveryRun } from '../models/discovery-run.js';
import { Lead } from '../models/lead.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';
import { CATEGORIES, toCsv } from '../services/discovery/util.js';
import { runSearch } from '../services/discovery/runner.js';
import { runDailyDiscovery, startOfToday } from '../services/discovery/scheduler.js';
import { getConfig, saveConfig, getProviderStates, updateProviderState, recordProviderResult, PROVIDERS } from '../services/discovery/store.js';
import { buildOverpassQuery, fetchOverpass, OVERPASS_DEFAULT } from '../services/discovery/osm.js';
import { checkWebsite } from '../services/discovery/website-check.js';
import { scoreLead } from '../services/discovery/scoring.js';
import { buildOutreach } from '../services/discovery/outreach.js';

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SORTS = { score: { score: -1, researchedAt: -1 }, recent: { researchedAt: -1 }, name: { businessName: 1 } };

function buildFilter(q) {
  const f = {};
  if (q.q) {
    const re = new RegExp(escapeRe(String(q.q).slice(0, 80)), 'i');
    f.$or = [{ businessName: re }, { city: re }, { industry: re }, { email: re }, { phone: re }];
  }
  if (q.city) f.city = new RegExp(`^${escapeRe(String(q.city).slice(0, 80))}$`, 'i');
  if (q.industry && CATEGORIES[q.industry]) f.industry = q.industry;
  if (q.leadType && ['business', 'college', 'agency_partner'].includes(q.leadType)) f.leadType = q.leadType;
  if (q.websiteStatus) f.websiteStatus = String(q.websiteStatus);
  if (q.leadStatus && LEAD_STATUSES.includes(q.leadStatus)) f.leadStatus = q.leadStatus;
  if (q.minScore !== undefined && q.minScore !== '') f.score = { $gte: Math.max(0, Math.min(100, Number(q.minScore) || 0)) };
  if (q.contact === 'email') f.emailValid = true;
  if (q.contact === 'phone') f.phone = { $ne: '' };
  if (q.today === 'true') f.createdAt = { $gte: startOfToday() };
  return f;
}

export const providersList = asyncHandler(async (req, res) => {
  res.json({ items: await getProviderStates(), attribution: '© OpenStreetMap contributors (ODbL). Required when OSM data is shown or exported.' });
});

export const updateProvider = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const def = PROVIDERS.find((p) => p.id === id);
  if (!def) throw new AppError('Unknown provider.', 404);
  if (def.evaluated) throw new AppError('This source was evaluated and is not available for enablement.', 400);
  if (typeof req.body.enabled !== 'boolean') throw new AppError('enabled must be true or false.', 400);
  if (id === 'google_places' && req.body.enabled && !process.env.GOOGLE_PLACES_API_KEY) throw new AppError('Set GOOGLE_PLACES_API_KEY in the backend environment before enabling Google Places.', 400);
  await updateProviderState(id, { enabled: req.body.enabled });
  res.json({ items: await getProviderStates() });
});

export const testProvider = asyncHandler(async (req, res) => {
  const id = req.params.id;
  const now = new Date();
  let ok = false, message = '';
  try {
    if (id === 'osm') {
      await fetchOverpass('[out:json][timeout:10];node(1);out 1;', { retries: 0, timeoutMs: 15000 });
      ok = true; message = `OpenStreetMap Overpass responded (${OVERPASS_DEFAULT.includes('overpass-api.de') ? 'public server' : 'custom endpoint'}).`;
    } else if (id === 'website_check') {
      const r = await checkWebsite('https://akashnextgenit.vercel.app/', { timeoutMs: 8000 });
      ok = r.status === 'ok'; message = ok ? 'Website checker can read a public page.' : `Website check returned: ${r.error || r.status}`;
    } else if (id === 'google_places') {
      if (!process.env.GOOGLE_PLACES_API_KEY) throw new Error('GOOGLE_PLACES_API_KEY is not set.');
      const { fetchGooglePlaces } = await import('../services/discovery/google.js');
      await fetchGooglePlaces({ city: 'Pune', category: 'hospital', categoryLabel: 'Hospital' });
      ok = true; message = 'Google Places responded.';
    } else {
      throw new AppError('This provider has no connection test.', 400);
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    ok = false; message = err.message;
  }
  await updateProviderState(id, { lastTestAt: now, ...(ok ? { lastSuccessAt: now, lastError: '', lastErrorAt: null } : { lastErrorAt: now, lastError: message.slice(0, 300) }) });
  res.status(ok ? 200 : 502).json({ ok, message, items: await getProviderStates() });
});

export const getDiscoveryConfig = asyncHandler(async (req, res) => {
  res.json({ config: await getConfig(), categories: Object.entries(CATEGORIES).map(([key, c]) => ({ key, label: c.label })), automaticScheduler: process.env.DISCOVERY_AUTO === 'true' });
});

export const updateDiscoveryConfig = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const patch = {};
  if (b.enabled !== undefined) patch.enabled = Boolean(b.enabled);
  if (b.dailyTarget !== undefined) {
    const n = Number(b.dailyTarget);
    if (!Number.isInteger(n) || n < 1 || n > 200) throw new AppError('Daily target must be a whole number from 1 to 200.', 400);
    patch.dailyTarget = n;
  }
  if (b.minScore !== undefined) {
    const n = Number(b.minScore);
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new AppError('Minimum score must be from 0 to 100.', 400);
    patch.minScore = n;
  }
  if (b.cities !== undefined) {
    const list = (Array.isArray(b.cities) ? b.cities : String(b.cities).split(','))
      .map((c) => String(c).replace(/[^\p{L}\s.-]/gu, '').trim()).filter(Boolean).slice(0, 10);
    if (!list.length) throw new AppError('Add at least one city.', 400);
    patch.cities = [...new Set(list)];
  }
  if (b.categories !== undefined) {
    const list = (Array.isArray(b.categories) ? b.categories : []).filter((k) => CATEGORIES[k]);
    if (!list.length) throw new AppError('Choose at least one valid category.', 400);
    patch.categories = list;
  }
  const config = await saveConfig(patch, req.admin._id);
  res.json({ config });
});

export const runDiscovery = asyncHandler(async (req, res) => {
  const city = String(req.body.city || '').replace(/[^\p{L}\s.-]/gu, '').trim().slice(0, 60);
  const category = String(req.body.category || req.body.industry || '');
  if (!city) throw new AppError('City is required.', 400);
  if (!CATEGORIES[category]) throw new AppError('Choose a valid industry category.', 400);
  const provider = req.body.provider === 'google_places' ? 'google_places' : 'osm';
  const result = await runSearch({ city, category, trigger: 'manual', triggeredBy: req.admin._id, provider });
  if (!result.ok) return res.status(502).json({ ...result, error: result.error, message: `Search failed: ${result.error}` });
  res.json({ ...result, message: `${result.found} results found, ${result.added} new prospects saved, ${result.duplicates} duplicates skipped.` });
});

export const runDailyNow = asyncHandler(async (req, res) => {
  const result = await runDailyDiscovery({ trigger: 'manual', triggeredBy: req.admin._id });
  res.json(result);
});

export const listRuns = asyncHandler(async (req, res) => {
  const items = await DiscoveryRun.find().sort({ startedAt: -1 }).limit(30).lean();
  res.json({ items });
});

export const discoveryStats = asyncHandler(async (req, res) => {
  const today = startOfToday();
  const [total, newToday, noWebsite, outdated, needingSoftware, aiPotential, college, agencyPartners, validEmail, withPhone, qualified, promoted] = await Promise.all([
    DiscoveredBusiness.countDocuments(),
    DiscoveredBusiness.countDocuments({ createdAt: { $gte: today } }),
    DiscoveredBusiness.countDocuments({ websiteStatus: 'missing' }),
    DiscoveredBusiness.countDocuments({ $or: [{ websiteStatus: { $in: ['broken', 'unreachable'] } }, { 'siteCheck.outdated': true }, { 'siteCheck.mobileReady': 'no' }] }),
    DiscoveredBusiness.countDocuments({ opportunityType: 'software_gap' }),
    DiscoveredBusiness.countDocuments({ aiPotential: true }),
    DiscoveredBusiness.countDocuments({ leadType: 'college' }),
    DiscoveredBusiness.countDocuments({ leadType: 'agency_partner' }),
    DiscoveredBusiness.countDocuments({ emailValid: true }),
    DiscoveredBusiness.countDocuments({ phone: { $ne: '' } }),
    DiscoveredBusiness.countDocuments({ leadStatus: 'qualified' }),
    DiscoveredBusiness.countDocuments({ promotedLead: { $ne: null } })
  ]);
  const cfg = await getConfig();
  res.json({ total, newToday, noWebsite, outdated, needingSoftware, aiPotential, college, agencyPartners, validEmail, withPhone, qualified, promoted, dailyTarget: cfg.dailyTarget, targetProgress: Math.min(100, Math.round((newToday / Math.max(1, cfg.dailyTarget)) * 100)) });
});

export const listDiscovered = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const filter = buildFilter(req.query);
  const sort = SORTS[req.query.sort] || SORTS.score;
  const [items, total] = await Promise.all([
    DiscoveredBusiness.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    DiscoveredBusiness.countDocuments(filter)
  ]);
  res.json({ items, total, page, limit, pages: Math.ceil(total / limit) });
});

const EXPORT_COLUMNS = [
  { label: 'Business name', value: (r) => r.businessName },
  { label: 'Lead type', value: (r) => r.leadType },
  { label: 'Industry', value: (r) => CATEGORIES[r.industry]?.label || r.industry },
  { label: 'City (searched)', value: (r) => r.city },
  { label: 'State', value: (r) => r.state },
  { label: 'Address', value: (r) => r.address },
  { label: 'Phone (as listed)', value: (r) => r.phone },
  { label: 'Email (as listed)', value: (r) => r.email },
  { label: 'Email format valid', value: (r) => (r.emailValid ? 'yes' : 'no') },
  { label: 'WhatsApp (published only)', value: (r) => r.whatsapp },
  { label: 'Website', value: (r) => r.website },
  { label: 'Website status', value: (r) => r.websiteStatus },
  { label: 'Lead score (0-100)', value: (r) => r.score },
  { label: 'Recommended service', value: (r) => r.recommendedService },
  { label: 'Observations (potential opportunities)', value: (r) => (r.reasons || []).join(' | ') },
  { label: 'Evidence', value: (r) => (r.evidence || []).join(' | ') },
  { label: 'Lead status', value: (r) => r.leadStatus },
  { label: 'Source URL', value: (r) => r.sourceUrl },
  { label: 'Data source', value: (r) => r.source },
  { label: 'Data licence', value: (r) => (r.sourceType === 'osm' ? 'ODbL, © OpenStreetMap contributors' : '') },
  { label: 'Discovered on', value: (r) => (r.researchedAt ? new Date(r.researchedAt).toISOString().slice(0, 10) : '') }
];

export const exportDiscovered = asyncHandler(async (req, res) => {
  const rows = await DiscoveredBusiness.find(buildFilter(req.query)).sort(SORTS.score).limit(5000).lean();
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="client-finder-${date}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(toCsv(rows, EXPORT_COLUMNS));
});

export const promoteDiscovery = asyncHandler(async (req, res) => {
  const item = await DiscoveredBusiness.findById(req.params.id);
  if (!item) throw new AppError('Discovered business not found.', 404);
  if (item.promotedLead) return res.status(200).json({ item, message: 'Already added to Lead CRM.' });
  const nameRe = new RegExp(`^${escapeRe(item.businessName)}$`, 'i');
  const cityRe = new RegExp(`^${escapeRe(item.city)}$`, 'i');
  let lead = await Lead.findOne({ businessName: nameRe, city: cityRe });
  if (!lead && item.phone) lead = await Lead.findOne({ phone: item.phone });
  if (!lead) {
    lead = await Lead.create({
      businessName: item.businessName, industry: item.industry, city: item.city, state: item.state,
      phone: item.phone, email: item.emailValid ? item.email : '', website: item.website,
      leadSource: 'AI Client Finder – OpenStreetMap', sourceUrl: item.sourceUrl, opportunity: item.opportunity,
      requiredService: item.recommendedService,
      priority: item.score >= 70 ? 'high' : item.score >= 50 ? 'medium' : 'low',
      status: 'researched',
      notes: `Found via ${item.source}. Website status: ${item.websiteStatus}. Score ${item.score}/100 is a prioritisation score, not a conversion probability. Review before contacting.`,
      createdBy: req.admin._id
    });
  }
  item.promotedLead = lead._id;
  item.leadStatus = item.leadStatus === 'new' ? 'qualified' : item.leadStatus;
  await item.save();
  res.status(201).json({ item, lead, message: 'Business added to Lead CRM.' });
});

export const checkWebsiteNow = asyncHandler(async (req, res) => {
  const item = await DiscoveredBusiness.findById(req.params.id);
  if (!item) throw new AppError('Discovered business not found.', 404);
  const site = item.website ? await checkWebsite(item.website) : null;
  const scored = scoreLead({
    name: item.businessName, category: item.industry, city: item.city, website: item.website,
    email: item.emailValid ? item.email : '', phone: item.phone, whatsapp: item.whatsapp, linkedin: item.linkedin, instagram: item.instagram
  }, site);
  item.siteCheck = site;
  item.websiteStatus = site ? site.status : 'missing';
  item.websiteAvailability = site?.status === 'ok' ? 'found' : site ? 'not_found' : 'not_found';
  Object.assign(item, { score: scored.score, reasons: scored.reasons, evidence: scored.evidence, recommendedService: scored.recommendedService, opportunityType: scored.opportunityType, approach: scored.approach, aiPotential: scored.aiPotential });
  await item.save();
  res.json({ item, site });
});

export const getOutreach = asyncHandler(async (req, res) => {
  const item = await DiscoveredBusiness.findById(req.params.id).lean();
  if (!item) throw new AppError('Discovered business not found.', 404);
  res.json({ outreach: buildOutreach({ ...item, contactPerson: item.contactPerson }) });
});

export const updateLeadStatus = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const patch = {};
  if (b.leadStatus !== undefined) {
    if (!LEAD_STATUSES.includes(b.leadStatus)) throw new AppError('Invalid lead status.', 400);
    patch.leadStatus = b.leadStatus;
    if (b.leadStatus === 'contacted') patch.lastContactedAt = new Date();
  }
  if (b.followUpDate !== undefined) {
    const d = b.followUpDate ? new Date(b.followUpDate) : null;
    if (d && Number.isNaN(d.getTime())) throw new AppError('Follow-up date is invalid.', 400);
    patch.followUpDate = d;
  }
  if (b.notes !== undefined) patch.notes = String(b.notes).slice(0, 2000);
  const item = await DiscoveredBusiness.findByIdAndUpdate(req.params.id, patch, { new: true, runValidators: true });
  if (!item) throw new AppError('Discovered business not found.', 404);
  res.json({ item });
});
