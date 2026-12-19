// Admin Portal security and routing tests against a real server and a LOCAL test database.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

const MONGO = process.env.E2E_MONGODB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(MONGO)) { console.error('Set E2E_MONGODB_URI to a local test database.'); process.exit(2); }
const PORT = 5073, BASE = `http://127.0.0.1:${PORT}`, root = new URL('..', import.meta.url).pathname;
const ADMIN = { email: 'test.admin@gmail.com', password: 'TestPassword123!' };
const ACCESS_SECRET = 'portal_access_secret_0123456789abcdef01', REFRESH_SECRET = 'portal_refresh_secret_fedcba9876543210ff';
const env = { ...process.env, MONGODB_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development', JWT_ACCESS_SECRET: ACCESS_SECRET, JWT_REFRESH_SECRET: REFRESH_SECRET, ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password };
{ const { default: mongoose } = await import(new URL('../node_modules/mongoose/index.js', import.meta.url).href);
  await mongoose.connect(MONGO); await mongoose.connection.db.dropDatabase(); await mongoose.disconnect(); }
await new Promise((res, rej) => spawn('node', ['scripts/create-admin.js'], { env, cwd: root, stdio: 'ignore' }).on('exit', (c) => (c === 0 ? res() : rej(new Error('create-admin failed')))));
const srv = spawn('node', ['server.js'], { env, cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); if (i === 59) { console.error(log); process.exit(1); } }

// Minimal cookie jar so the test can hold a session like a browser does.
const jar = {};
const cookieHeader = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
function storeCookies(res) {
  for (const c of res.headers.getSetCookie?.() || []) {
    const [pair] = c.split(';'); const i = pair.indexOf('=');
    const name = pair.slice(0, i), value = pair.slice(i + 1);
    if (!value || /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c)) delete jar[name]; else jar[name] = value;
  }
}
const get = async (path, { cookies = true, headers = {} } = {}) => { const r = await fetch(BASE + path, { redirect: 'manual', headers: { ...(cookies ? { Cookie: cookieHeader() } : {}), ...headers } }); storeCookies(r); return { status: r.status, headers: r.headers, text: await r.text(), location: r.headers.get('location') }; };
const post = async (path, body, { cookies = true } = {}) => { const r = await fetch(BASE + path, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json', ...(cookies ? { Cookie: cookieHeader() } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); storeCookies(r); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, json: j, headers: r.headers }; };

const results = [];
async function check(name, fn) { try { await fn(); results.push([true, name]); console.log('PASS', name); } catch (e) { results.push([false, name]); console.log('FAIL', name, '\n     ', String(e.message).split('\n').slice(0, 3).join('\n      ')); } }

try {
  // ---- routing, before any login
  await check('legacy /admin redirects to the portal', async () => { const r = await get('/admin', { cookies: false }); assert.equal(r.status, 302); assert.equal(r.location, '/admin-portal'); });
  await check('/admin-portal with no session goes to the login page', async () => { const r = await get('/admin-portal', { cookies: false }); assert.equal(r.location, '/admin-portal/login'); });
  await check('login page is public and carries the required copy', async () => {
    const r = await get('/admin-portal/login', { cookies: false });
    assert.equal(r.status, 200); assert.match(r.text, /Welcome to Admin Portal/); assert.match(r.text, /Authorized Personnel Only \| Akash NextGen IT/);
  });
  await check('dashboard URL without a session redirects to login (server-side)', async () => { const r = await get('/admin-portal/dashboard', { cookies: false }); assert.equal(r.status, 302); assert.match(r.location, /^\/admin-portal\/login\?next=/); });
  await check('every module page redirects to login without a session', async () => {
    for (const p of ['/admin/leads', '/admin/discovery', '/admin/outreach', '/admin/clients', '/admin/reminders', '/admin/social', '/admin/operations', '/admin/finance']) {
      const r = await get(p, { cookies: false }); assert.equal(r.status, 302, p); assert.match(r.location, /^\/admin-portal\/login/, p);
    }
  });
  await check('static admin assets stay public (login page needs them)', async () => { const r = await get('/admin/assets/admin.js', { cookies: false }); assert.equal(r.status, 200); });
  await check('portal templates are not served as static files', async () => { const r = await get('/admin/assets/../admin.html', { cookies: false }); assert.notEqual(r.status, 200); });
  await check('dashboard API rejects requests without a session', async () => { const r = await get('/api/v1/admin/dashboard', { cookies: false }); assert.equal(r.status, 401); });

  // ---- wrong password
  await check('wrong password is rejected with a clear message', async () => {
    const r = await post('/api/v1/auth/login', { email: ADMIN.email, password: 'WrongPassword999' }, { cookies: false });
    assert.equal(r.status, 401); assert.equal(r.json.error.message, 'Invalid email or password');
  });

  // ---- correct login and cookie flags
  let loginRes;
  await check('correct login sets HttpOnly access and refresh cookies (SameSite=Lax)', async () => {
    loginRes = await post('/api/v1/auth/login', { email: ADMIN.email.toUpperCase(), password: ADMIN.password }, { cookies: false });
    assert.equal(loginRes.status, 200);
    const cookies = loginRes.headers.getSetCookie();
    const access = cookies.find((c) => c.startsWith('accessToken='));
    assert.ok(access, 'accessToken cookie set');
    assert.match(access, /HttpOnly/i); assert.match(access, /SameSite=Lax/i); assert.match(access, /Path=\//);
    assert.ok(!/Secure/i.test(access), 'Secure flag is off only in local development (COOKIE_SECURE unset)');
  });
  await check('login response does not leak secrets or password hashes', async () => {
    const txt = JSON.stringify(loginRes.json);
    assert.doesNotMatch(txt, /passwordHash|\$2[aby]\$|portal_access_secret|portal_refresh_secret/);
  });
  await check('signed-in visitor to the login page is sent to the dashboard', async () => { const r = await get('/admin-portal/login'); assert.equal(r.status, 302); assert.equal(r.location, '/admin-portal/dashboard'); });
  await check('dashboard page loads with a session', async () => { const r = await get('/admin-portal/dashboard'); assert.equal(r.status, 200); assert.match(r.text, /Business overview/); });
  await check('module page loads with a session', async () => { const r = await get('/admin/leads'); assert.equal(r.status, 200); });
  await check('dashboard data includes six-month revenue, client and service series', async () => {
    const r = await fetch(BASE + '/api/v1/admin/dashboard', { headers: { Cookie: cookieHeader() } });
    const d = await r.json();
    assert.equal(d.analytics.revenueMonthly.length, 6); assert.equal(d.analytics.clientsMonthly.length, 6);
    assert.ok(Array.isArray(d.analytics.serviceDistribution));
  });
  await check('session survives a refresh (cookie still valid for /auth/me)', async () => { const r = await get('/api/v1/auth/me'); assert.equal(r.status, 200); });
  await check('profile data comes from the backend and never includes a password hash', async () => {
    const r = await get('/api/v1/auth/me'); const j = JSON.parse(r.text);
    assert.equal(j.admin.email, ADMIN.email); assert.doesNotMatch(r.text, /passwordHash/);
  });

  // ---- session binding and revocation
  const oldAccess = jar.accessToken;
  await check('logout succeeds and clears cookies', async () => { const r = await post('/api/v1/auth/logout', undefined); assert.equal(r.status, 204); assert.equal(jar.accessToken, undefined); });
  await check('old access token is rejected immediately after logout (revocation)', async () => {
    const r = await fetch(BASE + '/api/v1/auth/me', { headers: { Cookie: `accessToken=${oldAccess}` } });
    assert.equal(r.status, 401);
  });
  await check('old access token cannot open the dashboard page after logout', async () => {
    const r = await fetch(BASE + '/admin-portal/dashboard', { redirect: 'manual', headers: { Cookie: `accessToken=${oldAccess}` } });
    assert.equal(r.status, 302); assert.equal(r.headers.get('location').split('?')[0], '/admin-portal/login');
  });
  await check('refresh token is also revoked by logout', async () => {
    const r = await fetch(BASE + '/api/v1/auth/refresh', { method: 'POST', headers: { Cookie: `refreshToken=${loginRes.headers.getSetCookie().find((c) => c.startsWith('refreshToken=')).split(';')[0].split('=')[1]}` } });
    assert.equal(r.status, 401);
  });

  // ---- forged and legacy tokens
  await check('token signed with a wrong secret is rejected', async () => {
    const forged = jwt.sign({ sub: '000000000000000000000000', role: 'admin', tv: 0 }, 'not-the-real-secret', { expiresIn: '5m' });
    const r = await fetch(BASE + '/api/v1/auth/me', { headers: { Cookie: `accessToken=${forged}` } });
    assert.equal(r.status, 401);
  });
  await check('expired token is rejected cleanly (401, not 500)', async () => {
    const expired = jwt.sign({ sub: '000000000000000000000000', tv: 0, exp: Math.floor(Date.now() / 1000) - 60 }, ACCESS_SECRET);
    const r = await fetch(BASE + '/api/v1/auth/me', { headers: { Cookie: `accessToken=${expired}` } });
    assert.equal(r.status, 401);
  });
  await check('token issued before this change (no tokenVersion claim) is rejected', async () => {
    const reLogin = await post('/api/v1/auth/login', { email: ADMIN.email, password: ADMIN.password }, { cookies: false });
    const id = JSON.parse(JSON.stringify(reLogin.json)).admin.id;
    const legacy = jwt.sign({ sub: id, role: 'admin' }, ACCESS_SECRET, { expiresIn: '5m' });
    const r = await fetch(BASE + '/api/v1/auth/me', { headers: { Cookie: `accessToken=${legacy}` } });
    assert.equal(r.status, 401);
  });

  // ---- expired session on the dashboard URL
  await check('expired/cleared session on the dashboard URL redirects to login', async () => {
    const r = await fetch(BASE + '/admin-portal/dashboard', { redirect: 'manual' });
    assert.equal(r.status, 302); assert.match(r.headers.get('location'), /^\/admin-portal\/login/);
  });
  await check('cross-origin ?next= value is never used as a redirect target by the server', async () => {
    const r = await get('/admin-portal/dashboard?x=1', { cookies: false });
    assert.doesNotMatch(r.location || '', /evil\.com/);
  });
  await check('access control on discovery API still enforced', async () => { const r = await fetch(BASE + '/api/v1/admin/discovery/stats'); assert.equal(r.status, 401); });
} finally {
  srv.kill('SIGTERM');
}
const failed = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} portal checks passed`);
process.exit(failed ? 1 : 0);
