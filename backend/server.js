import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import morgan from 'morgan';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rateLimit } from 'express-rate-limit';

import { env, validateEnv } from './config/env.js';
import { connectDatabase } from './config/db.js';

import publicRoutes from './routes/public-routes.js';
import authRoutes from './routes/auth-routes.js';
import adminRoutes from './routes/admin-routes.js';
import leadRoutes from './routes/lead-routes.js';
import discoveryRoutes from './routes/discovery-routes.js';
import { getSessionAdmin, requireAdminPage } from './middleware/auth.js';
import { startDiscoveryScheduler } from './services/discovery/scheduler.js';
import outreachRoutes from './routes/outreach-routes.js';
import clientRoutes from './routes/client-routes.js';
import reminderRoutes from './routes/reminder-routes.js';
import socialRoutes from './routes/social-routes.js';
import businessOpsRoutes from './routes/business-ops-routes.js';
import financeDocsRoutes from './routes/finance-docs-routes.js';

import { errorHandler, notFound } from './middleware/error-handler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const app = express();

app.set('trust proxy', 1);

/* ---------------------------------------------------- */
/* Allowed Origins */
/* ---------------------------------------------------- */

const normalizeOrigin = (value) => value ? value.replace(/\/$/, '') : value;
// The admin dashboard is served by this API, so browsers send the API's own
// origin on its login POST. Allow that origin explicitly (same-origin requests
// are not cross-site, but Chrome still attaches an Origin header to POSTs).
const apiOrigins = [
  normalizeOrigin(env.apiUrl),
  `http://localhost:${env.port}`,
  `http://127.0.0.1:${env.port}`
];

const allowedOrigins = [
  normalizeOrigin(env.clientUrl),
  ...apiOrigins,
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

/* ---------------------------------------------------- */

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: 'cross-origin'
    }
  })
);

app.use(
  cors({
    origin(origin, callback) {

      // Allow Postman / Curl / Server Requests
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(normalizeOrigin(origin))) {
        return callback(null, true);
      }

      console.error('Blocked CORS Origin:', origin);

      const corsError = new Error(`CORS origin denied: ${origin}`);
      corsError.statusCode = 403;
      corsError.isOperational = true;
      return callback(corsError);
    },

    credentials: true,

    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    allowedHeaders: [
      'Origin',
      'Content-Type',
      'Accept',
      'Authorization',
      'X-Requested-With'
    ]
  })
);

app.use(compression());

app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

app.use(express.json({ limit: '100kb' }));

app.use(express.urlencoded({
  extended: false,
  limit: '100kb'
}));

app.use(cookieParser());

app.use(
  mongoSanitize({
    replaceWith: '_'
  })
);

app.use(hpp());

app.use(
  '/uploads',
  express.static(path.join(__dirname, 'uploads'), {
    maxAge: '7d',
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    }
  })
);

app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false
  })
);

// Brute-force protection applies only to credential-entry actions. The session check (/me),
// refresh and logout run on every page load and must not be throttled, or ordinary use locks out.
const credentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});
app.use(['/api/v1/auth/login', '/api/v1/auth/forgot-password', '/api/v1/auth/reset-password'], credentialLimiter);
app.use('/api/v1/auth', authRoutes);

app.use('/api/v1', publicRoutes);
app.use('/api/v1/admin/leads', leadRoutes);
app.use('/api/v1/admin/discovery', discoveryRoutes);
app.use('/api/v1/admin/outreach', outreachRoutes);
app.use('/api/v1/admin/clients', clientRoutes);
app.use('/api/v1/admin/reminders', reminderRoutes);
app.use('/api/v1/admin/social', socialRoutes);
app.use('/api/v1/admin/ops', businessOpsRoutes);
app.use('/api/v1/admin', financeDocsRoutes);
app.use('/api/v1/admin', adminRoutes);

app.get(['/health', '/api/health'], (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.status(200).json({
    success: true,
    status: 'ok',
    message: 'Akash NextGen IT API Running'
  });
});

// Admin page scripts live in external files so they run under the strict
// Content-Security-Policy set by helmet (script-src 'self'). Only the
// views/assets folder is exposed; the HTML templates stay private.
app.use(
  '/admin/assets',
  express.static(path.join(__dirname, 'views', 'assets'), {
    index: false,
    dotfiles: 'deny',
    fallthrough: false,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
  })
);

// ---- Admin Portal pages --------------------------------------------------------
// The portal is served from the API origin (or, in production, the same origin via a
// Vercel rewrite) so the session cookie is first-party. Pages are guarded on the server;
// the JS only decides what to show after the server has already checked the session.
const portalPage = (name) => path.join(__dirname, 'views', name);
const DASHBOARD = '/admin-portal/dashboard';
const LOGIN = '/admin-portal/login';

app.get('/admin-portal', async (req, res, next) => {
  try { res.redirect(302, (await getSessionAdmin(req)) ? DASHBOARD : LOGIN); } catch (err) { next(err); }
});

app.get('/admin-portal/login', async (req, res, next) => {
  try {
    if (await getSessionAdmin(req)) return res.redirect(302, DASHBOARD);
    res.sendFile(portalPage('admin.html'));
  } catch (err) { next(err); }
});

app.get('/admin-portal/dashboard', requireAdminPage, (req, res) => {
  res.sendFile(portalPage('admin.html'));
});

// Legacy entry point kept so old bookmarks and module-page links keep working.
app.get('/admin', (req, res) => res.redirect(302, '/admin-portal'));

const MODULE_PAGES = {
  '/admin/leads': 'leads.html',
  '/admin/discovery': 'discovery.html',
  '/admin/outreach': 'outreach.html',
  '/admin/clients': 'clients.html',
  '/admin/reminders': 'reminders.html',
  '/admin/social': 'social.html',
  '/admin/operations': 'business-ops.html',
  '/admin/finance': 'finance-docs.html'
};
for (const [route, file] of Object.entries(MODULE_PAGES)) {
  app.get(route, requireAdminPage, (req, res) => res.sendFile(portalPage(file)));
}

app.use(notFound);

app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  validateEnv();

  connectDatabase()
    .then(() => {
      app.listen(env.port, () => {
        console.log(`🚀 API listening on port ${env.port}`);
        startDiscoveryScheduler();
      });
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}