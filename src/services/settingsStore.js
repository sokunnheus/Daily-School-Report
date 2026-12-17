'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { config, getTelegramPublicStatus } = require('../config');
const cloudStore = require('./cloudStore');

const BLOB_SETTINGS_PATH = 'school-report/settings.json';
const CLOUD_CACHE_TTL_MS = 3000;

function getSettingsFilePath() {
  return path.join(config.dataDir, 'settings.json');
}

class SettingsStore {
  constructor() {
    this.isLiveMode = false;
    this._cloudSyncedAt = 0;
    this._syncPromise = null;
    this.reload();
  }

  reload() {
    this._cloudSyncedAt = 0;
    this._syncPromise = null;
    const tgStatus = getTelegramPublicStatus();
    let desiredLive = config.telegram.defaultLiveMode;

    if (!cloudStore.isCloudEnabled() && !config.isServerless) {
      try {
        const filePath = getSettingsFilePath();
        if (fs.existsSync(filePath)) {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          if (typeof parsed.isLiveMode === 'boolean') {
            desiredLive = parsed.isLiveMode;
          }
        }
      } catch {
        // Fallback to env default
      }
    }

    this.isLiveMode = Boolean(desiredLive && tgStatus.readyForLive);
  }

  async ensureLoaded({ force = false, strict = false } = {}) {
    if (!cloudStore.isCloudEnabled()) return;

    const now = Date.now();
    if (!force && this._cloudSyncedAt > 0 && now - this._cloudSyncedAt < CLOUD_CACHE_TTL_MS) {
      return;
    }

    if (this._syncPromise && !strict) {
      return this._syncPromise;
    }

    const runSync = (async () => {
      try {
        const tgStatus = getTelegramPublicStatus();
        const stored = await cloudStore.readPrivateJson(BLOB_SETTINGS_PATH);
        if (stored && typeof stored.isLiveMode === 'boolean') {
          this.isLiveMode = Boolean(stored.isLiveMode && tgStatus.readyForLive);
        } else {
          this.isLiveMode = Boolean(config.telegram.defaultLiveMode && tgStatus.readyForLive);
        }
        this._cloudSyncedAt = Date.now();
      } catch (err) {
        console.error('[SETTINGS_STORE] Cloud sync failed:', err.message);
        if (strict) {
          throw err;
        }
      } finally {
        if (this._syncPromise === runSync) {
          this._syncPromise = null;
        }
      }
    })();

    this._syncPromise = runSync;
    return runSync;
  }

  getState() {
    const tgStatus = getTelegramPublicStatus();
    return {
      isLiveMode: Boolean(this.isLiveMode && tgStatus.readyForLive),
      readyForLive: tgStatus.readyForLive
    };
  }

  async setLiveMode(enabled) {
    await this.ensureLoaded({ force: true, strict: true });

    const wantLive = Boolean(enabled);
    const tgStatus = getTelegramPublicStatus();
    if (wantLive && !tgStatus.readyForLive) {
      return {
        ok: false,
        error: 'Cannot enable Live Mode: TELEGRAM_BOT_TOKEN must be set in server .env / hosting environment.',
        errorKm: 'មិនអាចបើក Live Mode បានទេ៖ សូមកំណត់ TELEGRAM_BOT_TOKEN នៅលើ Server (.env) ជាមុនសិន!'
      };
    }

    const prevLive = this.isLiveMode;
    this.isLiveMode = wantLive;
    const payload = { isLiveMode: this.isLiveMode, updatedAt: new Date().toISOString() };

    if (cloudStore.isCloudEnabled()) {
      try {
        await cloudStore.writePrivateJson(BLOB_SETTINGS_PATH, payload);
        this._cloudSyncedAt = Date.now();
      } catch (err) {
        this.isLiveMode = prevLive;
        throw err;
      }
    } else if (!config.isServerless) {
      try {
        fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
        const filePath = getSettingsFilePath();
        const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(tmpPath, filePath);
      } catch {
        // Non-fatal on read-only FS
      }
    }

    return { ok: true, isLiveMode: this.isLiveMode };
  }
}

const settingsStore = new SettingsStore();

module.exports = {
  settingsStore
};
