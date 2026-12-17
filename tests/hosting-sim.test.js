'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const os = require('node:os');

const { hashPassword } = require('../src/security/password');

let server;
let baseUrl;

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

function cookieHeader(jar) {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
}

const PROXY_HEADERS = {
  'X-Forwarded-Proto': 'https',
  'X-Forwarded-Host': 'my-school-app.vercel.app'
};

test.before(async () => {
  const adminHash = await hashPassword('ProdAdmin#2026Safe!');
  const teacherHash = await hashPassword('ProdTeacher#2026Safe!');

  const users = [
    {
      id: 'u-admin-1',
      username: 'prodadmin',
      displayName: 'Principal Admin',
      role: 'admin',
      passwordHash: adminHash,
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'u-teacher-1',
      username: 'prodteacher',
      displayName: 'Teacher Sokha',
      role: 'teacher',
      passwordHash: teacherHash,
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  const groups = [
    { id: 'grp_k1', name: 'Class K1', chatId: '-1001112223331', shared: true },
    { id: 'grp_k2', name: 'Class K2', chatId: '-1001112223332', shared: true }
  ];

  // Simulate exact Vercel Production Serverless environment (read-only FS, no local data/)
  process.env.NODE_ENV = 'production';
  process.env.VERCEL = '1';
  process.env.VERCEL_ENV = 'production';
  process.env.TRUST_PROXY = '1';
  process.env.DATA_DIR = path.join(os.tmpdir(), 'nonexistent-readonly-' + crypto.randomBytes(6).toString('hex'));
  process.env.SESSION_SECRET = crypto.randomBytes(48).toString('hex');
  process.env.TELEGRAM_BOT_TOKEN = '888888888:AAH_VERCEL_PROD_SECRET_TOKEN_XYZ12345';
  process.env.TELEGRAM_CHAT_ID = ''; // Test multi-group Live Mode WITHOUT default chat ID!
  process.env.TELEGRAM_LIVE_MODE = 'true';
  process.env.USERS_JSON = Buffer.from(JSON.stringify(users), 'utf8').toString('base64');
  process.env.TELEGRAM_GROUPS_JSON = Buffer.from(JSON.stringify(groups), 'utf8').toString('base64');

  // Import the exact Vercel Native Express entrypoint (server.js)
  const vercelApp = require('../server.js');

  await new Promise((resolve) => {
    server = vercelApp.listen(0, '127.0.0.1', () => {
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
});

async function prodLogin(username, password) {
  const loginPage = await fetch(`${baseUrl}/login`, {
    headers: PROXY_HEADERS,
    redirect: 'manual'
  });
  assert.equal(loginPage.status, 200);
  // Production HSTS must be present
  assert.match(loginPage.headers.get('strict-transport-security') || '', /max-age=31536000/);

  const { jar, rawHeaders: csrfHeaders } = extractCookies(loginPage);
  assert.ok(jar.tg_csrf_token);
  const csrfCookieRaw = csrfHeaders.find((h) => h.startsWith('tg_csrf_token='));
  assert.match(csrfCookieRaw, /Secure/i, 'CSRF cookie must have Secure flag in production');

  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      ...PROXY_HEADERS,
      'Origin': 'https://my-school-app.vercel.app',
      'Content-Type': 'application/json',
      'Cookie': cookieHeader(jar),
      'X-CSRF-Token': jar.tg_csrf_token
    },
    body: JSON.stringify({ username, password })
  });
  const { jar: nextJar, rawHeaders } = extractCookies(res);
  Object.assign(jar, nextJar);
  const body = await res.json();
  return { res, body, jar, rawHeaders };
}

test('Vercel Production Simulation: Static assets, healthz, favicon, HTTPS cookies & proxy CSRF', async () => {
  const health = await fetch(`${baseUrl}/healthz`, { headers: PROXY_HEADERS });
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });

  for (const asset of ['/css/styles.css', '/js/theme.js', '/js/login.js', '/js/dashboard.js', '/favicon.svg']) {
    const r = await fetch(`${baseUrl}${asset}`, { headers: PROXY_HEADERS });
    assert.equal(r.status, 200, `Asset ${asset} must return 200`);
  }

  const favIco = await fetch(`${baseUrl}/favicon.ico`, { headers: PROXY_HEADERS });
  assert.equal(favIco.status, 204);

  // Admin login over HTTPS reverse proxy sets Secure + HttpOnly + SameSite=Strict cookie
  const admin = await prodLogin('prodadmin', 'ProdAdmin#2026Safe!');
  assert.equal(admin.res.status, 200);
  const sidRaw = admin.rawHeaders.find((h) => h.startsWith('tg_report_sid='));
  assert.match(sidRaw, /HttpOnly/i);
  assert.match(sidRaw, /Secure/i);
  assert.match(sidRaw, /SameSite=Strict/i);

  // Cross-origin attacker rejected even with X-Forwarded-Host set
  const evil = await fetch(`${baseUrl}/api/reports/groups`, {
    method: 'POST',
    headers: {
      ...PROXY_HEADERS,
      'Origin': 'https://evil-phishing.site',
      'Content-Type': 'application/json',
      'Cookie': cookieHeader(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({ name: 'Hack', chatId: '-1001234567890' })
  });
  assert.equal(evil.status, 403);

  // Admin overview works cleanly in serverless mode, Live Mode ready with Bot Token alone
  const ovRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { ...PROXY_HEADERS, Cookie: cookieHeader(admin.jar) }
  });
  assert.equal(ovRes.status, 200);
  const ovText = await ovRes.text();
  assert.doesNotMatch(ovText, /AAH_VERCEL_PROD_SECRET_TOKEN/);
  const ov = JSON.parse(ovText);
  assert.equal(ov.storage.isServerless, true);
  assert.equal(ov.storage.writable, false);
  assert.equal(ov.serverMode.readyForLive, true);
  assert.equal(ov.serverMode.isLiveMode, true);
  assert.equal(ov.users.length, 2);

  // Creating user in read-only Vercel serverless returns clean 400 (never 500 crash)
  const roCreate = await fetch(`${baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: {
      ...PROXY_HEADERS,
      'Origin': 'https://my-school-app.vercel.app',
      'Content-Type': 'application/json',
      'Cookie': cookieHeader(admin.jar),
      'X-CSRF-Token': admin.jar.tg_csrf_token
    },
    body: JSON.stringify({
      username: 'newteacher',
      displayName: 'New Teacher',
      role: 'teacher',
      password: 'NewTeacher#2026Safe!'
    })
  });
  assert.equal(roCreate.status, 400);
});

test('Vercel Production Simulation: Teacher RBAC HTML stripping + Multi-Group read-only fallback', async () => {
  const teacher = await prodLogin('prodteacher', 'ProdTeacher#2026Safe!');
  assert.equal(teacher.res.status, 200);

  // Teacher dashboard strips Admin HTML in production cached path too!
  const dashRes = await fetch(`${baseUrl}/`, {
    headers: { ...PROXY_HEADERS, Cookie: cookieHeader(teacher.jar) }
  });
  assert.equal(dashRes.status, 200);
  const html = await dashRes.text();
  assert.doesNotMatch(html, /id="toggleAdminBtn"/);
  assert.doesNotMatch(html, /id="adminPanel"/);

  // Teacher sees both groups loaded from TELEGRAM_GROUPS_JSON
  const grpRes = await fetch(`${baseUrl}/api/reports/groups`, {
    headers: { ...PROXY_HEADERS, Cookie: cookieHeader(teacher.jar) }
  });
  assert.equal(grpRes.status, 200);
  const grpJson = await grpRes.json();
  assert.equal(grpJson.writable, false);
  assert.equal(grpJson.groups.length, 2);

  // Adding a group in read-only Vercel mode succeeds gracefully with persisted:false (no EROFS crash!)
  const addGrp = await fetch(`${baseUrl}/api/reports/groups`, {
    method: 'POST',
    headers: {
      ...PROXY_HEADERS,
      'Origin': 'https://my-school-app.vercel.app',
      'Content-Type': 'application/json',
      'Cookie': cookieHeader(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({ name: 'Extra Group K3', chatId: '-5396685346' })
  });
  assert.equal(addGrp.status, 201);
  const addGrpJson = await addGrp.json();
  assert.equal(addGrpJson.persisted, false);
  assert.equal(addGrpJson.group.chatId, '-5396685346');

  // Sending report to 2 server groups + 1 custom group simultaneously works cleanly!
  const sendRes = await fetch(`${baseUrl}/api/reports/send`, {
    method: 'POST',
    headers: {
      ...PROXY_HEADERS,
      'Origin': 'https://my-school-app.vercel.app',
      'Content-Type': 'application/json',
      'Cookie': cookieHeader(teacher.jar),
      'X-CSRF-Token': teacher.jar.tg_csrf_token
    },
    body: JSON.stringify({
      reportDate: '2026-12-17',
      teacherName: 'Teacher Sokha',
      gradeKm: 'ថ្នាក់ K1',
      gradeEn: 'K1',
      studentKm: 'សិស្សទាំងអស់ក្នុងថ្នាក់',
      studentEn: 'All Students in Class',
      subjectKm: 'គណិតវិទ្យា',
      subjectEn: 'Mathematics',
      msgLang: 'km',
      dailyReport: 'Vercel Serverless multi-group test',
      homework: 'Practice page 10',
      forceDemo: true,
      targetGroupIds: ['grp_k1', 'grp_k2'],
      customTargets: [{ name: 'Extra Group K3', chatId: '-5396685346' }]
    })
  });
  assert.equal(sendRes.status, 200);
  const sendJson = await sendRes.json();
  assert.equal(sendJson.ok, true);
  assert.equal(sendJson.total, 3);
  assert.equal(sendJson.succeeded, 3);
});

test('Vercel Production Simulation: Private Vercel Blob enables full Admin CRUD, Groups, Mode & Password persistence across cold starts', async () => {
  const cloudStore = require('../src/services/cloudStore');
  const { userStore } = require('../src/services/userStore');
  const { groupStore } = require('../src/services/groupStore');
  const { settingsStore } = require('../src/services/settingsStore');

  const blobMemory = new Map();
  cloudStore._setMockCloudAdapter({
    async read(pathname) {
      if (!blobMemory.has(pathname)) return null;
      return JSON.parse(blobMemory.get(pathname));
    },
    async write(pathname, data) {
      blobMemory.set(pathname, JSON.stringify(data));
    }
  });

  try {
    userStore.reload();
    groupStore.reload();
    settingsStore.reload();

    const admin = await prodLogin('prodadmin', 'ProdAdmin#2026Safe!');
    assert.equal(admin.res.status, 200);

    // Overview now reports writable: true and source: 'vercel-blob'
    const ovRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { ...PROXY_HEADERS, Cookie: cookieHeader(admin.jar) }
    });
    assert.equal(ovRes.status, 200);
    const ov = await ovRes.json();
    assert.equal(ov.storage.isServerless, true);
    assert.equal(ov.storage.writable, true);
    assert.equal(ov.storage.source, 'vercel-blob');
    assert.equal(ov.users.length, 2);
    assert.ok(blobMemory.has('school-report/users.json'), 'First boot must seed Private Blob from USERS_JSON');

    // Admin creates a new Teacher directly on Vercel!
    const createRes = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        ...PROXY_HEADERS,
        'Origin': 'https://my-school-app.vercel.app',
        'Content-Type': 'application/json',
        'Cookie': cookieHeader(admin.jar),
        'X-CSRF-Token': admin.jar.tg_csrf_token
      },
      body: JSON.stringify({
        username: 'teacher.cloud',
        displayName: 'Teacher Cloud',
        role: 'teacher',
        password: 'CloudTeacher#2026!'
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.user.username, 'teacher.cloud');

    // Simulate a fresh Vercel Serverless cold start (wipe in-memory cache!)
    userStore.reload();

    // New teacher logs in cleanly from Private Blob storage
    const cloudTeacher = await prodLogin('teacher.cloud', 'CloudTeacher#2026!');
    assert.equal(cloudTeacher.res.status, 200);
    assert.equal(cloudTeacher.body.user.role, 'teacher');

    // Teacher changes own password on Vercel -> persisted to Private Blob!
    const chPwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        ...PROXY_HEADERS,
        'Origin': 'https://my-school-app.vercel.app',
        'Content-Type': 'application/json',
        'Cookie': cookieHeader(cloudTeacher.jar),
        'X-CSRF-Token': cloudTeacher.jar.tg_csrf_token
      },
      body: JSON.stringify({
        currentPassword: 'CloudTeacher#2026!',
        newPassword: 'CloudTeacher#2027New!'
      })
    });
    assert.equal(chPwRes.status, 200);

    // Cold start again -> new password works, old password rejected
    userStore.reload();
    const oldPwLogin = await prodLogin('teacher.cloud', 'CloudTeacher#2026!');
    assert.equal(oldPwLogin.res.status, 401);
    const newPwLogin = await prodLogin('teacher.cloud', 'CloudTeacher#2027New!');
    assert.equal(newPwLogin.res.status, 200);

    // Admin disables and then deletes the cloud teacher
    const disableRes = await fetch(`${baseUrl}/api/admin/users/${created.user.id}`, {
      method: 'PATCH',
      headers: {
        ...PROXY_HEADERS,
        'Origin': 'https://my-school-app.vercel.app',
        'Content-Type': 'application/json',
        'Cookie': cookieHeader(admin.jar),
        'X-CSRF-Token': admin.jar.tg_csrf_token
      },
      body: JSON.stringify({ active: false })
    });
    assert.equal(disableRes.status, 200);

    // Disabled teacher's session dies immediately
    const deadSession = await fetch(`${baseUrl}/api/reports/status`, {
      headers: { ...PROXY_HEADERS, Cookie: cookieHeader(newPwLogin.jar) }
    });
    assert.equal(deadSession.status, 401);

    const delUserRes = await fetch(`${baseUrl}/api/admin/users/${created.user.id}`, {
      method: 'DELETE',
      headers: {
        ...PROXY_HEADERS,
        'Origin': 'https://my-school-app.vercel.app',
        'Content-Type': 'application/json',
        'Cookie': cookieHeader(admin.jar),
        'X-CSRF-Token': admin.jar.tg_csrf_token
      }
    });
    assert.equal(delUserRes.status, 200);

    // Admin toggles Live Mode off -> persists across cold start!
    const modeOffRes = await fetch(`${baseUrl}/api/admin/telegram/mode`, {
      method: 'POST',
      headers: {
        ...PROXY_HEADERS,
        'Origin': 'https://my-school-app.vercel.app',
        'Content-Type': 'application/json',
        'Cookie': cookieHeader(admin.jar),
        'X-CSRF-Token': admin.jar.tg_csrf_token
      },
      body: JSON.stringify({ isLiveMode: false })
    });
    assert.equal(modeOffRes.status, 200);
    settingsStore.reload();
    const statusAfterCold = await fetch(`${baseUrl}/api/reports/status`, {
      headers: { ...PROXY_HEADERS, Cookie: cookieHeader(admin.jar) }
    });
    assert.equal((await statusAfterCold.json()).isLiveMode, false);

    // Admin adds a shared Telegram group -> persists to Private Blob across cold start!
    const addGrpRes = await fetch(`${baseUrl}/api/reports/groups`, {
      method: 'POST',
      headers: {
        ...PROXY_HEADERS,
        'Origin': 'https://my-school-app.vercel.app',
        'Content-Type': 'application/json',
        'Cookie': cookieHeader(admin.jar),
        'X-CSRF-Token': admin.jar.tg_csrf_token
      },
      body: JSON.stringify({ name: 'Cloud Shared K9', chatId: '-1007778889990', shared: true })
    });
    assert.equal(addGrpRes.status, 201);
    const addedGrp = await addGrpRes.json();
    assert.equal(addedGrp.persisted, true);

    groupStore.reload();
    const grpListRes = await fetch(`${baseUrl}/api/reports/groups`, {
      headers: { ...PROXY_HEADERS, Cookie: cookieHeader(admin.jar) }
    });
    const grpList = await grpListRes.json();
    assert.equal(grpList.writable, true);
    assert.ok(grpList.groups.some((g) => g.name === 'Cloud Shared K9'));

    const delGrpRes = await fetch(`${baseUrl}/api/reports/groups/${addedGrp.group.id}`, {
      method: 'DELETE',
      headers: {
        ...PROXY_HEADERS,
        'Origin': 'https://my-school-app.vercel.app',
        'Content-Type': 'application/json',
        'Cookie': cookieHeader(admin.jar),
        'X-CSRF-Token': admin.jar.tg_csrf_token
      }
    });
    assert.equal(delGrpRes.status, 200);
  } finally {
    cloudStore._setMockCloudAdapter(null);
    userStore.reload();
    groupStore.reload();
    settingsStore.reload();
  }
});
