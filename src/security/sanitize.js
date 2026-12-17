'use strict';

const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_LANGS = new Set(['km', 'en', 'both']);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanSingleLine(value, maxLen = 120) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanMultiLine(value, maxLen = 1500) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizeUsername(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function validateUsername(raw) {
  const username = normalizeUsername(raw);
  if (!USERNAME_REGEX.test(username)) {
    return {
      valid: false,
      username,
      errorKm: 'ឈ្មោះអ្នកប្រើត្រូវមាន ៣-៣២ តួអក្សរ (a-z, 0-9, ., _, -)។',
      errorEn: 'Username must be 3-32 characters using letters, numbers, dot, underscore, or hyphen.'
    };
  }
  return { valid: true, username };
}

function validateDateString(raw) {
  if (typeof raw !== 'string' || !DATE_REGEX.test(raw.trim())) return null;
  const [y, m, d] = raw.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

function validateReportPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid request body.' };
  }

  const formattedDate = validateDateString(body.reportDate);
  if (!formattedDate) {
    return { valid: false, error: 'Invalid report date format (expected YYYY-MM-DD).' };
  }

  const teacherName = cleanSingleLine(body.teacherName, 120);
  if (!teacherName) {
    return { valid: false, error: 'Teacher name is required.' };
  }

  const gradeKm = cleanSingleLine(body.gradeKm, 120);
  const gradeEn = cleanSingleLine(body.gradeEn, 120) || gradeKm;
  if (!gradeKm) {
    return { valid: false, error: 'Class / Grade is required.' };
  }

  const studentKm = cleanSingleLine(body.studentKm, 140);
  const studentEn = cleanSingleLine(body.studentEn, 140) || studentKm;
  if (!studentKm) {
    return { valid: false, error: 'Student target is required.' };
  }

  const subjectKm = cleanSingleLine(body.subjectKm, 120);
  const subjectEn = cleanSingleLine(body.subjectEn, 120) || subjectKm;
  if (!subjectKm) {
    return { valid: false, error: 'Subject is required.' };
  }

  const msgLang = typeof body.msgLang === 'string' ? body.msgLang.trim() : 'km';
  if (!ALLOWED_LANGS.has(msgLang)) {
    return { valid: false, error: 'Unsupported message language.' };
  }

  const dailyReport = cleanMultiLine(body.dailyReport, 1500);
  if (!dailyReport) {
    return { valid: false, error: 'Daily report content is required.' };
  }

  const homework = cleanMultiLine(body.homework, 1500);
  if (!homework) {
    return { valid: false, error: 'Homework content is required.' };
  }

  const isCustomGrade = Boolean(body.isCustomGrade);
  const isCustomSubject = Boolean(body.isCustomSubject);
  const forceDemo = Boolean(body.forceDemo);

  return {
    valid: true,
    data: {
      reportDate: body.reportDate.trim(),
      formattedDate,
      teacherName,
      gradeKm,
      gradeEn,
      isCustomGrade,
      studentKm,
      studentEn,
      subjectKm,
      subjectEn,
      isCustomSubject,
      msgLang,
      dailyReport,
      homework,
      forceDemo
    }
  };
}

module.exports = {
  escapeHtml,
  cleanSingleLine,
  cleanMultiLine,
  normalizeUsername,
  validateUsername,
  validateDateString,
  validateReportPayload
};
