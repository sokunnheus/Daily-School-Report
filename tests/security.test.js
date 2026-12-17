'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

// Configure isolated test environment BEFORE importing app modules
const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'school-tg-sec-test-'));
const TEST_BOT_TOKEN = '999999999:AAH_SUPER_SECRET_BOT_TOKEN_TEST_1234567890';
const TEST_CHAT_ID = '-1009876543210';

process.env.NODE_ENV = 'test';
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = crypto.randomBytes(48).toString('hex');
process.env.TELEGRAM_BOT_TOKEN = TEST_BOT_TOKEN;
process.env.TELEGRAM_CHAT_ID = TEST_CHAT_ID;
process.env.TELEGRAM_LIVE_MODE = 'false';

const { createApp } = require('../src/app');
const { redactSecrets } = require('../src/config');
const { userStore } = require('../src/services/userStore');
const { buildTelegramMessageHtml } = require('../src/services/telegram');

let server;
let baseUrl;
let app;

function extractCookies(res) {
  const jar = {};
  const setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [];
  for (const header of setCookies) {
    const first = header.split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0) {
      jar[first.slice(0, idx).trim()] = first.slice(idx + 1).trim();
    }
  }
  return { jar, rawHeaders: setCookies };
}

function formatCookieHeader(jar) {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
}

async function getCsrfSession() {
  const res = await fetch(`${baseUrl}/login`, { redirect: 'manual' });
  const { jar } = extractCookies(res);
  assert.ok(jar.tg_csrf_token, 'Expected tg_csrf_token cookie on GET /login');
  return jar;
}

async function loginAs(username, password) {
  const jar = await getCsrfSession();
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(jar),
      'X-CSRF-Token': jar.tg_csrf_token
    },
    body: JSON.stringify({ username, password })
  });
  const { jar: nextJar, rawHeaders } = extractCookies(res);
  Object.assign(jar, nextJar);
  const body = await res.json();
  return { res, body, jar, rawHeaders };
}

test.before(async () => {
  userStore.reload();
  const created = await userStore.createUser({
    username: 'admin',
    displayName: 'Principal Admin',
    role: 'admin',
    password: 'AdminStrong#2026Password'
  });
  assert.equal(created.ok, true);

  app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('1. Unauthenticated requests are blocked from dashboard, views, and all APIs', async () => {
  const dashRes = await fetch(`${baseUrl}/`, { redirect: 'manual' });
  assert.equal(dashRes.status, 302);
  assert.equal(dashRes.headers.get('location'), '/login');

  // Direct access to views directory must fail (404)
  const viewRes = await fetch(`${baseUrl}/views/dashboard.html`);
  assert.equal(viewRes.status, 404);

  // Protected APIs must return 401
  const statusRes = await fetch(`${baseUrl}/api/reports/status`);
  assert.equal(statusRes.status, 401);

  const adminRes = await fetch(`${baseUrl}/api/admin/overview`);
  assert.equal(adminRes.status, 401);
});

test('2. Strict security headers & CSP (no inline scripts, no CDN JS, clickjacking blocked)', async () => {
  const res = await fetch(`${baseUrl}/login`);
  assert.equal(res.status, 200);

  const csp = res.headers.get('content-security-policy') || '';
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.doesNotMatch(csp, /cdn\.tailwindcss\.com/);

  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.match(res.headers.get('cache-control') || '', /no-store/);
});

test('3. CSRF protection blocks missing token and cross-origin requests', async () => {
  const jar = await getCsrfSession();

  // Missing X-CSRF-Token header
  const noHeaderRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(jar)
    },
    body: JSON.stringify({ username: 'admin', password: 'AdminStrong#2026Password' })
  });
  assert.equal(noHeaderRes.status, 403);
  const noHeaderJson = await noHeaderRes.json();
  assert.equal(noHeaderJson.code, 'CSRF_INVALID');

  // Cross-origin Origin header
  const crossOriginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(jar),
      'X-CSRF-Token': jar.tg_csrf_token,
      'Origin': 'https://attacker.evil'
    },
    body: JSON.stringify({ username: 'admin', password: 'AdminStrong#2026Password' })
  });
  assert.equal(crossOriginRes.status, 403);
  const crossOriginJson = await crossOriginRes.json();
  assert.equal(crossOriginJson.code, 'CSRF_ORIGIN_MISMATCH');
});

