'use strict';

const { config, redactSecrets } = require('../config');

const DEFAULT_TELEGRAM_API_BASE = 'https://api.telegram.org';
const TELEGRAM_MAX_LENGTH = 4096;
const REQUEST_TIMEOUT_MS = 10000;
// Strict Telegram Bot Token format: <digits>:<alphanumeric/_/- > (prevents URL/path injection while keeping literal ':')
const TELEGRAM_TOKEN_REGEX = /^\d+:[A-Za-z0-9_-]{20,}$/;

function getTelegramApiBase() {
  if (config.isTest && process.env.TELEGRAM_API_BASE_TEST) {
    return process.env.TELEGRAM_API_BASE_TEST.replace(/\/+$/, '');
  }
  return DEFAULT_TELEGRAM_API_BASE;
}

// Per official Telegram Bot API HTML spec: escape &, <, > in text nodes so quotes/apostrophes display naturally
function escapeTelegramHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildTelegramMessageHtml(data) {
  const gradeBilingual = (data.isCustomGrade || data.gradeKm === data.gradeEn)
    ? data.gradeKm
    : `${data.gradeKm} (${data.gradeEn})`;

  const subjectBilingual = (data.isCustomSubject || data.subjectKm === data.subjectEn)
    ? data.subjectKm
    : `${data.subjectKm} (${data.subjectEn})`;

  let telegramHtml = '';

  if (data.msgLang === 'km') {
    telegramHtml =
      `📚 <b>របាយការណ៍ប្រចាំថ្ងៃ និងលំហាត់</b>\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `📅 <b>កាលបរិច្ឆេទឈប់ទទួល៖</b> ${escapeTelegramHtml(data.formattedDate)}\n` +
      `🏫 <b>ថ្នាក់៖</b> ${escapeTelegramHtml(data.gradeKm)}\n` +
      `👨‍🏫 <b>គ្រូបង្រៀន៖</b> ${escapeTelegramHtml(data.teacherName)}\n` +
      `🎯 <b>ជូនចំពោះ៖</b> ${escapeTelegramHtml(data.studentKm)}\n` +
      `📖 <b>មុខវិជ្ជា៖</b> <u>${escapeTelegramHtml(data.subjectKm)}</u>\n\n` +
      `📝 <b>របាយការណ៍ប្រចាំថ្ងៃ៖</b>\n${escapeTelegramHtml(data.dailyReport)}\n\n` +
      `✏️ <b>លំហាត់សម្រាប់អាណាព្យាបាលជួយតាមដាន និងអនុវត្ត៖</b>\n${escapeTelegramHtml(data.homework)}\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `<i>សូមអរគុណចំពោះកិច្ចសហការរបស់មាតាបិតា និងអាណាព្យាបាល!</i>`;
  } else if (data.msgLang === 'en') {
    telegramHtml =
      `📚 <b>DAILY SCHOOL REPORT &amp; HOMEWORK</b>\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `📅 <b>Date Line :</b> ${escapeTelegramHtml(data.formattedDate)}\n` +
      `🏫 <b>Class:</b> ${escapeTelegramHtml(data.gradeEn)}\n` +
      `👨‍🏫 <b>Teacher:</b> ${escapeTelegramHtml(data.teacherName)}\n` +
      `🎯 <b>To:</b> ${escapeTelegramHtml(data.studentEn)}\n` +
      `📖 <b>Subject:</b> <u>${escapeTelegramHtml(data.subjectEn)}</u>\n\n` +
      `📝 <b>Daily Report:</b>\n${escapeTelegramHtml(data.dailyReport)}\n\n` +
      `✏️ <b>Homework / Practice Exercises:</b>\n${escapeTelegramHtml(data.homework)}\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `<i>Thank you for your kind cooperation, Parents &amp; Guardians!</i>`;
  } else {
    telegramHtml =
      `📚 <b>របាយការណ៍ប្រចាំថ្ងៃ និងលំហាត់ | DAILY REPORT &amp; HOMEWORK</b>\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `📅 <b>កាលបរិច្ឆេទឈប់ទទួល / Date Line:</b> ${escapeTelegramHtml(data.formattedDate)}\n` +
      `🏫 <b>ថ្នាក់ / Class:</b> ${escapeTelegramHtml(gradeBilingual)}\n` +
      `👨‍🏫 <b>គ្រូបង្រៀន / Teacher:</b> ${escapeTelegramHtml(data.teacherName)}\n` +
      `🎯 <b>ជូនចំពោះ / To:</b> ${escapeTelegramHtml(data.studentKm)} | ${escapeTelegramHtml(data.studentEn)}\n` +
      `📖 <b>មុខវិជ្ជា / Subject:</b> <u>${escapeTelegramHtml(subjectBilingual)}</u>\n\n` +
      `📝 <b>របាយការណ៍ប្រចាំថ្ងៃ / Daily Report:</b>\n${escapeTelegramHtml(data.dailyReport)}\n\n` +
      `✏️ <b>លំហាត់សម្រាប់អនុវត្ត / Homework Assignment:</b>\n${escapeTelegramHtml(data.homework)}\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `<i>សូមអរគុណចំពោះកិច្ចសហការ! / Thank you for your cooperation!</i>`;
  }

  return telegramHtml;
}

