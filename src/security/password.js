'use strict';

const crypto = require('node:crypto');

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const SALT_LEN = 16;

// Precomputed valid-format dummy hash so failed username lookups spend identical CPU time
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_KEY = '00'.repeat(KEY_LEN);
const DUMMY_HASH = `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${DUMMY_SALT}$${DUMMY_KEY}`;

const COMMON_WEAK_PASSWORDS = new Set([
  'password123',
  'password1234',
  'admin12345',
  'admin123456',
  'qwerty1234',
  'welcome123',
  'school1234',
  'teacher123',
  '1234567890',
  'abc1234567',
  'letmein123'
]);

function deriveKey(password, saltBuffer, N, r, p, keyLen) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      saltBuffer,
      keyLen,
      { N, r, p, maxmem: 64 * 1024 * 1024 },
      (err, derivedKey) => {
        if (err) return reject(err);
        resolve(derivedKey);
      }
    );
  });
}

async function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Password must be a non-empty string');
  }
  const salt = crypto.randomBytes(SALT_LEN);
  const derived = await deriveKey(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P, KEY_LEN);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    await dummyVerifyPassword('invalid');
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    await dummyVerifyPassword(password);
    return false;
  }

  const N = Number.parseInt(parts[1], 10);
  const r = Number.parseInt(parts[2], 10);
  const p = Number.parseInt(parts[3], 10);
  const saltHex = parts[4];
  const keyHex = parts[5];

  if (
    !Number.isInteger(N) || N < 1024 || N > 65536 ||
    !Number.isInteger(r) || r < 1 || r > 32 ||
    !Number.isInteger(p) || p < 1 || p > 16 ||
    !/^[0-9a-f]+$/i.test(saltHex) ||
    !/^[0-9a-f]+$/i.test(keyHex) ||
    keyHex.length % 2 !== 0
  ) {
    await dummyVerifyPassword(password);
    return false;
  }

  const saltBuf = Buffer.from(saltHex, 'hex');
  const expectedKey = Buffer.from(keyHex, 'hex');

  try {
    const actualKey = await deriveKey(password, saltBuf, N, r, p, expectedKey.length);
    if (actualKey.length !== expectedKey.length) return false;
    return crypto.timingSafeEqual(actualKey, expectedKey);
  } catch {
    return false;
  }
}

async function dummyVerifyPassword(password) {
  const saltBuf = Buffer.from(DUMMY_SALT, 'hex');
  try {
    await deriveKey(String(password || ''), saltBuf, SCRYPT_N, SCRYPT_R, SCRYPT_P, KEY_LEN);
  } catch {
    // Ignore
  }
  return false;
}

function computePasswordVersion(storedHash, active) {
  return crypto
    .createHash('sha256')
    .update(`${String(storedHash || '')}:${active ? '1' : '0'}`)
    .digest('hex')
    .slice(0, 16);
}

function validatePasswordStrength(password) {
  if (typeof password !== 'string') {
    return {
      valid: false,
      errorKm: 'ពាក្យសម្ងាត់មិនត្រឹមត្រូវ។',
      errorEn: 'Invalid password format.'
    };
  }
  if (password.length < 10 || password.length > 128) {
    return {
      valid: false,
      errorKm: 'ពាក្យសម្ងាត់ត្រូវមានចាប់ពី ១០ ដល់ ១២៨ តួអក្សរ។',
      errorEn: 'Password must be between 10 and 128 characters.'
    };
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      errorKm: 'ពាក្យសម្ងាត់ត្រូវមានអក្សរធំ (A-Z), អក្សរតូច (a-z) និងលេខ (0-9) យ៉ាងតិច ១ តួ។',
      errorEn: 'Password must include uppercase (A-Z), lowercase (a-z), and numeric (0-9) characters.'
    };
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return {
      valid: false,
      errorKm: 'ពាក្យសម្ងាត់នេះងាយស្រួលទាយពេក សូមជ្រើសរើសពាក្យសម្ងាត់ខ្លាំងជាងនេះ។',
      errorEn: 'This password is too common. Please choose a stronger password.'
    };
  }
  return { valid: true };
}

module.exports = {
  DUMMY_HASH,
  hashPassword,
  verifyPassword,
  dummyVerifyPassword,
  computePasswordVersion,
  validatePasswordStrength
};
