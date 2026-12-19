import test from 'node:test';
import assert from 'node:assert/strict';

const { buildOverpassQuery, parseOverpass, safeCityName, fetchOverpass } = await import('../services/discovery/osm.js');
const { isPrivateAddress, assertPublicHttpUrl } = await import('../services/discovery/safe-fetch.js');
const { analyzeHtml, checkWebsite } = await import('../services/discovery/website-check.js');
const { scoreLead, leadTypeFor } = await import('../services/discovery/scoring.js');
const { buildOutreach } = await import('../services/discovery/outreach.js');
const { toCsv, csvCell, fingerprintOf, cleanEmail, cleanPhone, httpUrl } = await import('../services/discovery/util.js');

test('city names are stripped of anything that could alter the Overpass query', () => {
  assert.equal(safeCityName('Pune'), 'Pune');
  assert.equal(safeCityName('Navi "Mumbai"; out; ] ['), 'Navi Mumbai out');
  const q = buildOverpassQuery('Pune', 'hospital');
  assert.match(q, /area\["name"="Pune"\]/);
  assert.match(q, /\["amenity"="hospital"\]/);
  assert.throws(() => buildOverpassQuery('Pune', 'nonsense'), /Unknown category/);
  assert.throws(() => buildOverpassQuery('!!!', 'hospital'), /City name is required/);
});

test('parser keeps only publicly tagged contact details and skips unnamed elements', () => {
  const json = { elements: [
    { type: 'node', id: 1, lat: 18.5, lon: 73.8, tags: { name: 'City Care Hospital', phone: '+91 20 1234 5678', email: 'INFO@citycare.in', website: 'citycare.in', 'addr:street': 'MG Road', 'addr:city': 'Pune', 'contact:instagram': '@citycare' } },
    { type: 'way', id: 2, center: { lat: 18.6, lon: 73.9 }, tags: { name: 'Shop', website: 'javascript:alert(1)', email: 'not-an-email' } },
    { type: 'node', id: 3, tags: { amenity: 'clinic' } }
  ] };
  const rows = parseOverpass(json, 'hospital', 'Pune');
  assert.equal(rows.length, 2, 'unnamed element must be skipped');
  const [hospital, shop] = rows;
  assert.equal(hospital.sourceId, 'osm:node:1');
  assert.equal(hospital.email, 'info@citycare.in');
  assert.equal(hospital.website, 'https://citycare.in/');
  assert.equal(hospital.instagram, 'https://instagram.com/citycare');
  assert.equal(hospital.address, 'MG Road');
  assert.equal(hospital.sourceUrl, 'https://www.openstreetmap.org/node/1');
  assert.equal(shop.website, '', 'javascript: URLs must be rejected');
  assert.equal(shop.email, '', 'invalid email must be rejected');
  assert.equal(shop.lat, 18.6, 'centre coordinates used for ways');
  assert.equal(shop.city, 'Pune', 'falls back to searched city, labelled as such in UI');
});

test('contact helpers reject malformed values', () => {
  assert.equal(cleanEmail('  Foo@Bar.COM '), 'foo@bar.com');
  assert.equal(cleanEmail('a@b'), '');
  assert.equal(cleanPhone('12-34'), '');
  assert.equal(cleanPhone('+91 98765 43210'), '+91 98765 43210');
  assert.equal(httpUrl('https://user:pass@example.com'), '');
  assert.equal(httpUrl('ftp://example.com'), '');
  assert.equal(httpUrl('example.com'), 'https://example.com/');
});

test('private and loopback addresses are classified as non-public', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.5', '192.168.1.9', '169.254.169.254', '0.0.0.0', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) assert.equal(isPrivateAddress(ip), false, ip);
});

