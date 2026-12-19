// OpenStreetMap Overpass API: free, no key. Usage policy asks for one request at a
// time, a descriptive User-Agent and no hammering, so retries back off and the
// runner processes one area and category per request.
import { CATEGORIES, cleanEmail, cleanPhone, httpUrl, sleep } from './util.js';

export const OVERPASS_DEFAULT = 'https://overpass-api.de/api/interpreter';

export function userAgent() {
  const contact = process.env.DISCOVERY_CONTACT_EMAIL || 'akashnextgenit@gmail.com';
  return `AkashNextGenIT-ClientFinder/1.0 (https://akashnextgenit.vercel.app/; ${contact})`;
}

const clause = (f) => (f.re ? `["${f.k}"~"${f.re}"]` : f.v ? `["${f.k}"="${f.v}"]` : `["${f.k}"]`);

// City names are restricted to letters, spaces and hyphens so nothing can be injected into the query.
export const safeCityName = (city) => String(city || '').replace(/[^\p{L}\s.-]/gu, '').trim().slice(0, 60);

export function buildOverpassQuery(city, categoryKey) {
  const cat = CATEGORIES[categoryKey];
  const name = safeCityName(city);
  if (!cat) throw new Error(`Unknown category: ${categoryKey}`);
  if (!name) throw new Error('City name is required.');
  const lines = cat.filters.map((f) => `  nwr(area.a)["name"]${clause(f)};`).join('\n');
  return `[out:json][timeout:25];\narea["name"="${name}"]["boundary"="administrative"]["admin_level"~"^(6|7|8)$"]->.a;\n(\n${lines}\n);\nout center tags 300;`;
}

const pick = (tags, keys) => {
  for (const key of keys) if (tags[key] && String(tags[key]).trim()) return String(tags[key]).trim();
  return '';
};

const socialUrl = (value, host) => {
  const v = String(value || '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return httpUrl(v);
  const handle = v.replace(/^@/, '').replace(/\/+$/, '');
  return /^[A-Za-z0-9._]{1,60}$/.test(handle) ? `https://${host}/${handle}` : '';
};

// Turns Overpass elements into normalised records. Only tags the business itself
// published are used: nothing is inferred or guessed.
export function parseOverpass(json, categoryKey, searchedCity) {
  const records = [];
  for (const el of json?.elements || []) {
    const tags = el.tags || {};
    const name = String(tags.name || '').trim();
    if (!name || !el.type || el.id === undefined) continue;
    const lat = el.lat ?? el.center?.lat ?? null;
    const lon = el.lon ?? el.center?.lon ?? null;
    records.push({
      sourceId: `osm:${el.type}:${el.id}`,
      sourceType: 'osm',
      name: name.slice(0, 180),
      category: categoryKey,
      city: String(tags['addr:city'] || searchedCity || '').slice(0, 100),
      state: String(tags['addr:state'] || '').slice(0, 100),
      address: [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'] || tags['addr:neighbourhood']]
        .filter(Boolean).join(', ').slice(0, 300),
      phone: cleanPhone(pick(tags, ['contact:phone', 'phone'])),
      email: cleanEmail(pick(tags, ['contact:email', 'email'])),
      website: httpUrl(pick(tags, ['contact:website', 'website', 'url'])),
      whatsapp: cleanPhone(pick(tags, ['contact:whatsapp'])),
      instagram: socialUrl(pick(tags, ['contact:instagram', 'instagram']), 'instagram.com'),
      linkedin: httpUrl(pick(tags, ['contact:linkedin'])),
      lat, lon,
      sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`
    });
  }
  return records;
}

// POST to Overpass with a timeout and retries. 429 and 5xx are retried with backoff;
// other 4xx errors fail immediately because retrying cannot fix them.
export async function fetchOverpass(query, { endpoint = process.env.OVERPASS_URL || OVERPASS_DEFAULT, timeoutMs = 30000, retries = 2, fetchImpl = fetch, backoffMs = 3000 } = {}) {
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'User-Agent': userAgent(), 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: 'data=' + encodeURIComponent(query),
        signal: controller.signal
      });
      if (res.status === 429 || res.status >= 500) throw new Error(`Overpass returned HTTP ${res.status}`);
      if (!res.ok) { const err = new Error(`Overpass rejected the request (HTTP ${res.status})`); err.fatal = true; throw err; }
      return await res.json();
    } catch (err) {
      lastError = err.name === 'AbortError' ? new Error('Overpass request timed out') : err;
      if (err.fatal) break;
      if (attempt < retries) await sleep(backoffMs * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(lastError?.message || 'Overpass request failed');
}
