import { Admin } from '../models/admin.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';
import { verifyAccessToken } from '../utils/tokens.js';

// Single source of truth for "who is signed in". Returns the admin, or null.
// A token is accepted only if: the signature and expiry are valid, the admin exists and is
// active, and the token's tokenVersion matches the admin's current one. Logout bumps the
// tokenVersion, so every access token issued before logout stops working immediately.
export async function getSessionAdmin(req) {
  const token = req.cookies?.accessToken || req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  let payload;
  try { payload = verifyAccessToken(token); } catch { return null; }
  const admin = await Admin.findById(payload.sub).select('-passwordHash');
  if (!admin || !admin.isActive) return null;
  if (payload.tv !== admin.tokenVersion) return null;
  return admin;
}

export const requireAuth = asyncHandler(async (req, res, next) => {
  const admin = await getSessionAdmin(req);
  if (!admin) throw new AppError('Authentication required', 401);
  req.admin = admin;
  next();
});

export const requireRole = (...roles) => (req, res, next) => roles.includes(req.admin?.role) ? next() : next(new AppError('Insufficient permissions', 403));

// For HTML pages: unauthenticated visitors are sent to the portal login, never shown the page.
export async function requireAdminPage(req, res, next) {
  try {
    const admin = await getSessionAdmin(req);
    if (!admin) {
      const target = encodeURIComponent(req.originalUrl.startsWith('/admin') ? req.originalUrl : '/admin-portal/dashboard');
      return res.redirect(302, `/admin-portal/login?next=${target}`);
    }
    req.admin = admin;
    next();
  } catch (err) {
    next(err);
  }
}
