'use strict';

const {
  SESSION_COOKIE_NAME,
  parseCookies,
  verifySessionToken,
  clearSessionCookie
} = require('../security/session');
const { computePasswordVersion } = require('../security/password');
const { ensureCsrfCookie } = require('../security/csrf');
const { userStore } = require('../services/userStore');

function noStoreHeaders(req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Vary', 'Cookie');
  return next();
}

async function resolveAuthenticatedUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const payload = verifySessionToken(rawToken);
  if (!payload) return null;

  await userStore.ensureLoaded();

  const user = userStore.findById(payload.sub);
  if (!user || !user.active) return null;
  if (user.username !== payload.u || user.role !== payload.r) return null;

  const currentPwv = computePasswordVersion(user.passwordHash, user.active);
  if (currentPwv !== payload.pwv) return null;

  return { user, payload };
}

async function requireAuthPage(req, res, next) {
  try {
    noStoreHeaders(req, res, () => {});
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) {
      clearSessionCookie(res, req);
      return res.redirect(302, '/login');
    }
    req.user = userStore.toPublicUser(auth.user);
    req.sessionPayload = auth.payload;
    ensureCsrfCookie(req, res);
    return next();
  } catch (err) {
    return next(err);
  }
}

async function requireAuthApi(req, res, next) {
  try {
    noStoreHeaders(req, res, () => {});
    const auth = await resolveAuthenticatedUser(req);
    if (!auth) {
      clearSessionCookie(res, req);
      return res.status(401).json({
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'Authentication required. Please sign in again.'
      });
    }
    req.user = userStore.toPublicUser(auth.user);
    req.sessionPayload = auth.payload;
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireAdminApi(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      ok: false,
      code: 'FORBIDDEN',
      error: 'Administrator privileges required.'
    });
  }
  return next();
}

module.exports = {
  noStoreHeaders,
  resolveAuthenticatedUser,
  requireAuthPage,
  requireAuthApi,
  requireAdminApi
};
