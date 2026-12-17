'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { config, redactSecrets } = require('../config');

const MAX_MEMORY_LOGS = 200;
const recentLogs = [];

function getLogFilePath() {
  return path.join(config.dataDir, 'audit.log');
}

function loadExistingLogs() {
  if (config.isServerless || config.isTest) return;
  try {
    const filePath = getLogFilePath();
    if (!fs.existsSync(filePath)) return;
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.trim().split('\n').filter(Boolean);
    const tail = lines.slice(-MAX_MEMORY_LOGS);
    for (const line of tail) {
      try {
        recentLogs.push(JSON.parse(line));
      } catch {
        // Ignore malformed lines
      }
    }
  } catch {
    // Ignore read errors
  }
}

loadExistingLogs();

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return {};
  const clean = {};
  for (const [k, v] of Object.entries(meta)) {
    if (['password', 'passwordHash', 'botToken', 'token', 'secret', 'sessionSecret'].includes(k)) {
      continue;
    }
    if (typeof v === 'string') {
      clean[k] = redactSecrets(v).slice(0, 300);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      clean[k] = v;
    }
  }
  return clean;
}

function recordAudit(event, { actor = 'anonymous', role = null, ip = '', ok = true, meta = {} } = {}) {
  const entry = {
    ts: new Date().toISOString(),
    event: String(event || 'UNKNOWN').slice(0, 64),
    actor: String(actor || 'anonymous').slice(0, 64),
    role: role ? String(role).slice(0, 24) : null,
    ip: String(ip || '').slice(0, 64),
    ok: Boolean(ok),
    meta: sanitizeMeta(meta)
  };

  recentLogs.push(entry);
  if (recentLogs.length > MAX_MEMORY_LOGS) {
    recentLogs.splice(0, recentLogs.length - MAX_MEMORY_LOGS);
  }

  const line = redactSecrets(JSON.stringify(entry));

  if (!config.isTest && !config.isServerless) {
    try {
      fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
      fs.appendFileSync(getLogFilePath(), line + '\n', { encoding: 'utf8', mode: 0o600 });
    } catch {
      // Fallback to stdout if disk is read-only
    }
  } else if (config.isServerless && !config.isTest) {
    console.info('[AUDIT]', line);
  }

  return entry;
}

function getRecentAuditLogs(limit = 50) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
  return recentLogs.slice(-safeLimit).reverse();
}

function clearMemoryLogs() {
  recentLogs.length = 0;
}

module.exports = {
  recordAudit,
  getRecentAuditLogs,
  clearMemoryLogs
};
