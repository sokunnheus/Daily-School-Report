'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const isProduction = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';
const isServerless = Boolean(
  process.env.VERCEL ||
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.READ_ONLY_FS === 'true'
);

function resolveSessionSecret() {
  const configured = (process.env.SESSION_SECRET || '').trim();
  if (configured.length >= 32) {
    return configured;
  }
  if (isProduction) {
    throw new Error(
      'FATAL SECURITY ERROR: SESSION_SECRET must be set to at least 32 characters in production. ' +
      'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
    );
  }
  const ephemeral = crypto.randomBytes(48).toString('hex');
  if (!isTest) {
    console.warn(
      '[SECURITY WARNING] SESSION_SECRET is missing or shorter than 32 chars. ' +
      'Using an ephemeral random secret for this development session. Run "npm run setup" to configure .env.'
    );
  }
  return ephemeral;
}

const sessionSecret = resolveSessionSecret();

function parsePositiveInt(value, fallback, min, max) {
  const n = Number.parseInt(String(value || ''), 10);
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return n;
}

function parseBool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

function maskToken(token) {
  if (!token) return null;
  if (token.length <= 8) return '••••••••';
  return `••••••••••••${token.slice(-4)}`;
}

function maskChatId(chatId) {
  if (!chatId) return null;
  const s = String(chatId);
  if (s.length <= 6) return '••••••';
  return `${s.slice(0, 4)}••••${s.slice(-3)}`;
}

const telegramBotToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const telegramChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();

function parseTrustProxy(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const s = String(raw).trim().toLowerCase();
  if (s === 'true') return true;
  if (s === 'false') return false;
  const n = Number.parseInt(s, 10);
  if (Number.isFinite(n) && n >= 0) return n;
  return raw;
}

const config = {
  isProduction,
  isTest,
  isServerless,
  port: parsePositiveInt(process.env.PORT, 4820, 1, 65535),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY, isProduction ? 1 : false),
  sessionSecret,
  sessionTtlSeconds: parsePositiveInt(process.env.SESSION_TTL_HOURS, 8, 1, 168) * 3600,
  dataDir: path.resolve(process.cwd(), process.env.DATA_DIR || 'data'),
  telegram: {
    botToken: telegramBotToken,
    chatId: telegramChatId,
    defaultLiveMode: parseBool(process.env.TELEGRAM_LIVE_MODE, false)
  },
  adminEnv: {
    username: (process.env.ADMIN_USERNAME || '').trim().toLowerCase(),
    displayName: (process.env.ADMIN_DISPLAY_NAME || 'School Admin').trim(),
    passwordHash: (process.env.ADMIN_PASSWORD_HASH || '').trim()
  },
  usersJsonEnv: (process.env.USERS_JSON || '').trim()
};

function getTelegramPublicStatus() {
  const token = config.telegram.botToken;
  const chatId = config.telegram.chatId;
  return {
    tokenConfigured: Boolean(token),
    tokenHint: maskToken(token),
    chatIdConfigured: Boolean(chatId),
    chatIdHint: maskChatId(chatId),
    readyForLive: Boolean(token)
  };
}

function redactSecrets(input) {
  let str = String(input || '');
  if (config.telegram.botToken) {
    str = str.split(config.telegram.botToken).join('[REDACTED_TOKEN]');
  }
  // Redact any Telegram Bot Token pattern: bot<digits>:<token>
  str = str.replace(/bot\d+:[A-Za-z0-9_-]{20,}/g, 'bot[REDACTED_TOKEN]');
  return str;
}

module.exports = {
  config,
  getTelegramPublicStatus,
  redactSecrets
};