async function callTelegramApi(method, payload = null) {
  const token = config.telegram.botToken;
  if (!token) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' };
  }
  if (!TELEGRAM_TOKEN_REGEX.test(token)) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN format is invalid on the server.' };
  }

  // Keep literal ':' in bot<id>:<secret> (Telegram rejects %3A) while strict regex blocks any URL injection
  const url = `${getTelegramApiBase()}/bot${token}/${method}`;
  const options = {
    method: payload ? 'POST' : 'GET',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  };
  if (payload) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(payload);
  }

  try {
    const res = await fetch(url, options);
    const json = await res.json().catch(() => null);
    if (!json || typeof json !== 'object') {
      return { ok: false, error: `Unexpected response from Telegram (HTTP ${res.status}).` };
    }
    if (!json.ok) {
      return {
        ok: false,
        error: redactSecrets(json.description || `Telegram API error (HTTP ${res.status})`),
        migrateToChatId:
          json.parameters && json.parameters.migrate_to_chat_id
            ? String(json.parameters.migrate_to_chat_id)
            : null
      };
    }
    return { ok: true, result: json.result };
  } catch (err) {
    return {
      ok: false,
      error: redactSecrets(
        err && err.name === 'TimeoutError'
          ? 'Telegram request timed out.'
          : (err && err.message ? err.message : 'Network error')
      )
    };
  }
}

async function sendSingleMessageWithMigrationRetry(chatId, text, extraParams = {}) {
  const payload = Object.assign({ chat_id: chatId, text }, extraParams);
  let res = await callTelegramApi('sendMessage', payload);

  // If Telegram upgraded a normal group to a supergroup, retry once with the new supergroup ID
  if (!res.ok && res.migrateToChatId) {
    res = await callTelegramApi(
      'sendMessage',
      Object.assign({}, payload, { chat_id: res.migrateToChatId })
    );
    if (res.ok) {
      res.migratedToChatId = res.migrateToChatId;
    }
  }
  return res;
}

async function sendTelegramReport(validatedData, targetChatId = null) {
  const chatId = targetChatId || config.telegram.chatId;
  if (!config.telegram.botToken || !chatId) {
    return {
      ok: false,
      error: 'Telegram Bot Token or Chat ID is missing in server configuration.'
    };
  }

  const html = buildTelegramMessageHtml(validatedData);
  if (html.length > TELEGRAM_MAX_LENGTH) {
    return {
      ok: false,
      error: `Formatted message exceeds Telegram's ${TELEGRAM_MAX_LENGTH}-character limit (${html.length} chars).`
    };
  }

  const res = await sendSingleMessageWithMigrationRetry(chatId, html, {
    parse_mode: 'HTML',
    disable_web_page_preview: true
  });

  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  return {
    ok: true,
    messageId: res.result && res.result.message_id ? res.result.message_id : null
  };
}

async function sendTelegramReportToGroups(validatedData, targets) {
  if (!config.telegram.botToken) {
    return {
      ok: false,
      error: 'Telegram Bot Token is missing in server configuration.'
    };
  }

  const html = buildTelegramMessageHtml(validatedData);
  if (html.length > TELEGRAM_MAX_LENGTH) {
    return {
      ok: false,
      error: `Formatted message exceeds Telegram's ${TELEGRAM_MAX_LENGTH}-character limit (${html.length} chars).`
    };
  }

  const results = await Promise.all(
    targets.map(async (target) => {
      const res = await sendSingleMessageWithMigrationRetry(target.chatId, html, {
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
      return {
        id: target.id,
        name: target.name,
        ok: res.ok,
        messageId: res.ok && res.result ? res.result.message_id : null,
        error: res.ok ? null : res.error
      };
    })
  );

  const succeeded = results.filter((r) => r.ok).length;
  const failed = results.length - succeeded;

  return {
    ok: succeeded > 0,
    total: results.length,
    succeeded,
    failed,
    results
  };
}

async function testTelegramConnection({ sendPing = false, lang = 'km' } = {}) {
  const me = await callTelegramApi('getMe');
  if (!me.ok) {
    return { ok: false, step: 'getMe', error: me.error };
  }

  const botUsername = me.result && me.result.username ? me.result.username : 'unknown';
  const botFirstName = me.result && me.result.first_name ? me.result.first_name : 'Bot';

  if (!sendPing) {
    return {
      ok: true,
      bot: { username: botUsername, firstName: botFirstName },
      pingSent: false,
      chatTitle: null
    };
  }

  if (!config.telegram.chatId) {
    return {
      ok: true,
      bot: { username: botUsername, firstName: botFirstName },
      pingSent: false,
      pingError: lang === 'en'
        ? 'No default TELEGRAM_CHAT_ID configured in .env.'
        : 'មិនទាន់បានកំណត់ TELEGRAM_CHAT_ID ក្នុង .env ទេ។'
    };
  }

  const pingText = lang === 'en'
    ? '🔔 Security Test: School Report Bot is securely connected from the server!'
    : '🔔 តេស្តការតភ្ជាប់សុវត្ថិភាព៖ School Report Bot បានភ្ជាប់ពី Server មកកាន់គ្រុបនេះដោយជោគជ័យ!';

  const ping = await sendSingleMessageWithMigrationRetry(config.telegram.chatId, pingText);

  if (!ping.ok) {
    return {
      ok: true,
      bot: { username: botUsername, firstName: botFirstName },
      pingSent: false,
      pingError: ping.error
    };
  }

  return {
    ok: true,
    bot: { username: botUsername, firstName: botFirstName },
    pingSent: true,
    chatTitle: (ping.result && ping.result.chat && ping.result.chat.title) || null
  };
}

module.exports = {
  escapeTelegramHtml,
  buildTelegramMessageHtml,
  sendTelegramReport,
  sendTelegramReportToGroups,
  testTelegramConnection
};
