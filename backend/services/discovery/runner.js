// Runs one discovery search end to end: fetch, dedupe, website check, score, save, log.
import { DiscoveredBusiness } from '../../models/discovered-business.js';
import { DiscoveryRun } from '../../models/discovery-run.js';
import { buildOverpassQuery, fetchOverpass, parseOverpass } from './osm.js';
import { checkWebsite } from './website-check.js';
import { scoreLead } from './scoring.js';
import { fetchGooglePlaces } from './google.js';
import { categoryFor, fingerprintOf, isValidEmail } from './util.js';
import { recordProviderResult, getProviderStates, getConfig } from './store.js';

const WEBSITE_BUDGET_MS = 150000;

// Checks websites with a small concurrency limit and a total time budget. Anything not
// checked stays "unchecked" rather than being guessed.
async function checkWebsites(records, { max, concurrency = 4, fetchImpl, guard }) {
  const started = Date.now();
  const results = new Map();
  const targets = records.filter((r) => r.website).slice(0, max);
  let cursor = 0;
  let budgetHit = false;
  async function worker() {
    while (cursor < targets.length) {
      if (Date.now() - started > WEBSITE_BUDGET_MS) { budgetHit = true; return; }
      const rec = targets[cursor++];
      results.set(rec.sourceId, await checkWebsite(rec.website, { fetchImpl, guard }));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, worker));
  return { results, budgetHit };
}

export async function runSearch({ city, category, trigger = 'manual', triggeredBy = null, provider = 'osm', fetchImpl, guard, overpassOptions = {} }) {
  const run = await DiscoveryRun.create({ trigger, provider, category, city, status: 'running', triggeredBy });
  const cfg = await getConfig();
  const finish = async (patch) => {
    await DiscoveryRun.updateOne({ _id: run._id }, { ...patch, finishedAt: new Date() });
    return { runId: String(run._id), ...patch };
  };
  try {
    const cat = categoryFor(category);
    if (!cat) throw new Error(`Unknown category: ${category}`);
    let records;
    if (provider === 'google_places') {
      const states = await getProviderStates();
      if (!states.find((s) => s.id === 'google_places').enabled) throw new Error('Google Places is disabled. Enable it in API manager first.');
      records = await fetchGooglePlaces({ city, category, categoryLabel: cat.label });
    } else {
      const json = await fetchOverpass(buildOverpassQuery(city, category), overpassOptions);
      records = parseOverpass(json, category, city);
    }
    await recordProviderResult(provider === 'google_places' ? 'google_places' : 'osm', true);

    // Duplicates: same source record, or same name in the same city, are skipped.
    const fresh = [];
    let duplicates = 0;
    const seen = new Set();
    for (const rec of records) {
      const fp = fingerprintOf(rec.name, rec.city);
      if (seen.has(fp) || seen.has(rec.sourceId)) { duplicates++; continue; }
      seen.add(fp); seen.add(rec.sourceId);
      const exists = await DiscoveredBusiness.exists({ $or: [{ sourceId: rec.sourceId }, { fingerprint: fp }, ...(rec.placeId ? [{ placeId: rec.placeId }] : [])] });
      if (exists) { duplicates++; continue; }
      fresh.push({ ...rec, fingerprint: fp });
    }

    const { results, budgetHit } = await checkWebsites(fresh, { max: cfg.maxWebsiteChecksPerRun, fetchImpl, guard });

    let added = 0;
    for (const rec of fresh) {
      const site = results.get(rec.sourceId) || null;
      const scored = scoreLead(rec, site);
      const websiteStatus = site ? site.status : (rec.website ? 'unchecked' : 'missing');
      const verificationStatus = rec.sourceType === 'osm' ? 'source_listed' : 'api_verified';
      await DiscoveredBusiness.create({
        sourceId: rec.sourceId, sourceType: rec.sourceType, fingerprint: rec.fingerprint,
        businessName: rec.name, leadType: scored.leadType, industry: category, city: rec.city, state: rec.state,
        address: rec.address, website: rec.website, phone: rec.phone, email: rec.email, emailValid: isValidEmail(rec.email),
        whatsapp: rec.whatsapp, linkedin: rec.linkedin, instagram: rec.instagram, lat: rec.lat, lon: rec.lon,
        sourceUrl: rec.sourceUrl, source: rec.source || 'OpenStreetMap (Overpass API)',
        websiteAvailability: rec.website ? (site?.status === 'ok' ? 'found' : site ? 'not_found' : 'unknown') : 'not_found',
        websiteStatus, siteCheck: site, opportunity: scored.opportunity, recommendedService: scored.recommendedService,
        opportunityType: scored.opportunityType, approach: scored.approach, aiPotential: scored.aiPotential,
        reasons: scored.reasons, evidence: scored.evidence, score: scored.score, verificationStatus,
        leadStatus: scored.score >= cfg.minScore && scored.evidence.length ? 'qualified' : 'new',
        rawTypes: rec.rawTypes || [], researchedAt: new Date()
      });
      added++;
    }

    const status = budgetHit ? 'partial' : 'success';
    return finish({ status, found: records.length, added, duplicates, websitesChecked: results.size, error: budgetHit ? 'Website checks stopped at the time limit; remaining sites are marked unchecked.' : '' }).then((r) => ({ ...r, ok: true }));
  } catch (err) {
    const message = err.message || 'Discovery failed';
    if (provider !== 'google_places') await recordProviderResult('osm', false, message);
    return finish({ status: 'failed', error: message.slice(0, 300) }).then((r) => ({ ...r, ok: false }));
  }
}

