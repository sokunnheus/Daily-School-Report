'use strict';

const MAX_STORE_SIZE = 15000;

function getClientIp(req) {
  const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
  return String(ip).slice(0, 64);
}

class MemoryWindowStore {
  constructor() {
    this.entries = new Map();
  }

  prune(now) {
    for (const [key, record] of this.entries.entries()) {
      if (record.resetAt <= now) {
        this.entries.delete(key);
      }
    }
    if (this.entries.size > MAX_STORE_SIZE) {
      const excess = this.entries.size - MAX_STORE_SIZE;
      let removed = 0;
      for (const key of this.entries.keys()) {
        this.entries.delete(key);
        removed += 1;
        if (removed >= excess) break;
      }
    }
  }

  increment(key, windowMs) {
    const now = Date.now();
    if (this.entries.size > 5000) this.prune(now);

    const existing = this.entries.get(key);
    if (!existing || existing.resetAt <= now) {
      const next = { count: 1, resetAt: now + windowMs };
      this.entries.set(key, next);
      return next;
    }
    existing.count += 1;
    return existing;
  }

  get(key) {
    const now = Date.now();
    const existing = this.entries.get(key);
    if (!existing || existing.resetAt <= now) {
      this.entries.delete(key);
      return null;
    }
    return existing;
  }

  delete(key) {
    this.entries.delete(key);
  }

  clear() {
    this.entries.clear();
  }
}

function createRateLimiter({ windowMs, max, keyPrefix = 'rl', keyGenerator, message }) {
  const store = new MemoryWindowStore();

  const middleware = (req, res, next) => {
    const rawKey = keyGenerator ? keyGenerator(req) : getClientIp(req);
    const key = `${keyPrefix}:${rawKey}`;
    const record = store.increment(key, windowMs);
    const remaining = Math.max(0, max - record.count);
    const retryAfterSec = Math.max(1, Math.ceil((record.resetAt - Date.now()) / 1000));

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(record.resetAt / 1000)));

    if (record.count > max) {
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        retryAfterSec,
        error: message || 'Too many requests. Please wait before trying again.'
      });
    }
    return next();
  };

  middleware.resetAll = () => store.clear();
  return middleware;
}

// Specialized login brute-force protection
function createLoginBruteForceGuard({
  windowMs = 15 * 60 * 1000,
  maxPerIpUser = 5,
  maxPerUser = 10,
  maxPerIp = 30
} = {}) {
  const ipUserStore = new MemoryWindowStore();
  const userStore = new MemoryWindowStore();
  const ipStore = new MemoryWindowStore();

  function checkBlocked(ip, username) {
    const now = Date.now();
    const checks = [
      { rec: ipUserStore.get(`${ip}:${username}`), limit: maxPerIpUser },
      { rec: userStore.get(username), limit: maxPerUser },
      { rec: ipStore.get(ip), limit: maxPerIp }
    ];

    let maxRetrySec = 0;
    for (const { rec, limit } of checks) {
      if (rec && rec.count >= limit) {
        const retrySec = Math.max(1, Math.ceil((rec.resetAt - now) / 1000));
        if (retrySec > maxRetrySec) maxRetrySec = retrySec;
      }
    }

    return maxRetrySec > 0 ? { blocked: true, retryAfterSec: maxRetrySec } : { blocked: false, retryAfterSec: 0 };
  }

  function recordFailure(ip, username) {
    ipUserStore.increment(`${ip}:${username}`, windowMs);
    if (username) userStore.increment(username, windowMs);
    ipStore.increment(ip, windowMs);
  }

  function recordSuccess(ip, username) {
    ipUserStore.delete(`${ip}:${username}`);
  }

  function resetAll() {
    ipUserStore.clear();
    userStore.clear();
    ipStore.clear();
  }

  return { checkBlocked, recordFailure, recordSuccess, resetAll };
}

module.exports = {
  getClientIp,
  createRateLimiter,
  createLoginBruteForceGuard
};
