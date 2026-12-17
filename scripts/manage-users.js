#!/usr/bin/env node
'use strict';

const readline = require('node:readline/promises');
const { stdin: input, stdout: output } = require('node:process');
const { userStore } = require('../src/services/userStore');
const { groupStore } = require('../src/services/groupStore');

async function main() {
  await Promise.all([userStore.ensureLoaded(), groupStore.ensureLoaded()]);
  const cmd = (process.argv[2] || 'help').toLowerCase();

  if (cmd === 'list') {
    const users = userStore.listUsers();
    if (!users.length) {
      console.log('No users configured yet. Run "npm run setup" first.');
      return;
    }
    console.table(users.map((u) => ({
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      active: u.active,
      lastLoginAt: u.lastLoginAt || '-'
    })));
    return;
  }

  if (cmd === 'export-env') {
    if (!userStore.hasAnyUsers()) {
      console.error('No users found to export. Run "npm run setup" first.');
      process.exitCode = 1;
      return;
    }
    console.log('\nCopy and set these Environment Variables on Vercel / Render / Railway:\n');
    console.log(`USERS_JSON=${userStore.exportBase64ForEnv()}`);
    if (groupStore.groups && groupStore.groups.length > 0) {
      const groupsBase64 = Buffer.from(JSON.stringify(groupStore.groups), 'utf8').toString('base64');
      console.log(`TELEGRAM_GROUPS_JSON=${groupsBase64}`);
    }
    console.log('');
    return;
  }

  if (cmd === 'add') {
    const rl = readline.createInterface({ input, output });
    try {
      const username = (await rl.question('Username (e.g. teacher.sokha): ')).trim();
      const displayName = (await rl.question('Display Name (e.g. អ្នកគ្រូ សុខា): ')).trim();
      const roleInput = ((await rl.question('Role (teacher/admin) [teacher]: ')).trim().toLowerCase()) || 'teacher';
      const role = roleInput === 'admin' ? 'admin' : 'teacher';
      const password = await rl.question('Password (min 10 chars, A-Z, a-z, 0-9): ');

      const res = await userStore.createUser({ username, displayName, role, password });
      if (!res.ok) {
        console.error(`❌ ${res.error}`);
        process.exitCode = 1;
        return;
      }
      console.log(`✅ Created ${res.user.role} account "@${res.user.username}".`);
      console.log('Tip: Run "npm run manage-users export-env" if deploying to Vercel.');
    } finally {
      rl.close();
    }
    return;
  }

  if (cmd === 'reset-pw') {
    const username = (process.argv[3] || '').trim().toLowerCase();
    if (!username) {
      console.error('Usage: npm run manage-users reset-pw <username>');
      process.exitCode = 1;
      return;
    }
    const target = userStore.findByUsername(username);
    if (!target) {
      console.error(`User "${username}" not found.`);
      process.exitCode = 1;
      return;
    }
    const rl = readline.createInterface({ input, output });
    try {
      const password = await rl.question(`New password for @${username} (min 10 chars, A-Z, a-z, 0-9): `);
      const res = await userStore.updateUser(target.id, { password }, null);
      if (!res.ok) {
        console.error(`❌ ${res.error}`);
        process.exitCode = 1;
        return;
      }
      console.log(`✅ Password reset for @${username}. Existing sessions for this account are now invalid.`);
    } finally {
      rl.close();
    }
    return;
  }

  console.log('Usage:');
  console.log('  npm run manage-users list                List all accounts');
  console.log('  npm run manage-users add                 Add a new Teacher or Admin');
  console.log('  npm run manage-users reset-pw <username> Reset a user password');
  console.log('  npm run manage-users export-env          Export Base64 USERS_JSON for Vercel');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
