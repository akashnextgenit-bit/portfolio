// End-to-end test of the Client Finder against a real server, a real MongoDB and a local
// mock of OpenStreetMap plus business websites. Checks run at the moment of each action,
// so later steps cannot change what an earlier check compares against.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { startMock } from './discovery-e2e-mock.mjs';

const MONGO = process.env.E2E_MONGODB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(MONGO)) {
  console.error('Refusing to run: set E2E_MONGODB_URI to a LOCAL test database (mongodb://127.0.0.1:...). Remote databases are never used by this test.');
  process.exit(2);
}

const PORT = 5071;
const API = `http://127.0.0.1:${PORT}/api/v1`;
const root = new URL('..', import.meta.url).pathname;
const ADMIN = { email: 'test.admin@gmail.com', password: 'TestPassword123!' };
const env = {
  ...process.env, MONGODB_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development',
  JWT_ACCESS_SECRET: 'e2e_access_secret_0123456789abcdef0123', JWT_REFRESH_SECRET: 'e2e_refresh_secret_fedcba9876543210fe',
  ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password
};

const passed = [];
const failed = [];
async function check(name, fn) {
  try { await fn(); passed.push(name); console.log('PASS', name); }
  catch (err) { failed.push(name); console.log('FAIL', name, '\n     ', String(err.message).split('\n').slice(0, 4).join('\n      ')); }
}

// Start from an empty throwaway database so earlier runs cannot affect counts.
{
  const { default: mongoose } = await import(new URL('../node_modules/mongoose/index.js', import.meta.url).href);
  await mongoose.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
}
const mock = await startMock(0);
env.OVERPASS_URL = `${mock.base}/api/interpreter`;
env.DISCOVERY_ALLOW_PRIVATE_HOSTS = 'true'; // local mock websites only; never set in production

await new Promise((resolve, reject) => {
  const p = spawn('node', ['scripts/create-admin.js'], { env, cwd: root, stdio: 'ignore' });
  p.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('create-admin failed'))));
});
let serverLog = '';
const server = spawn('node', ['server.js'], { env, cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });

let cookie = '';
async function call(method, path, body) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const set = res.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text, headers: res.headers };
}
const stats = async () => (await call('GET', '/admin/discovery/stats')).json;

