// Starts mock OSM + websites, the real server on a local test DB, and seeds prospects
// through the real API. Prints READY and stays up for browser tests. Local DB only.
import { spawn } from 'node:child_process';
import { startMock } from './discovery-e2e-mock.mjs';

const MONGO = process.env.E2E_MONGODB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(MONGO)) { console.error('Set E2E_MONGODB_URI to a local test DB.'); process.exit(2); }
const PORT = 5072, API = `http://127.0.0.1:${PORT}/api/v1`, root = new URL('..', import.meta.url).pathname;
const ADMIN = { email: 'test.admin@gmail.com', password: 'TestPassword123!' };
const mock = await startMock(0);
const env = { ...process.env, MONGODB_URI: MONGO, PORT: String(PORT), NODE_ENV: 'development', OVERPASS_URL: `${mock.base}/api/interpreter`,
  DISCOVERY_ALLOW_PRIVATE_HOSTS: 'true', JWT_ACCESS_SECRET: 'ui_access_secret_0123456789abcdef0123', JWT_REFRESH_SECRET: 'ui_refresh_secret_fedcba9876543210fe', ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password };
{ const { default: mongoose } = await import(new URL('../node_modules/mongoose/index.js', import.meta.url).href);
  await mongoose.connect(MONGO); await mongoose.connection.db.dropDatabase(); await mongoose.disconnect(); }
await new Promise((res, rej) => spawn('node', ['scripts/create-admin.js'], { env, cwd: root, stdio: 'ignore' }).on('exit', (c) => (c === 0 ? res() : rej(new Error('create-admin failed')))));
const srv = spawn('node', ['server.js'], { env, cwd: root, stdio: 'ignore' });
let cookie = '';
async function call(m, p, b) { const r = await fetch(API + p, { method: m, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: b === undefined ? undefined : JSON.stringify(b) }); const sc = r.headers.getSetCookie?.() || []; if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; '); return r.json().catch(() => ({})); }
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
await call('POST', '/auth/login', ADMIN);
for (const c of ['clinic', 'hospital', 'doctor', 'diagnostic_lab', 'professional']) await call('POST', '/admin/discovery/search', { city: 'Pune', category: c });
console.log('READY');
const stop = () => { srv.kill('SIGTERM'); mock.server.close(); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
setInterval(() => {}, 1000);
