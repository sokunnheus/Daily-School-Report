'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { config } = require('../config');
const cloudStore = require('./cloudStore');
const {
  hashPassword,
  verifyPassword,
  validatePasswordStrength
} = require('../security/password');
const {
  validateUsername,
  cleanSingleLine
} = require('../security/sanitize');

const ALLOWED_ROLES = new Set(['admin', 'teacher']);
const BLOB_USERS_PATH = 'school-report/users.json';
const CLOUD_CACHE_TTL_MS = 3000;

function getUsersFilePath() {
  return path.join(config.dataDir, 'users.json');
}

function parseUsersJsonEnv(raw) {
  if (!raw) return [];
  let text = raw.trim();
  if (!text.startsWith('[') && !text.startsWith('{')) {
    try {
      text = Buffer.from(text, 'base64').toString('utf8').trim();
    } catch {
      return [];
    }
  }
  try {
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.users) ? parsed.users : []);
    return arr
      .filter((u) => u && typeof u.username === 'string' && typeof u.passwordHash === 'string')
      .map((u) => ({
        id: typeof u.id === 'string' && u.id ? u.id : crypto.randomUUID(),
        username: u.username.trim().toLowerCase(),
        displayName: cleanSingleLine(u.displayName || u.username, 80) || u.username,
        role: ALLOWED_ROLES.has(u.role) ? u.role : 'teacher',
        passwordHash: u.passwordHash.trim(),
        active: u.active !== false,
        createdAt: u.createdAt || new Date().toISOString(),
        updatedAt: u.updatedAt || new Date().toISOString(),
        lastLoginAt: u.lastLoginAt || null
      }));
  } catch (err) {
    console.error('[USER_STORE] Failed to parse USERS_JSON env:', err.message);
    return [];
  }
}

function buildEnvUsers() {
  const fromJson = parseUsersJsonEnv(config.usersJsonEnv);
  if (fromJson.length > 0) {
    return fromJson;
  }
  if (config.adminEnv.username && config.adminEnv.passwordHash) {
    return [
      {
        id: 'env-admin',
        username: config.adminEnv.username,
        displayName: cleanSingleLine(config.adminEnv.displayName, 80) || 'School Admin',
        role: 'admin',
        passwordHash: config.adminEnv.passwordHash,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastLoginAt: null
      }
    ];
  }
  return [];
}

class UserStore {
  constructor() {
    this.users = [];
    this.writable = !config.isServerless;
    this.source = 'none';
    this._cloudSyncedAt = 0;
    this._syncPromise = null;
    this.reload();
  }

