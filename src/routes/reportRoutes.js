'use strict';

const express = require('express');
const { requireAuthApi, noStoreHeaders } = require('../middleware/auth');
const { csrfProtection } = require('../security/csrf');
const { createRateLimiter, getClientIp } = require('../security/rateLimit');
const { validateReportPayload } = require('../security/sanitize');
const { settingsStore } = require('../services/settingsStore');
const { groupStore } = require('../services/groupStore');
const { sendTelegramReportToGroups } = require('../services/telegram');
const { recordAudit } = require('../services/auditLog');

function createReportRouter() {
  const router = express.Router();

  const sendReportLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 20,
    keyPrefix: 'send_report',
    keyGenerator: (req) => `${req.user ? req.user.id : 'anon'}:${getClientIp(req)}`,
    message: 'Report submission rate limit exceeded. Please wait a few minutes.'
  });

  const manageGroupLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 30,
    keyPrefix: 'manage_group',
    keyGenerator: (req) => `${req.user ? req.user.id : 'anon'}:${getClientIp(req)}`,
    message: 'Too many group management requests. Please slow down.'
  });

  router.use(noStoreHeaders);
  router.use(requireAuthApi);

  // Safe status check for logged-in teachers (no secrets exposed)
  router.get('/status', async (req, res, next) => {
    try {
      await settingsStore.ensureLoaded();
      const mode = settingsStore.getState();
      return res.json({
        ok: true,
        isLiveMode: mode.isLiveMode,
        readyForLive: mode.readyForLive
      });
    } catch (err) {
      return next(err);
    }
  });

  // List available Telegram Groups for the logged-in user
  router.get('/groups', async (req, res, next) => {
    try {
      await groupStore.ensureLoaded();
      return res.json({
        ok: true,
        writable: groupStore.isWritable(),
        groups: groupStore.listForUser(req.user)
      });
    } catch (err) {
      return next(err);
    }
  });

  // Add a Telegram Group ID (Teacher creates personal group; Admin can create shared school group)
  router.post('/groups', csrfProtection, manageGroupLimiter, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};

      const result = await groupStore.addGroup(
        {
          name: body.name,
          chatId: body.chatId,
          shared: body.shared
        },
        req.user
      );

      if (!result.ok) {
        return res.status(result.status || 400).json({
          ok: false,
          error: result.error,
          errorKm: result.errorKm || result.error
        });
      }

      recordAudit('GROUP_ADDED', {
        actor: req.user.username,
        role: req.user.role,
        ip,
        ok: true,
        meta: {
          groupName: result.group.name,
          chatIdHint: result.group.chatIdHint,
          shared: Boolean(result.group.shared),
          persisted: Boolean(result.persisted)
        }
      });

      return res.status(201).json({
        ok: true,
        persisted: result.persisted,
        group: result.group,
        groups: groupStore.listForUser(req.user)
      });
    } catch (err) {
      return next(err);
    }
  });

  // Delete a Telegram Group (Teacher can delete own group only; Admin can delete any non-default group)
  router.delete('/groups/:id', csrfProtection, manageGroupLimiter, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const groupId = String(req.params.id || '').slice(0, 64);

      const result = await groupStore.deleteGroup(groupId, req.user);
      if (!result.ok) {
        return res.status(result.status || 400).json({
          ok: false,
          error: result.error,
          errorKm: result.errorKm || result.error
        });
      }

      recordAudit('GROUP_DELETED', {
        actor: req.user.username,
        role: req.user.role,
        ip,
        ok: true,
        meta: { groupName: result.deletedName }
      });

      return res.json({
        ok: true,
        groups: groupStore.listForUser(req.user)
      });
    } catch (err) {
      return next(err);
    }
  });

  // Submit report to 1 or multiple Telegram Groups (Demo or Live via server-side proxy)
  router.post('/send', csrfProtection, sendReportLimiter, async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      const check = validateReportPayload(req.body);
      if (!check.valid) {
        return res.status(400).json({
          ok: false,
          code: 'VALIDATION_ERROR',
          error: check.error
        });
      }

      await Promise.all([groupStore.ensureLoaded(), settingsStore.ensureLoaded()]);

      const data = check.data;
      const targetResolution = groupStore.resolveTargets(
        {
          targetGroupIds: req.body.targetGroupIds,
          customTargets: req.body.customTargets
        },
        req.user
      );

      if (!targetResolution.ok) {
        return res.status(400).json({
          ok: false,
          code: 'INVALID_GROUPS',
          error: targetResolution.error,
          errorKm: targetResolution.errorKm || targetResolution.error
        });
      }

      const targets = targetResolution.targets;
      const serverMode = settingsStore.getState();
      const sentAt = new Date().toISOString();

      // Demo mode if server is in Demo Mode OR user explicitly chose local demo preview
      if (!serverMode.isLiveMode || data.forceDemo) {
        const results = targets.map((t) => ({
          id: t.id,
          name: t.name,
          ok: true,
          messageId: null,
          error: null
        }));

        recordAudit('REPORT_SENT_DEMO', {
          actor: req.user.username,
          role: req.user.role,
          ip,
          ok: true,
          meta: {
            grade: data.gradeKm,
            subject: data.subjectKm,
            msgLang: data.msgLang,
            groupsCount: targets.length,
            groups: targets.map((t) => t.name).join(', ')
          }
        });

        return res.json({
          ok: true,
          mode: 'demo',
          total: targets.length,
          succeeded: targets.length,
          failed: 0,
          results,
          sentAt,
          data
        });
      }

      // Live mode: Server formats and sends to ALL selected Telegram Groups using .env Bot Token
      const batch = await sendTelegramReportToGroups(data, targets);
      if (!batch.ok) {
        const firstErr = (batch.results && batch.results[0] && batch.results[0].error) || batch.error || 'Telegram delivery failed';
        recordAudit('REPORT_SEND_FAILED', {
          actor: req.user.username,
          role: req.user.role,
          ip,
          ok: false,
          meta: {
            grade: data.gradeKm,
            subject: data.subjectKm,
            groupsCount: targets.length,
            error: firstErr
          }
        });

        return res.status(502).json({
          ok: false,
          code: 'TELEGRAM_SEND_FAILED',
          error: firstErr,
          total: batch.total || targets.length,
          succeeded: batch.succeeded || 0,
          failed: batch.failed || targets.length,
          results: batch.results || []
        });
      }

      recordAudit('REPORT_SENT_LIVE', {
        actor: req.user.username,
        role: req.user.role,
        ip,
        ok: true,
        meta: {
          grade: data.gradeKm,
          subject: data.subjectKm,
          msgLang: data.msgLang,
          succeeded: batch.succeeded,
          failed: batch.failed,
          groups: targets.map((t) => t.name).join(', ')
        }
      });

      return res.json({
        ok: true,
        mode: 'live',
        total: batch.total,
        succeeded: batch.succeeded,
        failed: batch.failed,
        results: batch.results,
        sentAt,
        data
      });
    } catch (err) {
      return next(err);
    }
  });

  router._resetRateLimits = () => {
    sendReportLimiter.resetAll();
    manageGroupLimiter.resetAll();
  };

  return router;
}

module.exports = { createReportRouter };
