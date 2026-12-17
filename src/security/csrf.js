'use strict';

const crypto = require('node:crypto');
const { parseCookies, isRequestSecure } = require('./session');

const CSRF_COOKIE_NAME = 'tg_csrf_token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const TOKEN_HEX_REGEX = /^[0-9a-f]{64}$/;

function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

function ensureCsrfCookie(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  const existing = cookies[CSRF_COOKIE_NAME];
  if (typeof existing === 'string' && TOKEN_HEX_REGEX.test(existing)) {
    return existing;
  }
  const token = generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false, // Read by same-origin JS to send in X-CSRF-Token header
    secure: isRequestSecure(req),
    sameSite: 'strict',
    path: '/'
  });
  return token;
}

function getAllowedHosts(req) {
  const hosts = new Set();
  const host = (req.get('host') || '').trim().toLowerCase();
  if (host) hosts.add(host);

  const trustProxy = req.app && req.app.get('trust proxy');
  if (trustProxy) {
    const fwd = (req.get('x-forwarded-host') || '').split(',')[0].trim().toLowerCase();
    if (fwd) hosts.add(fwd);
  }
  return hosts;
}

function verifyOriginHost(req) {
  const allowedHosts = getAllowedHosts(req);
  if (allowedHosts.size === 0) return false;

  const origin = req.get('origin');
  if (origin) {
    try {
      const parsed = new URL(origin);
      return allowedHosts.has(parsed.host.toLowerCase());
    } catch {
      return false;
    }
  }

  const referer = req.get('referer');
  if (referer) {
    try {
      const parsed = new URL(referer);
      return allowedHosts.has(parsed.host.toLowerCase());
    } catch {
      return false;
    }
  }

  // Allow non-browser / same-origin clients only when X-CSRF-Token matches cookie
  return true;
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  if (!verifyOriginHost(req)) {
    return res.status(403).json({
      ok: false,
      code: 'CSRF_ORIGIN_MISMATCH',
      error: 'Cross-origin request blocked.'
    });
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[CSRF_COOKIE_NAME];
  const headerToken = req.get('x-csrf-token');

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    !TOKEN_HEX_REGEX.test(cookieToken) ||
    !TOKEN_HEX_REGEX.test(headerToken)
  ) {
    return res.status(403).json({
      ok: false,
      code: 'CSRF_INVALID',
      error: 'Security token missing or expired. Please refresh the page and try again.'
    });
  }

  const a = Buffer.from(cookieToken, 'utf8');
  const b = Buffer.from(headerToken, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({
      ok: false,
      code: 'CSRF_INVALID',
      error: 'Security token mismatch. Please refresh the page and try again.'
    });
  }

  return next();
}

function rotateCsrfCookie(req, res) {
  const token = generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: isRequestSecure(req),
    sameSite: 'strict',
    path: '/'
  });
  return token;
}

module.exports = {
  CSRF_COOKIE_NAME,
  ensureCsrfCookie,
  rotateCsrfCookie,
  csrfProtection
};