test('URL guard blocks local targets before any request is made', async () => {
  await assert.rejects(assertPublicHttpUrl('http://127.0.0.1:5000/admin'), /non-public address/);
  await assert.rejects(assertPublicHttpUrl('http://169.254.169.254/latest/meta-data'), /non-public address/);
  await assert.rejects(assertPublicHttpUrl('http://localhost/'), /local host/);
  await assert.rejects(assertPublicHttpUrl('file:///etc/passwd'), /unsupported protocol/);
  await assert.rejects(assertPublicHttpUrl('https://user:pw@example.com/'), /credentials/);
});

test('HTML analysis extracts viewport, copyright year, enquiry form and title', () => {
  const now = new Date('2026-12-19');
  const old = analyzeHtml('<html><head><title> Sharma   Clinic </title></head><body><p>© 2019 Sharma</p></body></html>', { httpStatus: 200, finalUrl: 'https://x.in/', now });
  assert.equal(old.title, 'Sharma Clinic');
  assert.equal(old.copyrightYear, 2019);
  assert.equal(old.outdated, true);
  assert.equal(old.mobileReady, 'no');
  assert.equal(old.hasEnquiryForm, false);
  const modern = analyzeHtml('<meta name="viewport" content="width=device-width"><p>&copy; 2026</p><form></form>', { httpStatus: 200, finalUrl: 'https://y.in/', now });
  assert.equal(modern.outdated, false);
  assert.equal(modern.mobileReady, 'yes');
  assert.equal(modern.hasEnquiryForm, true);
});

