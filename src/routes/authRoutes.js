'use strict';

const express = require('express');
const {
  verifyPassword,
  dummyVerifyPassword,
  computePasswordVersion
} = require('../security/password');
const {
  createSessionToken,
  revokeSessionToken,
  setSessionCookie,
  clearSessionCookie
} = require('../security/session');
const { ensureCsrfCookie, rotateCsrfCookie, csrfProtection } = require('../security/csrf');
const {
  getClientIp,
  createRateLimiter,
  createLoginBruteForceGuard
} = require('../security/rateLimit');
const { normalizeUsername } = require('../security/sanitize');
const { userStore } = require('../services/userStore');
const { settingsStore } = require('../services/settingsStore');
const { recordAudit } = require('../services/auditLog');
const {
  noStoreHeaders,
  resolveAuthenticatedUser,
  requireAuthApi
} = require('../middleware/auth');

function createAuthRouter() {
  const router = express.Router();
  const loginGuard = createLoginBruteForceGuard();
  const changePwLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyPrefix: 'chpw',
    keyGenerator: (req) => (req.user ? req.user.id : getClientIp(req)),
    message: 'Too many password change attempts. Please try again later.'
  });

  router.use(noStoreHeaders);

  // Check current session status (safe public endpoint for Login/Dashboard bootstrap)
  router.get('/me', async (req, res, next) => {
    try {
      ensureCsrfCookie(req, res);
      await Promise.all([userStore.ensureLoaded(), settingsStore.ensureLoaded()]);
      const auth = await resolveAuthenticatedUser(req);
      if (!auth) {
        return res.json({
          ok: true,
          authenticated: false,
          setupRequired: !userStore.hasAnyUsers()
        });
      }
      return res.json({
        ok: true,
        authenticated: true,
        user: userStore.toPublicUser(auth.user),
        serverMode: settingsStore.getState(),
        storageWritable: userStore.isWritable()
      });
    } catch (err) {
      return next(err);
    }
  });

  // Authenticate with username & password
  router.post('/login', csrfProtection, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      await userStore.ensureLoaded({ force: true });

      if (!userStore.hasAnyUsers()) {
        return res.status(503).json({
          ok: false,
          code: 'SETUP_REQUIRED',
          error: 'No accounts are configured yet. Run "npm run setup" or set ADMIN_USERNAME and ADMIN_PASSWORD_HASH in server environment.',
          errorKm: 'មិនទាន់មានគណនីនៅក្នុងប្រព័ន្ធទេ។ សូមរត់ "npm run setup" ឬកំណត់ ADMIN_USERNAME និង ADMIN_PASSWORD_HASH នៅលើ Server។'
        });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const username = normalizeUsername(body.username);
      const password = typeof body.password === 'string' ? body.password : '';

      if (!username || !password || username.length > 64 || password.length > 128) {
        return res.status(400).json({
          ok: false,
          code: 'INVALID_INPUT',
          error: 'Please enter both username and password.',
          errorKm: 'សូមបញ្ចូលឈ្មោះអ្នកប្រើ និងពាក្យសម្ងាត់!'
        });
      }

      const lockStatus = loginGuard.checkBlocked(ip, username);
      if (lockStatus.blocked) {
        res.setHeader('Retry-After', String(lockStatus.retryAfterSec));
        recordAudit('LOGIN_LOCKED', { actor: username, ip, ok: false, meta: { retryAfterSec: lockStatus.retryAfterSec } });
        return res.status(429).json({
          ok: false,
          code: 'LOGIN_LOCKED',
          retryAfterSec: lockStatus.retryAfterSec,
          error: `Too many failed login attempts. Please wait ${Math.ceil(lockStatus.retryAfterSec / 60)} minute(s) before trying again.`,
          errorKm: `ព្យាយាមចូលខុសច្រើនដងពេក! សូមរង់ចាំ ${Math.ceil(lockStatus.retryAfterSec / 60)} នាទីទៀត មុននឹងសាកល្បងម្តងទៀត។`
        });
      }

      const user = userStore.findByUsername(username);
      if (!user || !user.active) {
        // Constant-time mitigation against username enumeration
        await dummyVerifyPassword(password);
        loginGuard.recordFailure(ip, username);
        recordAudit('LOGIN_FAILED', { actor: username, ip, ok: false, meta: { reason: user ? 'disabled' : 'not_found' } });
        return res.status(401).json({
          ok: false,
          code: 'INVALID_CREDENTIALS',
          error: 'Invalid username or password.',
          errorKm: 'ឈ្មោះអ្នកប្រើ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ!'
        });
      }

      const isValid = await verifyPassword(password, user.passwordHash);
      if (!isValid) {
        loginGuard.recordFailure(ip, username);
        recordAudit('LOGIN_FAILED', { actor: user.username, role: user.role, ip, ok: false, meta: { reason: 'bad_password' } });
        return res.status(401).json({
          ok: false,
          code: 'INVALID_CREDENTIALS',
          error: 'Invalid username or password.',
          errorKm: 'ឈ្មោះអ្នកប្រើ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ!'
        });
      }

      loginGuard.recordSuccess(ip, username);
      await userStore.recordLoginTimestamp(user.id);

      // Revoke any previous session cookie before issuing the new one (prevents session fixation)
      const previousAuth = await resolveAuthenticatedUser(req);
      if (previousAuth) {
        revokeSessionToken(previousAuth.payload);
      }

      const pwVersion = computePasswordVersion(user.passwordHash, user.active);
      const { token } = createSessionToken(user, pwVersion);
      setSessionCookie(res, req, token);
      rotateCsrfCookie(req, res);

      recordAudit('LOGIN_SUCCESS', { actor: user.username, role: user.role, ip, ok: true });

      return res.json({
        ok: true,
        user: userStore.toPublicUser(user)
      });
    } catch (err) {
      return next(err);
    }
  });

  // Sign out, revoke session token, rotate CSRF, and purge browser cache/bfcache
  router.post('/logout', csrfProtection, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const auth = await resolveAuthenticatedUser(req);
      if (auth) {
        revokeSessionToken(auth.payload);
        recordAudit('LOGOUT', { actor: auth.user.username, role: auth.user.role, ip, ok: true });
      }
      clearSessionCookie(res, req);
      rotateCsrfCookie(req, res);
      // Instruct Chrome/Edge/Firefox to purge cached pages & bfcache immediately
      res.setHeader('Clear-Site-Data', '"cache"');
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  // Authenticated user changes own password
  router.post('/change-password', requireAuthApi, csrfProtection, changePwLimiter, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!currentPassword || !newPassword) {
        return res.status(400).json({
          ok: false,
          error: 'Current password and new password are required.',
          errorKm: 'សូមបញ្ចូលពាក្យសម្ងាត់ចាស់ និងពាក្យសម្ងាត់ថ្មី!'
        });
      }

      const result = await userStore.changeOwnPassword(req.user.id, currentPassword, newPassword);
      if (!result.ok) {
        recordAudit('PASSWORD_CHANGE_FAILED', { actor: req.user.username, role: req.user.role, ip, ok: false });
        return res.status(result.status || 400).json({
          ok: false,
          error: result.error,
          errorKm: result.errorKm || result.error
        });
      }

      // Revoke old session and issue fresh session bound to new password version
      revokeSessionToken(req.sessionPayload);
      const pwVersion = computePasswordVersion(result.user.passwordHash, result.user.active);
      const { token } = createSessionToken(result.user, pwVersion);
      setSessionCookie(res, req, token);

      recordAudit('PASSWORD_CHANGED', { actor: req.user.username, role: req.user.role, ip, ok: true });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router._resetRateLimits = () => {
    loginGuard.resetAll();
    changePwLimiter.resetAll();
  };

  return router;
}

module.exports = { createAuthRouter };
