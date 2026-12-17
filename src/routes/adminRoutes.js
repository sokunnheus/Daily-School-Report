'use strict';

const express = require('express');
const { config, getTelegramPublicStatus } = require('../config');
const { requireAuthApi, requireAdminApi, noStoreHeaders } = require('../middleware/auth');
const { csrfProtection } = require('../security/csrf');
const { createRateLimiter, getClientIp } = require('../security/rateLimit');
const { userStore } = require('../services/userStore');
const { settingsStore } = require('../services/settingsStore');
const { testTelegramConnection } = require('../services/telegram');
const { recordAudit, getRecentAuditLogs } = require('../services/auditLog');

function createAdminRouter() {
  const router = express.Router();

  const testConnLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 5,
    keyPrefix: 'tg_test',
    keyGenerator: (req) => req.user.id,
    message: 'Too many connection test requests. Please wait a few minutes.'
  });

  router.use(noStoreHeaders);
  router.use(requireAuthApi);
  router.use(requireAdminApi);

  // Admin panel overview: masked Telegram status, server mode, users list, recent audit logs
  router.get('/overview', async (req, res, next) => {
    try {
      await Promise.all([
        userStore.ensureLoaded({ force: true }),
        settingsStore.ensureLoaded({ force: true })
      ]);
      return res.json({
        ok: true,
        telegram: getTelegramPublicStatus(),
        serverMode: settingsStore.getState(),
        storage: {
          writable: userStore.isWritable(),
          source: userStore.getSource(),
          isServerless: config.isServerless
        },
        users: userStore.listUsers(),
        auditLogs: getRecentAuditLogs(50)
      });
    } catch (err) {
      return next(err);
    }
  });

  // Toggle Server Live Mode / Demo Mode
  router.post('/telegram/mode', csrfProtection, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      if (typeof body.isLiveMode !== 'boolean') {
        return res.status(400).json({ ok: false, error: 'isLiveMode must be a boolean.' });
      }

      const result = await settingsStore.setLiveMode(body.isLiveMode);
      if (!result.ok) {
        return res.status(400).json({
          ok: false,
          error: result.error,
          errorKm: result.errorKm || result.error
        });
      }

      recordAudit('MODE_CHANGED', {
        actor: req.user.username,
        role: req.user.role,
        ip,
        ok: true,
        meta: { isLiveMode: result.isLiveMode }
      });

      return res.json({
        ok: true,
        serverMode: settingsStore.getState()
      });
    } catch (err) {
      return next(err);
    }
  });

  // Test Telegram Bot Connection directly from Server (.env)
  router.post('/telegram/test', csrfProtection, testConnLimiter, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const sendPing = Boolean(body.sendPing);
      const lang = body.lang === 'en' ? 'en' : 'km';

      const result = await testTelegramConnection({ sendPing, lang });
      recordAudit('TELEGRAM_TEST', {
        actor: req.user.username,
        role: req.user.role,
        ip,
        ok: result.ok,
        meta: {
          sendPing,
          pingSent: Boolean(result.pingSent),
          botUsername: result.bot ? result.bot.username : null
        }
      });

      if (!result.ok) {
        return res.status(502).json({
          ok: false,
          error: result.error
        });
      }

      return res.json({
        ok: true,
        ...result
      });
    } catch (err) {
      return next(err);
    }
  });

  // List all accounts (without password hashes)
  router.get('/users', async (req, res, next) => {
    try {
      await userStore.ensureLoaded({ force: true });
      return res.json({
        ok: true,
        writable: userStore.isWritable(),
        users: userStore.listUsers()
      });
    } catch (err) {
      return next(err);
    }
  });

  // Create new Teacher or Admin account
  router.post('/users', csrfProtection, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};

      const result = await userStore.createUser({
        username: body.username,
        displayName: body.displayName,
        role: body.role === 'admin' ? 'admin' : 'teacher',
        password: body.password,
        active: body.active !== false
      });

      if (!result.ok) {
        return res.status(result.status || 400).json({
          ok: false,
          error: result.error,
          errorKm: result.errorKm || result.error
        });
      }

      recordAudit('USER_CREATED', {
        actor: req.user.username,
        role: req.user.role,
        ip,
        ok: true,
        meta: { targetUser: result.user.username, targetRole: result.user.role }
      });

      return res.status(201).json({
        ok: true,
        user: result.user
      });
    } catch (err) {
      return next(err);
    }
  });

  // Update Teacher or Admin account (displayName, role, active, password reset)
  router.patch('/users/:id', csrfProtection, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const targetId = String(req.params.id || '').slice(0, 64);
      const body = req.body && typeof req.body === 'object' ? req.body : {};

      const updates = {};
      if (body.displayName !== undefined) updates.displayName = body.displayName;
      if (body.role !== undefined) updates.role = body.role;
      if (body.active !== undefined) updates.active = body.active;
      if (body.password !== undefined && body.password !== '') updates.password = body.password;

      const result = await userStore.updateUser(targetId, updates, req.user.id);
      if (!result.ok) {
        return res.status(result.status || 400).json({
          ok: false,
          error: result.error,
          errorKm: result.errorKm || result.error
        });
      }

      recordAudit('USER_UPDATED', {
        actor: req.user.username,
        role: req.user.role,
        ip,
        ok: true,
        meta: {
          targetUser: result.user.username,
          targetRole: result.user.role,
          active: result.user.active,
          passwordReset: Boolean(updates.password)
        }
      });

      return res.json({
        ok: true,
        user: result.user
      });
    } catch (err) {
      return next(err);
    }
  });

  // Delete account
  router.delete('/users/:id', csrfProtection, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const targetId = String(req.params.id || '').slice(0, 64);

      const result = await userStore.deleteUser(targetId, req.user.id);
      if (!result.ok) {
        return res.status(result.status || 400).json({
          ok: false,
          error: result.error,
          errorKm: result.errorKm || result.error
        });
      }

      recordAudit('USER_DELETED', {
        actor: req.user.username,
        role: req.user.role,
        ip,
        ok: true,
        meta: { targetUser: result.deletedUsername }
      });

      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  // Recent audit logs
  router.get('/audit-logs', (req, res) => {
    const limit = Number.parseInt(String(req.query.limit || '50'), 10);
    return res.json({
      ok: true,
      logs: getRecentAuditLogs(limit)
    });
  });

  router._resetRateLimits = () => {
    testConnLimiter.resetAll();
  };

  return router;
}

module.exports = { createAdminRouter };