test('website check reports broken, unreachable and blocked sites honestly', async () => {
  const guard = async (u) => new URL(u);
  const broken = await checkWebsite('https://example-broken.test/', { guard, fetchImpl: async () => ({ status: 404, headers: new Headers() }) });
  assert.equal(broken.status, 'broken');
  assert.equal(broken.httpStatus, 404);
  const down = await checkWebsite('https://example-down.test/', { guard, fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  assert.equal(down.status, 'unreachable');
  const timedOut = await checkWebsite('https://example-slow.test/', { guard, timeoutMs: 20, fetchImpl: (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' })))) });
  assert.equal(timedOut.status, 'unreachable');
  assert.equal(timedOut.error, 'timed out');
  const local = await checkWebsite('http://127.0.0.1/', { fetchImpl: async () => { throw new Error('should not be called'); } });
  assert.equal(local.status, 'blocked');
  assert.equal(await checkWebsite('', {}).then((r) => r.status), 'missing');
});

test('redirects are followed manually and re-validated (redirect to internal host is blocked)', async () => {
  const calls = [];
  // Only the first hop is mocked as public; the redirect target must go through the real guard.
  const guard = (u) => (new URL(u).hostname.endsWith('.test') ? new URL(u) : assertPublicHttpUrl(u));
  const result = await checkWebsite('https://redirect-me.test/', { guard, fetchImpl: async (url) => {
    calls.push(url);
    return { status: 302, headers: new Headers({ location: 'http://192.168.0.1/admin' }) };
  } });
  assert.equal(result.status, 'blocked');
  assert.deepEqual(calls, ['https://redirect-me.test/']);
});

test('scoring: missing website yields evidence-backed reasons and a potential-language approach', () => {
  const lead = { name: 'City Care Hospital', category: 'hospital', city: 'Pune', phone: '+91 20 1234 5678', email: 'info@citycare.in' };
  const s = scoreLead(lead, null);
  assert.equal(s.websiteStatus, 'missing');
  assert.ok(s.recommendedService.startsWith('Website Development'));
  assert.ok(s.score >= 50 && s.score <= 100, `score ${s.score}`);
  assert.ok(s.evidence.some((e) => /no website tag/i.test(e)));
  assert.ok(s.reasons.some((r) => /not proof/i.test(r) || /No website/i.test(r)));
  assert.ok(!/\b(will|definitely|guarantee)\b/i.test(s.reasons.join(' ')), 'no overconfident claims');
});

test('scoring: an unchecked website is never treated as broken or outdated', () => {
  const lead = { name: 'Coaching One', category: 'coaching', city: 'Pune', website: 'https://coaching.example/' };
  const s = scoreLead(lead, null);
  assert.equal(s.websiteStatus, 'unchecked');
  assert.notEqual(s.recommendedService, 'Website Redevelopment');
  assert.equal(s.aiPotential, false, 'AI suggestion requires a known site state');
});

test('scoring: healthy site with form and mobile support scores low', () => {
  const lead = { name: 'Good Co', category: 'retail', city: 'Pune', website: 'https://good.example/' };
  const site = { status: 'ok', mobileReady: 'yes', outdated: false, hasEnquiryForm: true, copyrightYear: 2026 };
  const s = scoreLead(lead, site);
  assert.ok(s.score < 40, `score ${s.score}`);
});

test('college and agency leads are classified and get their own service suggestions', () => {
  assert.equal(leadTypeFor({ category: 'education', name: 'ABC College' }), 'college');
  assert.equal(leadTypeFor({ category: 'professional', name: 'Zeta Digital Solutions' }), 'agency_partner');
  assert.equal(leadTypeFor({ category: 'professional', name: 'Law Office' }), 'business');
  assert.equal(scoreLead({ name: 'ABC College', category: 'education', city: 'Pune' }, null).recommendedService, 'Final-year project development support');
});

test('outreach uses only found data and never claims past work', () => {
  const lead = { businessName: 'City Care Hospital', city: 'Pune', recommendedService: 'Website Development', reasons: ['No website is listed for this business in public directory data.'], email: 'info@citycare.in', whatsapp: '' };
  const o = buildOutreach(lead);
  assert.match(o.email.subject, /City Care Hospital/);
  assert.match(o.email.body, /Akash NextGen IT/);
  assert.equal(o.whatsapp.link, '', 'no WhatsApp link without a published WhatsApp number');
  assert.doesNotMatch(o.email.body + o.whatsapp.text + o.linkedin.connectionNote, /(we have worked|our clients|trusted by|we delivered|award|guarantee)/i);
  const withWa = buildOutreach({ ...lead, whatsapp: '+91 98765 43210' });
  assert.match(withWa.whatsapp.link, /^https:\/\/wa\.me\/919876543210\?text=/);
});

test('CSV escapes quotes and neutralises spreadsheet formulas', () => {
  assert.equal(csvCell('He said "hi"'), '"He said ""hi"""');
  assert.equal(csvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
  const csv = toCsv([{ a: '+1 x', b: 'ok' }], [{ label: 'A', value: (r) => r.a }, { label: 'B', value: (r) => r.b }]);
  assert.ok(csv.startsWith('\uFEFF"A","B"'), 'UTF-8 BOM and header');
  assert.match(csv, /"'\+1 x","ok"/);
});

test('fingerprint is stable across case, punctuation and spacing', () => {
  assert.equal(fingerprintOf('City-Care  Hospital!', 'PUNE'), fingerprintOf('city care hospital', 'Pune'));
  assert.notEqual(fingerprintOf('City Care', 'Pune'), fingerprintOf('City Care', 'Mumbai'));
});

test('Overpass fetch retries transient errors and reports timeouts clearly', async () => {
  let n = 0;
  const ok = await fetchOverpass('q', { backoffMs: 1, retries: 2, fetchImpl: async () => { n++; if (n < 2) return { status: 503, ok: false }; return { status: 200, ok: true, json: async () => ({ elements: [] }) }; } });
  assert.deepEqual(ok, { elements: [] });
  assert.equal(n, 2);
  await assert.rejects(fetchOverpass('q', { retries: 0, fetchImpl: async () => ({ status: 400, ok: false }) }), /rejected the request \(HTTP 400\)/);
  await assert.rejects(fetchOverpass('q', { retries: 0, timeoutMs: 10, fetchImpl: (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' })))) }), /timed out/);
});
