'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'school-tg-func-test-'));
const MOCK_TOKEN = '777777777:AAH_MOCK_TELEGRAM_BOT_TOKEN_9876543210';
const DEFAULT_CHAT_ID = '-1001840415124';
const MIGRATING_OLD_ID = '-5396685346';
const MIGRATED_NEW_ID = '-1005396685346';
const MISSING_BOT_GROUP_ID = '-1009999999999';

let mockTgServer;
let mockTgRequests = [];
let appServer;
let baseUrl;

function extractCookies(res) {
  const jar = {};
  const setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [];
  for (const header of setCookies) {
    const first = header.split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0) jar[first.slice(0, idx).trim()] = first.slice(idx + 1).trim();
  }
  return jar;
}

function cookieStr(jar) {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
}

async function login(username, password) {
  const loginRes = await fetch(`${baseUrl}/login`, { redirect: 'manual' });
  const jar = extractCookies(loginRes);
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieStr(jar),
      'X-CSRF-Token': jar.tg_csrf_token
    },
    body: JSON.stringify({ username, password })
  });
  Object.assign(jar, extractCookies(res));
  return { res, body: await res.json(), jar };
}

test.before(async () => {
  // Start realistic Mock Telegram Bot API HTTP Server
  mockTgServer = http.createServer((req, res) => {
    let rawBody = '';
    req.on('data', (chunk) => { rawBody += chunk; });
    req.on('end', () => {
      const parsedBody = rawBody ? JSON.parse(rawBody) : null;
      mockTgRequests.push({ method: req.method, url: req.url, body: parsedBody });
      res.setHeader('Content-Type', 'application/json');

      // Enforce Telegram's strict literal colon requirement (reject %3A!)
      const expectedPrefix = `/bot${MOCK_TOKEN}/`;
      if (!req.url.startsWith(expectedPrefix)) {
        res.statusCode = 404;
        return res.end(JSON.stringify({ ok: false, error_code: 404, description: 'Not Found' }));
      }

      const apiMethod = req.url.slice(expectedPrefix.length);
      if (apiMethod === 'getMe') {
        return res.end(JSON.stringify({
          ok: true,
          result: { id: 777777777, is_bot: true, first_name: 'School Report Bot', username: 'school_report_bot' }
        }));
      }

      if (apiMethod === 'sendMessage') {
        const chatId = String(parsedBody.chat_id || '');
        if (chatId === MIGRATING_OLD_ID) {
          res.statusCode = 400;
          return res.end(JSON.stringify({
            ok: false,
            error_code: 400,
            description: 'Bad Request: group chat was upgraded to a supergroup chat',
            parameters: { migrate_to_chat_id: Number(MIGRATED_NEW_ID) }
          }));
        }
        if (chatId === MISSING_BOT_GROUP_ID) {
          res.statusCode = 400;
          return res.end(JSON.stringify({
            ok: false,
            error_code: 400,
            description: 'Bad Request: chat not found'
          }));
        }
        return res.end(JSON.stringify({
          ok: true,
          result: {
            message_id: Math.floor(Math.random() * 100000),
            chat: { id: Number(chatId), title: `Group ${chatId}` }
          }
        }));
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false, description: 'Unknown method' }));
    });
  });

  await new Promise((resolve) => mockTgServer.listen(0, '127.0.0.1', resolve));
  const mockTgPort = mockTgServer.address().port;

  process.env.NODE_ENV = 'test';
  delete process.env.PORT; // Verify default fallback port (must NOT be 3000)
  process.env.DATA_DIR = tempDataDir;
  process.env.SESSION_SECRET = crypto.randomBytes(48).toString('hex');
  process.env.TELEGRAM_BOT_TOKEN = MOCK_TOKEN;
  process.env.TELEGRAM_CHAT_ID = DEFAULT_CHAT_ID;
  process.env.TELEGRAM_LIVE_MODE = 'false';
  process.env.TELEGRAM_API_BASE_TEST = `http://127.0.0.1:${mockTgPort}`;

  const { config } = require('../src/config');
  assert.equal(config.port, 4820, 'Default port must be 4820 (not 3000)');

  const { userStore } = require('../src/services/userStore');
  userStore.reload();
  await userStore.createUser({
    username: 'admin',
    displayName: 'School Admin',
    role: 'admin',
    password: 'AdminFunc#2026Safe!'
  });
  await userStore.createUser({
    username: 'teacher1',
    displayName: 'Ms. Sokha',
    role: 'teacher',
    password: 'TeacherFunc#2026Safe!'
  });

  const { createApp } = require('../src/app');
  const app = createApp();
  await new Promise((resolve) => {
    appServer = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${appServer.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (appServer) await new Promise((resolve) => appServer.close(resolve));
  if (mockTgServer) await new Promise((resolve) => mockTgServer.close(resolve));
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('All Functions 1: Test Connection calls Telegram getMe & sendMessage with literal ":" token URL', async () => {
  mockTgRequests = [];
  const admin = await login('admin', 'AdminFunc#2026Safe!');
  assert.equal(admin.res.status, 200);

  const testRes = await fetch(`${baseUrl}/api/admin/telegram/test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieStr(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({ sendPing: true, lang: 'km' })
  });
  assert.equal(testRes.status, 200);
  const body = await testRes.json();
  assert.equal(body.ok, true);
  assert.equal(body.bot.username, 'school_report_bot');
  assert.equal(body.pingSent, true);
  assert.match(body.chatTitle, new RegExp(DEFAULT_CHAT_ID));

  // Verify literal colon was sent (NOT %3A!)
  assert.equal(mockTgRequests.length, 2);
  assert.equal(mockTgRequests[0].url, `/bot${MOCK_TOKEN}/getMe`);
  assert.equal(mockTgRequests[1].url, `/bot${MOCK_TOKEN}/sendMessage`);
});

test('All Functions 2: Live Mode multi-group send + supergroup auto-migration + partial failure report', async () => {
  mockTgRequests = [];
  const admin = await login('admin', 'AdminFunc#2026Safe!');
  const teacher = await login('teacher1', 'TeacherFunc#2026Safe!');

  // Admin enables Live Mode
  const modeRes = await fetch(`${baseUrl}/api/admin/telegram/mode`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieStr(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({ isLiveMode: true })
  });
  assert.equal(modeRes.status, 200);

  // Teacher adds 2 extra groups: one migrating old group, one missing-bot group
  const g1 = await (await fetch(`${baseUrl}/api/reports/groups`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieStr(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({ name: 'Class K1 (Migrating)', chatId: MIGRATING_OLD_ID })
  })).json();
  assert.equal(g1.ok, true);

  const g2 = await (await fetch(`${baseUrl}/api/reports/groups`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieStr(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({ name: 'Class K2 (No Bot)', chatId: MISSING_BOT_GROUP_ID })
  })).json();
  assert.equal(g2.ok, true);

  // Teacher sends ONE report in LIVE MODE to ALL 3 groups!
  const sendRes = await fetch(`${baseUrl}/api/reports/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieStr(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({
      reportDate: '2026-12-17',
      teacherName: 'Ms. Sokha',
      gradeKm: 'ថ្នាក់ K1',
      gradeEn: 'K1',
      studentKm: 'សិស្សទាំងអស់ក្នុងថ្នាក់',
      studentEn: 'All Students in Class',
      subjectKm: 'ភាសាអង់គ្លេស',
      subjectEn: 'English',
      msgLang: 'en',
      dailyReport: "Students did great! Don't forget <script>bad</script>.",
      homework: 'Read pages 10 & 11',
      targetGroupIds: ['default', g1.group.id, g2.group.id]
    })
  });
  assert.equal(sendRes.status, 200);
  const sendJson = await sendRes.json();

  assert.equal(sendJson.mode, 'live');
  assert.equal(sendJson.total, 3);
  assert.equal(sendJson.succeeded, 2); // Default + Migrated supergroup succeeded!
  assert.equal(sendJson.failed, 1);    // Missing-bot group reported clearly!

  const failedItem = sendJson.results.find((r) => !r.ok);
  assert.equal(failedItem.name, 'Class K2 (No Bot)');
  assert.match(failedItem.error, /chat not found/i);

  // Verify Telegram received clean escaped HTML & auto-retried to MIGRATED_NEW_ID
  const sentToDefault = mockTgRequests.find((r) => r.body && String(r.body.chat_id) === DEFAULT_CHAT_ID);
  assert.ok(sentToDefault);
  assert.equal(sentToDefault.body.parse_mode, 'HTML');
  assert.equal(sentToDefault.body.disable_web_page_preview, true);
  assert.match(sentToDefault.body.text, /Don't forget &lt;script&gt;bad&lt;\/script&gt;/);
  assert.match(sentToDefault.body.text, /pages 10 &amp; 11/);

  const retriedSupergroup = mockTgRequests.find((r) => r.body && String(r.body.chat_id) === MIGRATED_NEW_ID);
  assert.ok(retriedSupergroup, 'Expected automatic retry to migrated supergroup chat_id');

  // Sending ONLY to failing group returns 502 cleanly without leaking token
  const allFailRes = await fetch(`${baseUrl}/api/reports/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieStr(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({
      reportDate: '2026-12-17',
      teacherName: 'Ms. Sokha',
      gradeKm: 'ថ្នាក់ K2',
      gradeEn: 'K2',
      studentKm: 'សិស្សទាំងអស់ក្នុងថ្នាក់',
      studentEn: 'All Students',
      subjectKm: 'គណិតវិទ្យា',
      subjectEn: 'Math',
      msgLang: 'km',
      dailyReport: 'Test',
      homework: 'Test',
      targetGroupIds: [g2.group.id]
    })
  });
  assert.equal(allFailRes.status, 502);
  const allFailText = await allFailRes.text();
  assert.doesNotMatch(allFailText, new RegExp(MOCK_TOKEN));
});

test('All Functions 3: Change own password keeps active session & immediately revokes other devices', async () => {
  const deviceA = await login('teacher1', 'TeacherFunc#2026Safe!');
  const deviceB = await login('teacher1', 'TeacherFunc#2026Safe!');

  // Change password from Device A
  const chRes = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookieStr(deviceA.jar),
      'X-CSRF-Token': deviceA.jar.tg_csrf_token
    },
    body: JSON.stringify({
      currentPassword: 'TeacherFunc#2026Safe!',
      newPassword: 'TeacherNew#2026Strong!'
    })
  });
  assert.equal(chRes.status, 200);
  Object.assign(deviceA.jar, extractCookies(chRes));

  // Device A stays authenticated with its fresh rotated cookie
  const checkA = await fetch(`${baseUrl}/api/reports/status`, {
    headers: { Cookie: cookieStr(deviceA.jar) }
  });
  assert.equal(checkA.status, 200);

  // Device B (old session) is IMMEDIATELY kicked out (401)!
  const checkB = await fetch(`${baseUrl}/api/reports/status`, {
    headers: { Cookie: cookieStr(deviceB.jar) }
  });
  assert.equal(checkB.status, 401);

  // Old password no longer works, new password works
  const oldLogin = await login('teacher1', 'TeacherFunc#2026Safe!');
  assert.equal(oldLogin.res.status, 401);
  const newLogin = await login('teacher1', 'TeacherNew#2026Strong!');
  assert.equal(newLogin.res.status, 200);

  // Audit logs record everything cleanly with zero secrets
  const admin = await login('admin', 'AdminFunc#2026Safe!');
  const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
    headers: { Cookie: cookieStr(admin.jar) }
  });
  assert.equal(logsRes.status, 200);
  const logsText = await logsRes.text();
  assert.doesNotMatch(logsText, new RegExp(MOCK_TOKEN));
  assert.doesNotMatch(logsText, /TeacherNew#2026Strong/);
  const logsJson = JSON.parse(logsText);
  const events = new Set(logsJson.logs.map((l) => l.event));
  assert.ok(events.has('TELEGRAM_TEST'));
  assert.ok(events.has('MODE_CHANGED'));
  assert.ok(events.has('REPORT_SENT_LIVE'));
  assert.ok(events.has('PASSWORD_CHANGED'));
});
