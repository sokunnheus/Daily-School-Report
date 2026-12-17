'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { config, getTelegramPublicStatus } = require('../config');

function getSettingsFilePath() {
  return path.join(config.dataDir, 'settings.json');
}

class SettingsStore {
  constructor() {
    this.isLiveMode = false;
    this.reload();
  }

  reload() {
    const tgStatus = getTelegramPublicStatus();
    let desiredLive = config.telegram.defaultLiveMode;

    if (!config.isServerless) {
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

    // Never allow Live Mode unless Bot Token and Chat ID are configured on server
    this.isLiveMode = Boolean(desiredLive && tgStatus.readyForLive);
  }

  getState() {
    const tgStatus = getTelegramPublicStatus();
    return {
      isLiveMode: Boolean(this.isLiveMode && tgStatus.readyForLive),
      readyForLive: tgStatus.readyForLive
    };
  }

  setLiveMode(enabled) {
    const wantLive = Boolean(enabled);
    const tgStatus = getTelegramPublicStatus();
    if (wantLive && !tgStatus.readyForLive) {
      return {
        ok: false,
        error: 'Cannot enable Live Mode: TELEGRAM_BOT_TOKEN must be set in server .env / hosting environment.',
        errorKm: 'មិនអាចបើក Live Mode បានទេ៖ សូមកំណត់ TELEGRAM_BOT_TOKEN នៅលើ Server (.env) ជាមុនសិន!'
      };
    }

    this.isLiveMode = wantLive;
    if (!config.isServerless) {
      try {
        fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
        const filePath = getSettingsFilePath();
        const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
        fs.writeFileSync(
          tmpPath,
          JSON.stringify({ isLiveMode: this.isLiveMode, updatedAt: new Date().toISOString() }, null, 2),
          { encoding: 'utf8', mode: 0o600 }
        );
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