  reload() {
    this._cloudSyncedAt = 0;
    this._syncPromise = null;

    if (cloudStore.isCloudEnabled()) {
      // Seed in-memory fallback immediately from env until async cloud load finishes
      this.users = buildEnvUsers();
      this.writable = true;
      this.source = 'vercel-blob';
      return;
    }

    const filePath = getUsersFilePath();

    // If writable and users.json exists, prefer file store
    if (!config.isServerless && fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed.users) ? parsed.users : [];
        this.users = list.filter((u) => u && u.id && u.username && u.passwordHash);
        this.writable = true;
        this.source = 'file';
        return;
      } catch (err) {
        console.error('[USER_STORE] Failed to read users.json:', err.message);
      }
    }

    // Load from environment variables (ideal for read-only serverless or first-run bootstrap)
    const envUsers = buildEnvUsers();
    if (envUsers.length > 0) {
      this.users = envUsers;
      this.source = 'env';
      if (!config.isServerless && !config.usersJsonEnv) {
        try {
          this.saveToDisk();
          this.source = 'file';
          this.writable = true;
        } catch {
          this.writable = false;
        }
      } else {
        this.writable = !config.isServerless && !config.usersJsonEnv;
      }
      return;
    }

    this.users = [];
    this.writable = !config.isServerless;
    this.source = 'empty';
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
        const stored = await cloudStore.readPrivateJson(BLOB_USERS_PATH);
        if (stored && Array.isArray(stored.users)) {
          this.users = stored.users.filter((u) => u && u.id && u.username && u.passwordHash);
          this.writable = true;
          this.source = 'vercel-blob';
          this._cloudSyncedAt = Date.now();
          return;
        }

        // First boot with Private Blob: seed from USERS_JSON / ADMIN_PASSWORD_HASH env vars!
        const seedUsers = buildEnvUsers();
        this.users = seedUsers;
        this.writable = true;
        this.source = 'vercel-blob';
        if (seedUsers.length > 0) {
          await cloudStore.writePrivateJson(BLOB_USERS_PATH, { version: 1, users: this.users });
        }
        this._cloudSyncedAt = Date.now();
      } catch (err) {
        console.error('[USER_STORE] Cloud sync failed:', err.message);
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
    if (!this.writable) {
      throw new Error('User store is read-only in this hosting environment. Update USERS_JSON environment variable instead.');
    }
    const filePath = getUsersFilePath();
    const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
    const payload = JSON.stringify({ version: 1, users: this.users }, null, 2);
    fs.writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  }

  async persist() {
    if (cloudStore.isCloudEnabled()) {
      await cloudStore.writePrivateJson(BLOB_USERS_PATH, { version: 1, users: this.users });
      this.source = 'vercel-blob';
      this.writable = true;
      this._cloudSyncedAt = Date.now();
      return;
    }
    this.saveToDisk();
    this.source = 'file';
  }

  isWritable() {
    return cloudStore.isCloudEnabled() || this.writable;
  }

  getSource() {
    return cloudStore.isCloudEnabled() ? 'vercel-blob' : this.source;
  }

  hasAnyUsers() {
    return this.users.length > 0;
  }

  toPublicUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      active: Boolean(user.active),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt || null
    };
  }

  listUsers() {
    return this.users.map((u) => this.toPublicUser(u));
  }

  findById(id) {
    if (typeof id !== 'string') return null;
    return this.users.find((u) => u.id === id) || null;
  }

  findByUsername(username) {
    if (typeof username !== 'string') return null;
    const normalized = username.trim().toLowerCase();
    return this.users.find((u) => u.username === normalized) || null;
  }

  countActiveAdmins(excludeId = null) {
    return this.users.filter((u) => u.role === 'admin' && u.active && u.id !== excludeId).length;
  }

  async createUser({ username, displayName, role = 'teacher', password, active = true }) {
    await this.ensureLoaded({ force: true, strict: true });

    if (!this.isWritable()) {
      return {
        ok: false,
        status: 400,
        error: 'Storage is read-only (serverless mode). Generate USERS_JSON with "npm run manage-users".'
      };
    }

    const uCheck = validateUsername(username);
    if (!uCheck.valid) {
      return { ok: false, status: 400, error: uCheck.errorEn, errorKm: uCheck.errorKm };
    }

    if (!ALLOWED_ROLES.has(role)) {
      return { ok: false, status: 400, error: 'Role must be admin or teacher.' };
    }

    if (this.findByUsername(uCheck.username)) {
      return {
        ok: false,
        status: 409,
        error: 'Username already exists.',
        errorKm: 'ឈ្មោះអ្នកប្រើនេះមានរួចហើយ។'
      };
    }

    const pCheck = validatePasswordStrength(password);
    if (!pCheck.valid) {
      return { ok: false, status: 400, error: pCheck.errorEn, errorKm: pCheck.errorKm };
    }

    const cleanDisplay = cleanSingleLine(displayName || uCheck.username, 80);
    if (!cleanDisplay) {
      return { ok: false, status: 400, error: 'Display name is required.' };
    }

    const passwordHash = await hashPassword(password);
    const now = new Date().toISOString();
    const user = {
      id: crypto.randomUUID(),
      username: uCheck.username,
      displayName: cleanDisplay,
      role,
      passwordHash,
      active: Boolean(active),
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null
    };

    this.users.push(user);
    try {
      await this.persist();
    } catch (err) {
      this.users = this.users.filter((u) => u.id !== user.id);
      throw err;
    }
    return { ok: true, user: this.toPublicUser(user) };
  }

  async updateUser(id, updates, actingAdminId) {
    await this.ensureLoaded({ force: true, strict: true });

    if (!this.isWritable()) {
      return {
        ok: false,
        status: 400,
        error: 'Storage is read-only (serverless mode). Update USERS_JSON environment variable.'
      };
    }

    const user = this.findById(id);
    if (!user) {
      return { ok: false, status: 404, error: 'User not found.' };
    }

    const nextRole = updates.role !== undefined ? updates.role : user.role;
    const nextActive = updates.active !== undefined ? Boolean(updates.active) : user.active;

    if (!ALLOWED_ROLES.has(nextRole)) {
      return { ok: false, status: 400, error: 'Invalid role.' };
    }

    if (user.id === actingAdminId && (!nextActive || nextRole !== 'admin')) {
      return {
        ok: false,
        status: 400,
        error: 'You cannot disable or demote your own admin account.',
        errorKm: 'អ្នកមិនអាចបិទ ឬបន្ទាបសិទ្ធិគណនី Admin របស់ខ្លួនឯងបានទេ។'
      };
    }

    if (user.role === 'admin' && user.active && (nextRole !== 'admin' || !nextActive)) {
      if (this.countActiveAdmins(user.id) < 1) {
        return {
          ok: false,
          status: 400,
          error: 'At least one active Admin account must remain.',
          errorKm: 'ត្រូវតែមានគណនី Admin សកម្មយ៉ាងតិច ១ នៅក្នុងប្រព័ន្ធ។'
        };
      }
    }

    const snapshot = Object.assign({}, user);

    if (updates.displayName !== undefined) {
      const cleanDisplay = cleanSingleLine(updates.displayName, 80);
      if (!cleanDisplay) {
        return { ok: false, status: 400, error: 'Display name cannot be empty.' };
      }
      user.displayName = cleanDisplay;
    }

    if (updates.password !== undefined && updates.password !== '') {
      const pCheck = validatePasswordStrength(updates.password);
      if (!pCheck.valid) {
        return { ok: false, status: 400, error: pCheck.errorEn, errorKm: pCheck.errorKm };
      }
      user.passwordHash = await hashPassword(updates.password);
    }

    user.role = nextRole;
    user.active = nextActive;
    user.updatedAt = new Date().toISOString();

    try {
      await this.persist();
    } catch (err) {
      Object.assign(user, snapshot);
      throw err;
    }
    return { ok: true, user: this.toPublicUser(user) };
  }

  async changeOwnPassword(id, currentPassword, newPassword) {
    await this.ensureLoaded({ force: true, strict: true });

    if (!this.isWritable()) {
      return {
        ok: false,
        status: 400,
        error: 'Password changes require writable storage or updating USERS_JSON in hosting settings.',
        errorKm: 'Serverless នេះមិនអាចសរសេរឯកសារបានទេ សូមប្តូរពាក្យសម្ងាត់តាម USERS_JSON នៅលើ Hosting។'
      };
    }

    const user = this.findById(id);
    if (!user || !user.active) {
      return { ok: false, status: 404, error: 'User not found.' };
    }

    const currentValid = await verifyPassword(currentPassword, user.passwordHash);
    if (!currentValid) {
      return {
        ok: false,
        status: 400,
        error: 'Current password is incorrect.',
        errorKm: 'ពាក្យសម្ងាត់បច្ចុប្បន្នមិនត្រឹមត្រូវទេ។'
      };
    }

    const pCheck = validatePasswordStrength(newPassword);
    if (!pCheck.valid) {
      return { ok: false, status: 400, error: pCheck.errorEn, errorKm: pCheck.errorKm };
    }

    if (currentPassword === newPassword) {
      return {
        ok: false,
        status: 400,
        error: 'New password must be different from your current password.',
        errorKm: 'ពាក្យសម្ងាត់ថ្មីត្រូវតែខុសពីពាក្យសម្ងាត់ចាស់។'
      };
    }

    const prevHash = user.passwordHash;
    const prevUpdated = user.updatedAt;
    user.passwordHash = await hashPassword(newPassword);
    user.updatedAt = new Date().toISOString();
    try {
      await this.persist();
    } catch (err) {
      user.passwordHash = prevHash;
      user.updatedAt = prevUpdated;
      throw err;
    }
    return { ok: true, user };
  }

  async deleteUser(id, actingAdminId) {
    await this.ensureLoaded({ force: true, strict: true });

    if (!this.isWritable()) {
      return {
        ok: false,
        status: 400,
        error: 'Storage is read-only (serverless mode).'
      };
    }

    const idx = this.users.findIndex((u) => u.id === id);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'User not found.' };
    }

    const target = this.users[idx];
    if (target.id === actingAdminId) {
      return {
        ok: false,
        status: 400,
        error: 'You cannot delete your own account.',
        errorKm: 'អ្នកមិនអាចលុបគណនីរបស់ខ្លួនឯងបានទេ។'
      };
    }

    if (target.role === 'admin' && target.active && this.countActiveAdmins(target.id) < 1) {
      return {
        ok: false,
        status: 400,
        error: 'Cannot delete the last active Admin account.',
        errorKm: 'មិនអាចលុបគណនី Admin ចុងក្រោយបានទេ។'
      };
    }

    this.users.splice(idx, 1);
    try {
      await this.persist();
    } catch (err) {
      this.users.splice(idx, 0, target);
      throw err;
    }
    return { ok: true, deletedUsername: target.username };
  }

  async recordLoginTimestamp(id) {
    const user = this.findById(id);
    if (!user) return;
    user.lastLoginAt = new Date().toISOString();
    if (this.isWritable() && (cloudStore.isCloudEnabled() || this.source === 'file')) {
      try {
        await this.persist();
      } catch {
        // Non-fatal
      }
    }
  }

  exportBase64ForEnv() {
    return Buffer.from(JSON.stringify(this.users), 'utf8').toString('base64');
  }
}

const userStore = new UserStore();

module.exports = {
  userStore,
  UserStore
};
