#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { stdin: input, stdout: output } = require('node:process');

const { hashPassword, validatePasswordStrength } = require('../src/security/password');
const { validateUsername, cleanSingleLine } = require('../src/security/sanitize');

async function main() {
  const rl = readline.createInterface({ input, output });
  try {
    console.log('\n==============================================================');
    console.log(' 🔐 School Telegram Report System — Secure First-Time Setup');
    console.log('==============================================================\n');

    const envPath = path.resolve(process.cwd(), '.env');
    const dataDir = path.resolve(process.cwd(), 'data');
    const usersPath = path.join(dataDir, 'users.json');

    let username = '';
    while (true) {
      const raw = (await rl.question('Admin Username [admin]: ')).trim() || 'admin';
      const check = validateUsername(raw);
      if (check.valid) {
        username = check.username;
        break;
      }
      console.log(`  ❌ ${check.errorEn}`);
    }

    const displayNameRaw = (await rl.question('Admin Display Name [School Admin]: ')).trim() || 'School Admin';
    const displayName = cleanSingleLine(displayNameRaw, 80) || 'School Admin';

    let password = '';
    while (true) {
      const raw = await rl.question('Admin Password (min 10 chars, A-Z, a-z, 0-9): ');
      const check = validatePasswordStrength(raw);
      if (check.valid) {
        password = raw;
        break;
      }
      console.log(`  ❌ ${check.errorEn}`);
    }

    const botToken = (await rl.question('Telegram Bot Token from @BotFather (leave blank to add later): ')).trim();
    const chatId = (await rl.question('Telegram Group Chat ID e.g. -1001234567890 (leave blank to add later): ')).trim();

    const sessionSecret = crypto.randomBytes(48).toString('hex');
    const passwordHash = await hashPassword(password);
    const now = new Date().toISOString();

    const adminUser = {
      id: crypto.randomUUID(),
      username,
      displayName,
      role: 'admin',
      passwordHash,
      active: true,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null
    };

    // Preserve existing users if updating
    let existingUsers = [];
    if (fs.existsSync(usersPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(usersPath, 'utf8'));
        if (Array.isArray(parsed.users)) {
          existingUsers = parsed.users.filter((u) => u.username !== username);
        }
      } catch {
        existingUsers = [];
      }
    }

    const allUsers = [adminUser, ...existingUsers];
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      usersPath,
      JSON.stringify({ version: 1, users: allUsers }, null, 2),
      { encoding: 'utf8', mode: 0o600 }
    );

    const envLines = [
      'NODE_ENV=development',
      'PORT=4820',
      `SESSION_SECRET=${sessionSecret}`,
      'SESSION_TTL_HOURS=8',
      `TELEGRAM_BOT_TOKEN=${botToken}`,
      `TELEGRAM_CHAT_ID=${chatId}`,
      `TELEGRAM_LIVE_MODE=${botToken && chatId ? 'true' : 'false'}`,
      'TRUST_PROXY=1',
      `ADMIN_USERNAME=${username}`,
      `ADMIN_DISPLAY_NAME=${displayName}`,
      `ADMIN_PASSWORD_HASH=${passwordHash}`
    ];

    fs.writeFileSync(envPath, envLines.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });

    const usersBase64 = Buffer.from(JSON.stringify(allUsers), 'utf8').toString('base64');

    console.log('\n✅ Setup complete!');
    console.log(`   - Created/updated .env (kept private & gitignored)`);
    console.log(`   - Created/updated data/users.json with Admin "${username}"`);
    console.log('\n🚀 Start locally with: npm start');
    console.log('\n☁️  For Vercel / Render / Railway Environment Variables:');
    console.log(`   NODE_ENV=production`);
    console.log(`   SESSION_SECRET=${sessionSecret}`);
    console.log(`   TELEGRAM_BOT_TOKEN=<your_bot_token>`);
    console.log(`   TELEGRAM_CHAT_ID=<your_group_chat_id>`);
    console.log(`   TELEGRAM_LIVE_MODE=true`);
    console.log(`   USERS_JSON=${usersBase64}\n`);
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});