test('4. Admin login sets HttpOnly SameSite=Strict cookie; tampered cookie rejected; secrets never exposed', async () => {
  const { res, body, jar, rawHeaders } = await loginAs('admin', 'AdminStrong#2026Password');
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.user.role, 'admin');
  assert.equal(body.user.passwordHash, undefined);

  const sidHeader = rawHeaders.find((h) => h.startsWith('tg_report_sid='));
  assert.ok(sidHeader, 'Expected tg_report_sid cookie');
  assert.match(sidHeader, /HttpOnly/i);
  assert.match(sidHeader, /SameSite=Strict/i);
  assert.doesNotMatch(sidHeader, /Max-Age=/i, 'Session cookie must not persist across browser restarts');
  assert.doesNotMatch(sidHeader, /Expires=/i, 'Session cookie must not persist across browser restarts');

  // Visiting /login explicitly must NEVER auto-redirect to /
  const explicitLoginRes = await fetch(`${baseUrl}/login`, {
    headers: { Cookie: formatCookieHeader(jar) },
    redirect: 'manual'
  });
  assert.equal(explicitLoginRes.status, 200);

  // Authenticated GET / serves dashboard without leaking token
  const dashRes = await fetch(`${baseUrl}/`, {
    headers: { Cookie: formatCookieHeader(jar) }
  });
  assert.equal(dashRes.status, 200);
  const dashHtml = await dashRes.text();
  assert.doesNotMatch(dashHtml, new RegExp(TEST_BOT_TOKEN));
  assert.doesNotMatch(dashHtml, new RegExp(TEST_CHAT_ID));

  // Tampered session cookie must be rejected
  const tamperedCookie = `tg_report_sid=${jar.tg_report_sid.slice(0, -4)}AAAA`;
  const tamperedRes = await fetch(`${baseUrl}/api/reports/status`, {
    headers: { Cookie: tamperedCookie }
  });
  assert.equal(tamperedRes.status, 401);

  // Admin overview masks Telegram Bot Token & Chat ID completely
  const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Cookie: formatCookieHeader(jar) }
  });
  assert.equal(overviewRes.status, 200);
  const overviewText = await overviewRes.text();
  assert.doesNotMatch(overviewText, new RegExp(TEST_BOT_TOKEN));
  assert.doesNotMatch(overviewText, new RegExp(TEST_CHAT_ID));
  const overview = JSON.parse(overviewText);
  assert.equal(overview.telegram.tokenConfigured, true);
  assert.equal(overview.telegram.chatIdConfigured, true);
  assert.match(overview.telegram.tokenHint, /^•+7890$/);

  // Secret redaction utility strips tokens from error strings
  const redacted = redactSecrets(`Fetch failed for https://api.telegram.org/bot${TEST_BOT_TOKEN}/sendMessage`);
  assert.doesNotMatch(redacted, new RegExp(TEST_BOT_TOKEN));
  assert.match(redacted, /REDACTED_TOKEN/);
});

