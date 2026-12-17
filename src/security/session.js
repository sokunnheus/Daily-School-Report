'use strict';

const crypto = require('node:crypto');
const { config } = require('../config');

const SESSION_COOKIE_NAME = 'tg_report_sid';
const TOKEN_VERSION = 'v1';

// In-memory revocation list for logged-out token IDs (auto-pruned)
const revokedTokens = new Map();
const MAX_REVOKED_ENTRIES = 10000;

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  if (typeof str !== 'string' || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  let padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  if (mod === 2) padded += '==';
  else if (mod === 3) padded += '=';
  else if (mod === 1) return null;
  try {
    return Buffer.from(padded, 'base64');
  } catch {
    return null;
  }
}

function signData(signingInput) {
  return base64UrlEncode(
    crypto.createHmac('sha256', config.sessionSecret).update(signingInput).digest()
  );
}

function pruneRevokedTokens() {
  const now = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) revokedTokens.delete(jti);
  }
  if (revokedTokens.size > MAX_REVOKED_ENTRIES) {
    const excess = revokedTokens.size - MAX_REVOKED_ENTRIES;
    let removed = 0;
    for (const key of revokedTokens.keys()) {
      revokedTokens.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function createSessionToken(user, pwVersion) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: user.id,
    u: user.username,
    r: user.role,
    pwv: pwVersion,
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: now + config.sessionTtlSeconds
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${TOKEN_VERSION}.${encodedPayload}`;
  const signature = signData(signingInput);
  return {
    token: `${signingInput}.${signature}`,
    payload
  };
}

function verifySessionToken(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 2048) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) {
    return null;
  }

  const signingInput = `${parts[0]}.${parts[1]}`;
  const providedSig = parts[2];
  const expectedSig = signData(signingInput);

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  const payloadBuf = base64UrlDecode(parts[1]);
  if (!payloadBuf) return null;

  let payload;
  try {
    payload = JSON.parse(payloadBuf.toString('utf8'));
  } catch {
    return null;
  }

  if (
    !payload ||
    typeof payload.sub !== 'string' ||
    typeof payload.u !== 'string' ||
    typeof payload.r !== 'string' ||
    typeof payload.pwv !== 'string' ||
    typeof payload.jti !== 'string' ||
    typeof payload.exp !== 'number' ||
    typeof payload.iat !== 'number'
  ) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now || payload.iat > now + 60) {
    return null;
  }

  if (revokedTokens.has(payload.jti)) {
    return null;
  }

  return payload;
}

function revokeSessionToken(payload) {
  if (!payload || !payload.jti || !payload.exp) return;
  pruneRevokedTokens();
  revokedTokens.set(payload.jti, payload.exp);
}

function parseCookies(cookieHeader) {
  const cookies = Object.create(null);
  if (typeof cookieHeader !== 'string' || !cookieHeader) return cookies;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    let val = pair.slice(eqIndex + 1).trim();
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1);
    }
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isRequestSecure(req) {
  if (config.isProduction) return true;
  if (req && req.secure) return true;
  const forwardedProto = req && req.headers ? String(req.headers['x-forwarded-proto'] || '') : '';
  return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
}

function setSessionCookie(res, req, token) {
  const secure = isRequestSecure(req);
  // Strict browser-session cookie (no maxAge/expires on disk -> wiped automatically when browser closes;
  // server still strictly enforces payload.exp inside the signed HMAC token!)
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/'
  });
}

function clearSessionCookie(res, req) {
  const secure = isRequestSecure(req);
  res.cookie(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
    expires: new Date(0)
  });
}

module.exports = {
  SESSION_COOKIE_NAME,
  createSessionToken,
  verifySessionToken,
  revokeSessionToken,
  parseCookies,
  isRequestSecure,
  setSessionCookie,
  clearSessionCookie
};