let failure = null;
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); if (i === 59) throw new Error('server did not start:\n' + serverLog); }
  await call('POST', '/auth/login', ADMIN);

  // ---- providers
  const prov0 = (await call('GET', '/admin/discovery/providers')).json.items;
  const p = Object.fromEntries(prov0.map((x) => [x.id, x]));
  await check('OSM is on by default and needs no key', () => { assert.equal(p.osm.enabled, true); assert.equal(p.osm.key, 'None required'); });
  await check('Google Places is off by default (optional, billed)', () => assert.equal(p.google_places.enabled, false));
  await check('Wikidata is listed as evaluated and cannot be enabled', async () => {
    assert.equal(p.wikidata.evaluated, true);
    assert.equal((await call('PATCH', '/admin/discovery/providers/wikidata', { enabled: true })).status, 400);
  });

  // ---- discovery across categories (mock answers per query, like the real API)
  const searches = [['clinic', { found: 2, duplicates: 1, added: 1, websitesChecked: 1 }], ['hospital', { found: 1, duplicates: 0, added: 1, websitesChecked: 1 }],
    ['doctor', { found: 1, duplicates: 0, added: 1, websitesChecked: 0 }], ['diagnostic_lab', { found: 1, duplicates: 0, added: 1, websitesChecked: 1 }], ['professional', { found: 1, duplicates: 0, added: 1, websitesChecked: 0 }]];
  for (const [category, expect] of searches) {
    const r = await call('POST', '/admin/discovery/search', { city: 'Pune', category });
    await check(`search ${category}: found ${expect.found}, saved ${expect.added}, duplicates ${expect.duplicates}`, () => {
      assert.equal(r.status, 200, r.text);
      assert.equal(r.json.status, 'success');
      assert.equal(r.json.found, expect.found); assert.equal(r.json.added, expect.added); assert.equal(r.json.duplicates, expect.duplicates); assert.equal(r.json.websitesChecked, expect.websitesChecked);
    });
  }
  const repeat = await call('POST', '/admin/discovery/search', { city: 'Pune', category: 'clinic' });
  await check('repeat clinic search adds nothing (no duplicate businesses)', () => { assert.equal(repeat.json.added, 0); assert.equal(repeat.json.duplicates, 2); });

  const s1 = await stats();
  await check('stats: 5 businesses discovered in total', () => assert.equal(s1.total, 5));
  await check('stats: 2 with no website listed (dentist, agency)', () => assert.equal(s1.noWebsite, 2));
  await check('stats: 2 with broken or outdated websites', () => assert.equal(s1.outdated, 2));
  await check('stats: 1 email with valid format (agency email was invalid)', () => assert.equal(s1.validEmail, 1));
  await check('stats: agency partner prospect counted', () => assert.equal(s1.agencyPartners, 1));

  // ---- listing, filters, sort
  const byScore = (await call('GET', '/admin/discovery?sort=score')).json.items;
  const ids = Object.fromEntries(byScore.map((i) => [i.businessName, i._id]));
  await check('list sorted by score descending', () => { const s = byScore.map((i) => i.score); assert.deepEqual(s, [...s].sort((a, b) => b - a)); });
  await check('filter websiteStatus=missing returns the two no-site businesses', async () => assert.equal((await call('GET', '/admin/discovery?websiteStatus=missing')).json.total, 2));
  await check('search by name finds the dentist', async () => assert.equal((await call('GET', '/admin/discovery?q=dentist')).json.total, 1));
  await check('agency partner filter returns Zeta Digital Solutions', async () => {
    const r = await call('GET', '/admin/discovery?leadType=agency_partner');
    assert.equal(r.json.total, 1); assert.equal(r.json.items[0].businessName, 'Zeta Digital Solutions');
  });
  await check('invalid sort/filter input does not crash the list', async () => assert.equal((await call('GET', '/admin/discovery?leadType=x&websiteStatus=y&minScore=abc')).status, 200));

  // ---- scoring grounded in evidence
  const dentist = byScore.find((i) => i.businessName === 'No Site Dentist');
  await check('dentist score is evidence-based and uses no overconfident wording', () => {
    assert.ok(dentist.score >= 60, `score ${dentist.score}`);
    assert.ok(dentist.reasons.some((r) => /No website is listed/.test(r)));
    assert.ok(dentist.evidence.some((e) => /no website tag/i.test(e)));
    assert.equal(dentist.aiPotential, true);
    assert.ok(dentist.reasons.every((r) => !/\b(will|definitely|guarantee)\b/i.test(r)));
  });
  await check('old site detected as outdated with footer-year evidence', async () => {
    const old = (await call('GET', '/admin/discovery?websiteStatus=ok')).json.items.find((i) => i.businessName === 'Old Town Hospital');
    assert.equal(old.siteCheck.outdated, true); assert.equal(old.siteCheck.copyrightYear, 2019);
    assert.ok(old.evidence.some((e) => /2019/.test(e)));
  });
  await check('broken website recorded with HTTP status', async () => {
    const r = await call('GET', '/admin/discovery?websiteStatus=broken');
    assert.equal(r.json.total, 1); assert.equal(r.json.items[0].siteCheck.httpStatus, 500);
  });

  // ---- lead status tracking
  await check('status update to contacted sets lastContactedAt; invalid status rejected', async () => {
    const ok = await call('PATCH', `/admin/discovery/${ids['No Site Dentist']}/status`, { leadStatus: 'contacted', notes: 'Called front desk' });
    assert.equal(ok.json.item.leadStatus, 'contacted'); assert.ok(ok.json.item.lastContactedAt);
    assert.equal((await call('PATCH', `/admin/discovery/${ids['No Site Dentist']}/status`, { leadStatus: 'paid_in_full' })).status, 400);
  });

  // ---- outreach drafts
  await check('outreach is personalised and contains no false claims', async () => {
    const o = (await call('GET', `/admin/discovery/${ids['No Site Dentist']}/outreach`)).json.outreach;
    assert.match(o.email.subject, /No Site Dentist/); assert.match(o.email.body, /Akash NextGen IT/);
    assert.equal(o.email.to, 'hello@nosite.example');
    assert.doesNotMatch(o.email.body + o.whatsapp.text + o.linkedin.connectionNote, /(our clients|we have worked|trusted by|guarantee|award)/i);
  });
  await check('WhatsApp link only when a WhatsApp number was published', async () => {
    const withWa = (await call('GET', `/admin/discovery/${ids['No Site Dentist']}/outreach`)).json.outreach;
    assert.match(withWa.whatsapp.link, /^https:\/\/wa\.me\/919876543210\?text=/);
    const noWa = (await call('GET', `/admin/discovery/${ids['Sunrise Clinic']}/outreach`)).json.outreach;
    assert.equal(noWa.whatsapp.link, '');
  });

  // ---- website re-check
  await check('re-checking a website stores a fresh result and time', async () => {
    const r = await call('POST', `/admin/discovery/${ids['Broken Link Diagnostics']}/check-website`);
    assert.equal(r.status, 200); assert.equal(r.json.item.websiteStatus, 'broken'); assert.ok(r.json.item.siteCheck.checkedAt);
  });

  // ---- CSV export (raw bytes, so the BOM is checked exactly)
  const csvRes = await fetch(`${API}/admin/discovery/export.csv`, { headers: { Cookie: cookie } });
  const csvBytes = Buffer.from(await csvRes.arrayBuffer());
  const csvText = csvBytes.toString('utf8');
  await check('CSV export: UTF-8 BOM, attachment filename, one row per lead, licence attribution', () => {
    assert.equal(csvRes.status, 200);
    assert.deepEqual([...csvBytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.match(csvRes.headers.get('content-type'), /text\/csv/);
    assert.match(csvRes.headers.get('content-disposition'), /attachment; filename="client-finder-\d{4}-\d{2}-\d{2}\.csv"/);
    const lines = csvText.replace(/^\uFEFF/, '').trim().split('\r\n');
    assert.equal(lines.length, 1 + 5);
    assert.ok(csvText.includes('ODbL, © OpenStreetMap contributors'));
  });
  await check('CSV export respects filters', async () => {
    const r = await call('GET', '/admin/discovery/export.csv?websiteStatus=missing');
    assert.equal(r.text.replace(/^\uFEFF/, '').trim().split('\r\n').length, 1 + 2);
  });

  // ---- configuration
  await check('config rejects a daily target of 0 and unknown categories', async () => {
    assert.equal((await call('PUT', '/admin/discovery/config', { dailyTarget: 0 })).status, 400);
    assert.equal((await call('PUT', '/admin/discovery/config', { categories: ['spaceships'] })).status, 400);
  });
  await check('config saves target, cities and minimum score', async () => {
    const r = await call('PUT', '/admin/discovery/config', { dailyTarget: 30, cities: ['Pune', 'Nagpur'], minScore: 40 });
    assert.equal(r.json.config.dailyTarget, 30); assert.deepEqual(r.json.config.cities, ['Pune', 'Nagpur']);
  });
  await call('PUT', '/admin/discovery/config', { cities: ['Pune'] });

  // ---- daily run: shortfall is reported, the stored count is exactly what was reported
  const daily = await call('POST', '/admin/discovery/run-daily', {});
  const afterDaily = await stats();
  await check('daily run reports a shortfall instead of inventing leads', () => {
    assert.equal(daily.status, 200); assert.equal(daily.json.skipped, false); assert.equal(daily.json.target, 30);
    assert.ok(daily.json.todayNew < 30, `todayNew ${daily.json.todayNew}`);
    assert.match(daily.json.note, /Target not reached/);
  });
  await check('stored discovered count matches what the daily run reported', () => assert.equal(afterDaily.total, daily.json.todayNew));

  // ---- provider outage
  await fetch(`${mock.base}/__mode/fail`);
  const failed1 = await call('POST', '/admin/discovery/search', { city: 'Mumbai', category: 'clinic' });
  await check('provider outage returns a clear 502 error, not a crash', () => { assert.equal(failed1.status, 502); assert.match(failed1.json.error, /Overpass returned HTTP 500/); });
  const during = (await call('GET', '/admin/discovery/providers')).json.items.find((i) => i.id === 'osm');
  await check('outage is shown in API manager as an error', () => { assert.equal(during.connection, 'error'); assert.match(during.lastError, /HTTP 500/); });
  const runsDuring = (await call('GET', '/admin/discovery/runs')).json.items;
  await check('outage is recorded in discovery history as failed', () => assert.equal(runsDuring[0].status, 'failed'));
  await fetch(`${mock.base}/__mode/ok`);
  const recovered = await call('POST', '/admin/discovery/search', { city: 'Mumbai', category: 'clinic' });
  await check('provider recovers and status returns to connected', async () => {
    assert.equal(recovered.status, 200);
    assert.equal((await call('GET', '/admin/discovery/providers')).json.items.find((i) => i.id === 'osm').connection, 'connected');
  });

  // ---- connection tests and key handling
  await check('OSM connection test succeeds against the mock', async () => {
    const r = await call('POST', '/admin/discovery/providers/osm/test');
    assert.equal(r.status, 200); assert.equal(r.json.ok, true);
  });
  await check('Google Places cannot be enabled without a key in the environment', async () => {
    const r = await call('PATCH', '/admin/discovery/providers/google_places', { enabled: true });
    assert.equal(r.status, 400); assert.match(r.json.error.message, /GOOGLE_PLACES_API_KEY/);
  });
  await check('no API key value appears in any provider response', async () => {
    const text = (await call('GET', '/admin/discovery/providers')).text;
    assert.doesNotMatch(text, /AIza|e2e_access_secret|e2e_refresh_secret/);
  });

  // ---- access control
  await check('discovery endpoints reject unauthenticated access', async () => {
    const saved = cookie; cookie = '';
    const r = await call('GET', '/admin/discovery/stats');
    cookie = saved;
    assert.equal(r.status, 401);
  });
} catch (err) {
  failure = err;
  console.error('SETUP FAILURE:', err.message);
}

server.kill('SIGTERM');
mock.server.close();
console.log(`\n${passed.length}/${passed.length + failed.length} checks passed`);
if (failure || failed.length) process.exit(1);