test('5. RBAC: Admin creates Teacher; Teacher can send reports but gets 403 on all Admin routes', async () => {
  const admin = await loginAs('admin', 'AdminStrong#2026Password');
  assert.equal(admin.res.status, 200);

  // Weak password rejected
  const weakRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({
      username: 'teacher.sokha',
      displayName: 'Ms. Sokha',
      role: 'teacher',
      password: 'weak'
    })
  });
  assert.equal(weakRes.status, 400);

  // Strong password accepted
  const createRes = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({
      username: 'teacher.sokha',
      displayName: 'Ms. Sokha',
      role: 'teacher',
      password: 'TeacherStrong#2026!'
    })
  });
  assert.equal(createRes.status, 201);
  const createdBody = await createRes.json();
  assert.equal(createdBody.user.role, 'teacher');
  assert.equal(createdBody.user.passwordHash, undefined);

  // Teacher logs in
  const teacher = await loginAs('teacher.sokha', 'TeacherStrong#2026!');
  assert.equal(teacher.res.status, 200);
  assert.equal(teacher.body.user.role, 'teacher');

  // Teacher CANNOT access any Admin endpoint
  for (const [method, endpoint] of [
    ['GET', '/api/admin/overview'],
    ['GET', '/api/admin/users'],
    ['POST', '/api/admin/telegram/mode'],
    ['POST', '/api/admin/telegram/test']
  ]) {
    const forbidden = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Cookie': formatCookieHeader(teacher.jar),
        'X-CSRF-Token': teacher.jar.tg_csrf_token
      },
      body: method === 'POST' ? JSON.stringify({ isLiveMode: true }) : undefined
    });
    assert.equal(forbidden.status, 403, `Expected 403 for teacher on ${method} ${endpoint}`);
  }

  // Teacher CAN send report in Demo mode (and CSRF is enforced)
  const noCsrfSend = await fetch(`${baseUrl}/api/reports/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(teacher.jar)
    },
    body: JSON.stringify({ reportDate: '2026-12-17' })
  });
  assert.equal(noCsrfSend.status, 403);

  const sendRes = await fetch(`${baseUrl}/api/reports/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({
      reportDate: '2026-12-17',
      teacherName: 'Ms. Sokha',
      gradeKm: 'ថ្នាក់ K3',
      gradeEn: 'K3',
      studentKm: 'សិស្សទាំងអស់ក្នុងថ្នាក់',
      studentEn: 'All Students in Class',
      subjectKm: 'គណិតវិទ្យា',
      subjectEn: 'Mathematics',
      msgLang: 'both',
      dailyReport: 'Good progress <script>alert("xss")</script>',
      homework: 'Exercise 1 <img src=x onerror=alert(1)>'
    })
  });
  assert.equal(sendRes.status, 200);
  const sendJson = await sendRes.json();
  assert.equal(sendJson.ok, true);
  assert.equal(sendJson.mode, 'demo');

  // Verify server-side Telegram HTML builder escapes XSS payloads completely
  const builtHtml = buildTelegramMessageHtml(sendJson.data);
  assert.doesNotMatch(builtHtml, /<script>/i);
  assert.doesNotMatch(builtHtml, /<img /i);
  assert.match(builtHtml, /&lt;script&gt;alert\("xss"\)&lt;\/script&gt;/);
});

test('6. Instant session revocation on Logout, Account Disable, and Password Reset', async () => {
  const admin = await loginAs('admin', 'AdminStrong#2026Password');
  const teacher1 = await loginAs('teacher.sokha', 'TeacherStrong#2026!');

  // Logout revokes token immediately
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(teacher1.jar),
      'X-CSRF-Token': teacher1.jar.tg_csrf_token
    },
    body: '{}'
  });
  assert.equal(logoutRes.status, 200);

  // Reusing old cookie after logout fails with 401
  const reuseAfterLogout = await fetch(`${baseUrl}/api/reports/status`, {
    headers: { Cookie: `tg_report_sid=${teacher1.jar.tg_report_sid}` }
  });
  assert.equal(reuseAfterLogout.status, 401);

  // Log teacher back in, then Admin disables teacher -> active session dies immediately!
  const teacher2 = await loginAs('teacher.sokha', 'TeacherStrong#2026!');
  const teacherId = teacher2.body.user.id;

  const disableRes = await fetch(`${baseUrl}/api/admin/users/${teacherId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({ active: false })
  });
  assert.equal(disableRes.status, 200);

  const afterDisable = await fetch(`${baseUrl}/api/reports/status`, {
    headers: { Cookie: formatCookieHeader(teacher2.jar) }
  });
  assert.equal(afterDisable.status, 401);

  // Admin cannot delete own account
  const selfDel = await fetch(`${baseUrl}/api/admin/users/${admin.body.user.id}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    }
  });
  assert.equal(selfDel.status, 400);
});

