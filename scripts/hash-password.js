#!/usr/bin/env node
'use strict';

const readline = require('node:readline/promises');
const { stdin: input, stdout: output } = require('node:process');
const { hashPassword, validatePasswordStrength } = require('../src/security/password');

async function main() {
  const rl = readline.createInterface({ input, output });
  try {
    const pw = await rl.question('Enter password to hash (min 10 chars, A-Z, a-z, 0-9): ');
    const check = validatePasswordStrength(pw);
    if (!check.valid) {
      console.error(`❌ ${check.errorEn}`);
      process.exitCode = 1;
      return;
    }
    const hash = await hashPassword(pw);
    console.log('\nGenerated scrypt password hash (safe for ADMIN_PASSWORD_HASH / USERS_JSON):');
    console.log(hash + '\n');
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
