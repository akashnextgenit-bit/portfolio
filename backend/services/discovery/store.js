// Provider status and discovery configuration, kept in the existing Settings collection.
import { Settings } from '../../models/settings.js';

export const PROVIDERS = [
  { id: 'osm', name: 'OpenStreetMap Overpass API', purpose: 'Business discovery by city and category (default source)', cost: 'Free', key: 'None required', limits: 'Fair-use policy: one request at a time, descriptive User-Agent, no bulk scraping. Public servers can be slow or rate-limit; retries are automatic.', core: true },
  { id: 'website_check', name: 'Direct website check', purpose: 'HTTP status, mobile viewport tag, copyright year, enquiry-form detection', cost: 'Free', key: 'None required', limits: '8 second timeout, 256 KB read limit per page, private and internal addresses blocked.', core: true },
  { id: 'google_places', name: 'Google Places API (optional)', purpose: 'Richer listings when you choose to enable it', cost: 'Requires a Google Cloud project with billing enabled. Charges can apply, so it is off by default.', key: 'GOOGLE_PLACES_API_KEY (backend environment variable only)', limits: 'Per Google pricing. Not needed for core features.', optional: true },
  { id: 'wikidata', name: 'Wikidata SPARQL', purpose: 'Evaluated, not enabled', cost: 'Free', key: 'None', limits: 'Covers notable organisations with few local small businesses, so it was not used for lead discovery.', evaluated: true },
  { id: 'local_rules', name: 'Rule-based analysis (local)', purpose: 'Lead scoring and outreach drafts', cost: 'Free', key: 'None', limits: 'Deterministic rules. No external AI calls.', core: true }
];

const KEY = 'discovery_providers';
const CONFIG_KEY = 'discovery_config';

export const DEFAULT_CONFIG = {
  enabled: false,
  dailyTarget: 30,
  cities: ['Pune'],
  categories: ['hospital', 'clinic', 'doctor', 'diagnostic_lab', 'education', 'coaching', 'hotel', 'restaurant', 'real_estate', 'professional', 'manufacturer', 'retail'],
  minScore: 40,
  maxWebsiteChecksPerRun: 25,
  lastPlanIndex: 0,
  lastRunAt: null
};

async function readData(key) {
  const row = await Settings.findOne({ key }).lean();
  return row?.data || {};
}

async function writeData(key, data, adminId = null) {
  await Settings.findOneAndUpdate({ key }, { $set: { data, ...(adminId ? { updatedBy: adminId } : {}) } }, { upsert: true, new: true });
}

export async function getProviderStates() {
  const saved = await readData(KEY);
  return PROVIDERS.map((p) => {
    const s = saved[p.id] || {};
    const keyPresent = p.id === 'google_places' ? Boolean(process.env.GOOGLE_PLACES_API_KEY) : null;
    const defaultEnabled = !p.optional && !p.evaluated;
    return {
      ...p,
      enabled: p.evaluated ? false : (s.enabled ?? defaultEnabled),
      keyConfigured: keyPresent,
      connection: s.lastSuccessAt && (!s.lastErrorAt || new Date(s.lastSuccessAt) >= new Date(s.lastErrorAt)) ? 'connected' : s.lastErrorAt ? 'error' : 'not_tested',
      lastSuccessAt: s.lastSuccessAt || null,
      lastErrorAt: s.lastErrorAt || null,
      lastError: s.lastError || '',
      lastTestAt: s.lastTestAt || null
    };
  });
}

export async function updateProviderState(id, patch) {
  const saved = await readData(KEY);
  saved[id] = { ...(saved[id] || {}), ...patch };
  await writeData(KEY, saved);
}

export async function recordProviderResult(id, ok, message = '') {
  const now = new Date();
  if (ok) await updateProviderState(id, { lastSuccessAt: now, lastError: '', lastErrorAt: null });
  else await updateProviderState(id, { lastErrorAt: now, lastError: String(message).slice(0, 300) });
}

export async function getConfig() {
  const saved = await readData(CONFIG_KEY);
  return { ...DEFAULT_CONFIG, ...saved };
}

export async function saveConfig(patch, adminId = null) {
  const current = await readData(CONFIG_KEY);
  await writeData(CONFIG_KEY, { ...DEFAULT_CONFIG, ...current, ...patch }, adminId);
  return getConfig();
}
