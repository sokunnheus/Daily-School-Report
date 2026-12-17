'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { config } = require('../config');
const cloudStore = require('./cloudStore');
const { cleanSingleLine } = require('../security/sanitize');

const TELEGRAM_GROUP_ID_REGEX = /^-\d{5,20}$/;
const MAX_GROUPS_TOTAL = 100;
const BLOB_GROUPS_PATH = 'school-report/groups.json';
const CLOUD_CACHE_TTL_MS = 3000;

function getGroupsFilePath() {
  return path.join(config.dataDir, 'groups.json');
}

function validateTelegramGroupId(raw) {
  if (typeof raw !== 'string') {
    return {
      valid: false,
      error: 'Group Chat ID must be a string.',
      errorKm: 'Group Chat ID មិនត្រឹមត្រូវទេ។'
    };
  }
  const chatId = raw.trim();
  if (!TELEGRAM_GROUP_ID_REGEX.test(chatId)) {
    return {
      valid: false,
      chatId,
      error: 'Group Chat ID must be a valid Telegram numeric Group ID starting with "-" (e.g. -1001234567890).',
      errorKm: 'Group Chat ID ត្រូវតែជាលេខក្រុម Telegram ដែលចាប់ផ្តើមដោយសញ្ញា "-" (ឧ. -1001234567890)។'
    };
  }
  return { valid: true, chatId };
}

function maskChatId(chatId) {
  const s = String(chatId || '');
  if (s.length <= 7) return '••••••';
  return `${s.slice(0, 4)}••••${s.slice(-3)}`;
}

function parseEnvExtraGroups() {
  const raw = (process.env.TELEGRAM_GROUPS_JSON || '').trim();
  if (!raw) return [];
  let text = raw;
  if (!text.startsWith('[') && !text.startsWith('{')) {
    try {
      text = Buffer.from(raw, 'base64').toString('utf8').trim();
    } catch {
      return [];
    }
  }
  try {
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.groups) ? parsed.groups : []);
    return arr
      .filter((g) => g && typeof g.name === 'string' && typeof g.chatId === 'string' && TELEGRAM_GROUP_ID_REGEX.test(g.chatId.trim()))
      .map((g) => ({
        id: typeof g.id === 'string' && g.id ? g.id : `env_${crypto.randomBytes(4).toString('hex')}`,
        name: cleanSingleLine(g.name, 80) || 'Telegram Group',
        chatId: g.chatId.trim(),
        shared: true,
        createdBy: 'system',
        createdAt: g.createdAt || new Date().toISOString()
      }));
  } catch {
    return [];
  }
}

class GroupStore {
  constructor() {
    this.groups = [];
    this.writable = !config.isServerless;
    this._cloudSyncedAt = 0;
    this._syncPromise = null;
    this.reload();
  }

  reload() {
    this._cloudSyncedAt = 0;
    this._syncPromise = null;

    if (cloudStore.isCloudEnabled()) {
      this.groups = parseEnvExtraGroups();
      this.writable = true;
      return;
    }

    const filePath = getGroupsFilePath();
    if (!config.isServerless && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const list = Array.isArray(parsed.groups) ? parsed.groups : [];
        this.groups = list.filter((g) => g && g.id && g.name && TELEGRAM_GROUP_ID_REGEX.test(String(g.chatId || '')));
        this.writable = true;
        return;
      } catch (err) {
        console.error('[GROUP_STORE] Failed to load groups.json:', err.message);
      }
    }