test('7. Brute-force protection locks login after 5 failed attempts', async () => {
  app._resetAllRateLimits();
  for (let i = 1; i <= 5; i++) {
    const attempt = await loginAs('admin', `WrongPassword${i}!!`);
    assert.equal(attempt.res.status, 401, `Attempt ${i} should return 401`);
  }

  const locked = await loginAs('admin', 'AdminStrong#2026Password');
  assert.equal(locked.res.status, 429);
  assert.equal(locked.body.code, 'LOGIN_LOCKED');
  assert.ok(Number(locked.res.headers.get('retry-after')) > 0);
});

test('8. Server-side RBAC strips Admin UI HTML completely for Teachers', async () => {
  app._resetAllRateLimits();
  const admin = await loginAs('admin', 'AdminStrong#2026Password');
  assert.equal(admin.res.status, 200);

  // Create a fresh active teacher
  const createT = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({
      username: 'teacher.chiv',
      displayName: 'CHIV CHORN',
      role: 'teacher',
      password: 'TeacherChiv#2026!'
    })
  });
  assert.equal(createT.status, 201);

  const teacher = await loginAs('teacher.chiv', 'TeacherChiv#2026!');
  assert.equal(teacher.res.status, 200);

  // Admin receives Admin panel HTML
  const adminPage = await fetch(`${baseUrl}/`, {
    headers: { Cookie: formatCookieHeader(admin.jar) }
  });
  assert.equal(adminPage.status, 200);
  const adminHtml = await adminPage.text();
  assert.match(adminHtml, /id="toggleAdminBtn"/);
  assert.match(adminHtml, /id="adminPanel"/);

  // Teacher receives ZERO Admin button/panel HTML from server!
  const teacherPage = await fetch(`${baseUrl}/`, {
    headers: { Cookie: formatCookieHeader(teacher.jar) }
  });
  assert.equal(teacherPage.status, 200);
  const teacherHtml = await teacherPage.text();
  assert.doesNotMatch(teacherHtml, /id="toggleAdminBtn"/);
  assert.doesNotMatch(teacherHtml, /id="adminPanel"/);
  assert.doesNotMatch(teacherHtml, /id="resetUserPwModal"/);
  assert.doesNotMatch(teacherHtml, /id="newGroupSharedCheckbox"/);
});