    this.groups = parseEnvExtraGroups();
    this.writable = !config.isServerless;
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
        const stored = await cloudStore.readPrivateJson(BLOB_GROUPS_PATH);
        if (stored && Array.isArray(stored.groups)) {
          this.groups = stored.groups.filter((g) => g && g.id && g.name && TELEGRAM_GROUP_ID_REGEX.test(String(g.chatId || '')));
          this.writable = true;
          this._cloudSyncedAt = Date.now();
          return;
        }
        const seedGroups = parseEnvExtraGroups();
        this.groups = seedGroups;
        this.writable = true;
        if (seedGroups.length > 0) {
          await cloudStore.writePrivateJson(BLOB_GROUPS_PATH, { version: 1, groups: this.groups });
        }
        this._cloudSyncedAt = Date.now();
      } catch (err) {
        console.error('[GROUP_STORE] Cloud sync failed:', err.message);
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

  saveToDisk() {
    if (!this.writable) return false;
    const filePath = getGroupsFilePath();
    const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      tmpPath,
      JSON.stringify({ version: 1, groups: this.groups }, null, 2),
      { encoding: 'utf8', mode: 0o600 }
    );
    fs.renameSync(tmpPath, filePath);
    return true;
  }

  async persist() {
    if (cloudStore.isCloudEnabled()) {
      await cloudStore.writePrivateJson(BLOB_GROUPS_PATH, { version: 1, groups: this.groups });
      this._cloudSyncedAt = Date.now();
      return true;
    }
    return this.saveToDisk();
  }

  isWritable() {
    return cloudStore.isCloudEnabled() || this.writable;
  }

  listForUser(user) {
    const result = [];

    if (config.telegram.chatId) {
      result.push({
        id: 'default',
        name: 'ក្រុមគោល (Default Group)',
        chatIdHint: maskChatId(config.telegram.chatId),
        isDefault: true,
        shared: true,
        canDelete: false
      });
    }

    const writable = this.isWritable();
    for (const g of this.groups) {
      const isOwner = user && g.createdBy === user.id;
      const isAdmin = user && user.role === 'admin';
      if (!g.shared && !isOwner && !isAdmin) continue;

      result.push({
        id: g.id,
        name: g.name,
        chatIdHint: maskChatId(g.chatId),
        isDefault: false,
        shared: Boolean(g.shared),
        createdByName: g.createdByName || null,
        canDelete: Boolean(writable && (isAdmin || isOwner))
      });
    }

    return result;
  }

  async addGroup({ name, chatId, shared }, user) {
    await this.ensureLoaded({ force: true, strict: true });

    const cleanName = cleanSingleLine(name, 80);
    if (!cleanName) {
      return {
        ok: false,
        status: 400,
        error: 'Group name is required.',
        errorKm: 'សូមបញ្ចូលឈ្មោះក្រុម Telegram!'
      };
    }

    const idCheck = validateTelegramGroupId(chatId);
    if (!idCheck.valid) {
      return {
        ok: false,
        status: 400,
        error: idCheck.error,
        errorKm: idCheck.errorKm
      };
    }

    if (this.groups.length >= MAX_GROUPS_TOTAL) {
      return {
        ok: false,
        status: 400,
        error: `Maximum group limit (${MAX_GROUPS_TOTAL}) reached.`,
        errorKm: `ចំនួនក្រុមពេញកម្រិតអតិបរមា (${MAX_GROUPS_TOTAL}) ហើយ។`
      };
    }

    const isAdmin = user && user.role === 'admin';
    const isShared = Boolean(isAdmin && shared !== false);

    if (config.telegram.chatId && idCheck.chatId === config.telegram.chatId) {
      return {
        ok: false,
        status: 409,
        error: 'This Chat ID is already configured as the Default Group.',
        errorKm: 'Chat ID នេះមានស្រាប់ជាក្រុមគោល (Default Group) រួចហើយ!'
      };
    }

    const dup = this.groups.find((g) => g.chatId === idCheck.chatId && (g.shared || g.createdBy === user.id));
    if (dup) {
      return {
        ok: false,
        status: 409,
        error: `This Group ID already exists ("${dup.name}").`,
        errorKm: `Group ID នេះមានរួចហើយ ("${dup.name}")!`
      };
    }

    const group = {
      id: `grp_${crypto.randomBytes(6).toString('hex')}`,
      name: cleanName,
      chatId: idCheck.chatId,
      shared: isShared,
      createdBy: user.id,
      createdByName: user.displayName || user.username,
      createdAt: new Date().toISOString()
    };

    if (!this.isWritable()) {
      return {
        ok: true,
        persisted: false,
        group: {
          id: group.id,
          name: group.name,
          chatId: group.chatId,
          chatIdHint: maskChatId(group.chatId),
          isDefault: false,
          shared: false,
          canDelete: true
        }
      };
    }

    this.groups.push(group);
    try {
      await this.persist();
    } catch (err) {
      this.groups = this.groups.filter((g) => g.id !== group.id);
      throw err;
    }

    return {
      ok: true,
      persisted: true,
      group: {
        id: group.id,
        name: group.name,
        chatIdHint: maskChatId(group.chatId),
        isDefault: false,
        shared: group.shared,
        createdByName: group.createdByName,
        canDelete: true
      }
    };
  }

  async deleteGroup(groupId, user) {
    await this.ensureLoaded({ force: true, strict: true });

    if (!this.isWritable()) {
      return { ok: false, status: 400, error: 'Server group storage is read-only.' };
    }
    const idx = this.groups.findIndex((g) => g.id === groupId);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'Group not found.', errorKm: 'រកមិនឃើញក្រុមនេះទេ។' };
    }

    const target = this.groups[idx];
    const isAdmin = user && user.role === 'admin';
    const isOwner = user && target.createdBy === user.id;

    if (!isAdmin && !isOwner) {
      return {
        ok: false,
        status: 403,
        error: 'You do not have permission to delete this group.',
        errorKm: 'អ្នកមិនមានសិទ្ធិលុបក្រុមនេះទេ (ក្រុមរួមរបស់សាលាអាចលុបបានតែ Admin)។'
      };
    }

    this.groups.splice(idx, 1);
    try {
      await this.persist();
    } catch (err) {
      this.groups.splice(idx, 0, target);
      throw err;
    }
    return { ok: true, deletedName: target.name };
  }

  resolveTargets({ targetGroupIds, customTargets }, user) {
    const resolved = [];
    const seenChatIds = new Set();

    const ids = Array.isArray(targetGroupIds) ? targetGroupIds : [];
    for (const rawId of ids) {
      const gid = typeof rawId === 'string' ? rawId.trim() : '';
      if (!gid) continue;

      if (gid === 'default') {
        if (config.telegram.chatId && !seenChatIds.has(config.telegram.chatId)) {
          seenChatIds.add(config.telegram.chatId);
          resolved.push({
            id: 'default',
            name: 'ក្រុមគោល (Default Group)',
            chatId: config.telegram.chatId
          });
        }
        continue;
      }

      const found = this.groups.find((g) => g.id === gid);
      if (!found) continue;
      const isOwner = user && found.createdBy === user.id;
      const isAdmin = user && user.role === 'admin';
      if (!found.shared && !isOwner && !isAdmin) continue;

      if (!seenChatIds.has(found.chatId)) {
        seenChatIds.add(found.chatId);
        resolved.push({
          id: found.id,
          name: found.name,
          chatId: found.chatId
        });
      }
    }

    const extras = Array.isArray(customTargets) ? customTargets : [];
    for (const item of extras) {
      if (!item || typeof item !== 'object') continue;
      const check = validateTelegramGroupId(item.chatId);
      if (!check.valid) {
        return { ok: false, error: check.error, errorKm: check.errorKm };
      }
      if (!seenChatIds.has(check.chatId)) {
        seenChatIds.add(check.chatId);
        resolved.push({
          id: `custom_${resolved.length + 1}`,
          name: cleanSingleLine(item.name, 80) || maskChatId(check.chatId),
          chatId: check.chatId
        });
      }
    }

    if (resolved.length === 0 && ids.length === 0 && extras.length === 0 && config.telegram.chatId) {
      resolved.push({
        id: 'default',
        name: 'ក្រុមគោល (Default Group)',
        chatId: config.telegram.chatId
      });
    }

    if (resolved.length === 0) {
      return {
        ok: false,
        error: 'Please select at least one Telegram Group.',
        errorKm: 'សូមជ្រើសរើសក្រុម Telegram យ៉ាងតិច ១ ជាមុនសិន!'
      };
    }

    if (resolved.length > 10) {
      return {
        ok: false,
        error: 'You can send to at most 10 Telegram Groups per submission.',
        errorKm: 'អាចផ្ញើម្តងបានច្រើនបំផុត ១០ ក្រុម Telegram ប៉ុណ្ណោះ!'
      };
    }

    return { ok: true, targets: resolved };
  }
}

const groupStore = new GroupStore();

module.exports = {
  groupStore,
  validateTelegramGroupId,
  maskChatId
};