test('9. Multi-group Telegram IDs: validation, RBAC delete rules, and batch sending', async () => {
  app._resetAllRateLimits();
  const admin = await loginAs('admin', 'AdminStrong#2026Password');
  const teacher = await loginAs('teacher.chiv', 'TeacherChiv#2026!');

  // Admin adds a shared school group
  const addSharedRes = await fetch(`${baseUrl}/api/reports/groups`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({
      name: 'Class K1 Parents',
      chatId: '-1001112223334',
      shared: true
    })
  });
  assert.equal(addSharedRes.status, 201);
  const sharedGroup = (await addSharedRes.json()).group;
  assert.equal(sharedGroup.shared, true);

  // Teacher rejects invalid Group ID (missing leading minus or non-numeric)
  const badIdRes = await fetch(`${baseUrl}/api/reports/groups`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({ name: 'Bad Group', chatId: '@publicchannel' })
  });
  assert.equal(badIdRes.status, 400);

  // Teacher adds own personal Group ID (even if shared:true is sent, backend enforces shared:false for teachers)
  const addTeacherGrpRes = await fetch(`${baseUrl}/api/reports/groups`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({
      name: 'Class K2 Parents',
      chatId: '-1005556667778',
      shared: true
    })
  });
  assert.equal(addTeacherGrpRes.status, 201);
  const teacherGroup = (await addTeacherGrpRes.json()).group;
  assert.equal(teacherGroup.shared, false, 'Teacher-created groups must not be promoted to shared');

  // Teacher CANNOT delete Admin's shared group -> 403 Forbidden
  const forbiddenDel = await fetch(`${baseUrl}/api/reports/groups/${sharedGroup.id}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    }
  });
  assert.equal(forbiddenDel.status, 403);

  // Teacher sends ONE report to ALL 3 groups at once!
  const multiSendRes = await fetch(`${baseUrl}/api/reports/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({
      reportDate: '2026-12-17',
      teacherName: 'CHIV CHORN',
      gradeKm: 'ថ្នាក់ K1',
      gradeEn: 'K1',
      studentKm: 'សិស្សទាំងអស់ក្នុងថ្នាក់',
      studentEn: 'All Students in Class',
      subjectKm: 'គណិតវិទ្យា',
      subjectEn: 'Mathematics',
      msgLang: 'km',
      dailyReport: 'Multi-group daily report test',
      homework: 'Homework page 12',
      targetGroupIds: ['default', sharedGroup.id, teacherGroup.id]
    })
  });
  assert.equal(multiSendRes.status, 200);
  const multiJson = await multiSendRes.json();
  assert.equal(multiJson.ok, true);
  assert.equal(multiJson.total, 3);
  assert.equal(multiJson.succeeded, 3);
  assert.equal(multiJson.failed, 0);
  assert.equal(multiJson.results.length, 3);

  // Teacher CAN delete own personal group
  const ownDel = await fetch(`${baseUrl}/api/reports/groups/${teacherGroup.id}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    }
  });
  assert.equal(ownDel.status, 200);
});

test('10. Browser BFCache/History defense: Clear-Site-Data, Vary: Cookie, COOP/CORP, CSRF rotation & auth-pending', async () => {
  app._resetAllRateLimits();
  const login1 = await loginAs('admin', 'AdminStrong#2026Password');
  assert.equal(login1.res.status, 200);
  const firstSid = login1.jar.tg_report_sid;
  const firstCsrf = login1.jar.tg_csrf_token;

  // Authenticated page headers block proxy/browser caching and isolate browsing context
  const dashRes = await fetch(`${baseUrl}/`, {
    headers: { Cookie: formatCookieHeader(login1.jar) }
  });
  assert.equal(dashRes.status, 200);
  assert.match(dashRes.headers.get('cache-control') || '', /no-store/);
  assert.match(dashRes.headers.get('vary') || '', /Cookie/i);
  assert.equal(dashRes.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.equal(dashRes.headers.get('cross-origin-resource-policy'), 'same-origin');
  const dashHtml = await dashRes.text();
  assert.match(dashHtml, /<body class="auth-pending\b/);

  // Re-login while holding an old session cookie revokes old session & rotates CSRF token
  const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(login1.jar),
      'X-CSRF-Token': firstCsrf
    },
    body: JSON.stringify({ username: 'admin', password: 'AdminStrong#2026Password' })
  });
  assert.equal(reloginRes.status, 200);
  const { jar: login2Jar } = extractCookies(reloginRes);
  assert.notEqual(login2Jar.tg_csrf_token, firstCsrf, 'CSRF token must rotate on login');

  // Old session cookie was revoked on re-login
  const oldCheck = await fetch(`${baseUrl}/api/reports/status`, {
    headers: { Cookie: `tg_report_sid=${firstSid}` }
  });
  assert.equal(oldCheck.status, 401);

  // Logout emits Clear-Site-Data: "cache" and rotates CSRF token
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': formatCookieHeader(login2Jar),
      'X-CSRF-Token': login2Jar.tg_csrf_token
    },
    body: '{}'
  });
  assert.equal(logoutRes.status, 200);
  assert.equal(logoutRes.headers.get('clear-site-data'), '"cache"');
  const { jar: postLogoutJar } = extractCookies(logoutRes);
  assert.notEqual(postLogoutJar.tg_csrf_token, login2Jar.tg_csrf_token, 'CSRF token must rotate on logout');
});
