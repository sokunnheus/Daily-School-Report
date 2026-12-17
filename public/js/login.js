(function () {
  'use strict';

  const LANG_KEY = 'school_tg_ui_lang_v1';
  const TAB_AUTH_KEY = 'school_tg_tab_uid_v1';

  // Always clear per-tab auth marker on the Login page so login is strictly explicit
  try {
    sessionStorage.removeItem(TAB_AUTH_KEY);
  } catch {
    // Ignore
  }

  const I18N = {
    km: {
      pageTitle: 'ចូលប្រើប្រព័ន្ធ • School Report Login',
      title: 'ប្រព័ន្ធផ្ញើរបាយការណ៍ប្រចាំថ្ងៃ',
      subtitle: 'ចូលគណនីគ្រូបង្រៀន ឬ Admin ដើម្បីបន្ត',
      lblUsername: 'ឈ្មោះអ្នកប្រើ (Username)',
      phUsername: 'admin ឬ teacher.sokha',
      lblPassword: 'ពាក្យសម្ងាត់ (Password)',
      show: 'បង្ហាញ',
      hide: 'លាក់',
      submit: 'ចូលប្រើប្រព័ន្ធ',
      submitting: 'កំពុងផ្ទៀងផ្ទាត់សុវត្ថិភាព...',
      securityNote: 'ការពារដោយ Server-Side Login, HttpOnly Session និង CSRF',
      setupTitle: '⚠️ មិនទាន់បានកំណត់គណនី Admin លើ Server',
      setupDesc: 'សូមរត់ "npm run setup" ក្នុង Terminal ឬកំណត់ ADMIN_USERNAME & ADMIN_PASSWORD_HASH (ឬ USERS_JSON) នៅលើ Hosting។',
      errEmpty: 'សូមបញ្ចូលឈ្មោះអ្នកប្រើ និងពាក្យសម្ងាត់!',
      errNetwork: 'មិនអាចតភ្ជាប់ទៅ Server បានទេ សូមពិនិត្យអ៊ីនធឺណិត ឬសាកល្បងម្តងទៀត។',
      idleNotice: '⏱️ ប្រព័ន្ធបានចាកចេញដោយស្វ័យប្រវត្តិ ដោយសារគ្មានសកម្មភាពរយៈពេល ៣០ នាទី ដើម្បីសុវត្ថិភាពគណនី។'
    },
    en: {
      pageTitle: 'Sign In • School Report System',
      title: 'Daily School Report System',
      subtitle: 'Sign in with your Teacher or Admin account',
      lblUsername: 'Username',
      phUsername: 'admin or teacher.sokha',
      lblPassword: 'Password',
      show: 'Show',
      hide: 'Hide',
      submit: 'Sign In',
      submitting: 'Verifying credentials...',
      securityNote: 'Protected by Server-Side Auth, HttpOnly Session & CSRF',
      setupTitle: '⚠️ No Admin Account Configured Yet',
      setupDesc: 'Run "npm run setup" in your terminal, or set ADMIN_USERNAME & ADMIN_PASSWORD_HASH (or USERS_JSON) in your Hosting Environment Variables.',
      errEmpty: 'Please enter both username and password.',
      errNetwork: 'Unable to reach the server. Please try again.',
      idleNotice: '⏱️ You were signed out automatically after 30 minutes of inactivity for security.'
    }
  };

  let uiLang = 'km';
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'km') uiLang = saved;
  } catch {
    // Ignore
  }

  const langKmBtn = document.getElementById('loginLangKmBtn');
  const langEnBtn = document.getElementById('loginLangEnBtn');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const themeIconSun = document.getElementById('themeIconSun');
  const themeIconMoon = document.getElementById('themeIconMoon');
  const loginForm = document.getElementById('loginForm');
  const usernameInput = document.getElementById('usernameInput');
  const passwordInput = document.getElementById('passwordInput');
  const togglePasswordBtn = document.getElementById('togglePasswordBtn');
  const loginSubmitBtn = document.getElementById('loginSubmitBtn');
  const uiLoginBtnText = document.getElementById('uiLoginBtnText');
  const loginErrorBox = document.getElementById('loginErrorBox');
  const setupNoticeBox = document.getElementById('setupNoticeBox');

  function getCookie(name) {
    const prefix = name + '=';
    const parts = document.cookie.split(';');
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i].trim();
      if (part.startsWith(prefix)) {
        return decodeURIComponent(part.slice(prefix.length));
      }
    }
    return '';
  }

  function showError(msg) {
    loginErrorBox.textContent = msg;
    loginErrorBox.classList.remove('hidden');
  }

  function clearError() {
    loginErrorBox.textContent = '';
    loginErrorBox.classList.add('hidden');
  }

  function applyLang() {
    const d = I18N[uiLang];
    document.documentElement.lang = uiLang;
    document.title = d.pageTitle;
    document.getElementById('uiLoginTitle').textContent = d.title;
    document.getElementById('uiLoginSubtitle').textContent = d.subtitle;
    document.getElementById('lblUsername').textContent = d.lblUsername;
    usernameInput.placeholder = d.phUsername;
    document.getElementById('lblPassword').textContent = d.lblPassword;
    togglePasswordBtn.textContent = passwordInput.type === 'password' ? d.show : d.hide;
    if (!loginSubmitBtn.disabled) {
      uiLoginBtnText.textContent = d.submit;
    }
    document.getElementById('uiSecurityNote').textContent = d.securityNote;
    document.getElementById('uiSetupTitle').textContent = d.setupTitle;
    document.getElementById('uiSetupDesc').textContent = d.setupDesc;

    if (uiLang === 'km') {
      langKmBtn.className = 'p-1.5 rounded-lg transition cursor-pointer bg-[#0088cc]/15 ring-2 ring-[#0088cc]';
      langEnBtn.className = 'p-1.5 rounded-lg transition cursor-pointer opacity-60 hover:opacity-100';
    } else {
      langEnBtn.className = 'p-1.5 rounded-lg transition cursor-pointer bg-[#0088cc]/15 ring-2 ring-[#0088cc]';
      langKmBtn.className = 'p-1.5 rounded-lg transition cursor-pointer opacity-60 hover:opacity-100';
    }
    syncThemeButton();
  }

  langKmBtn.addEventListener('click', () => {
    uiLang = 'km';
    try { localStorage.setItem(LANG_KEY, 'km'); } catch {}
    applyLang();
  });

  langEnBtn.addEventListener('click', () => {
    uiLang = 'en';
    try { localStorage.setItem(LANG_KEY, 'en'); } catch {}
    applyLang();
  });

  togglePasswordBtn.addEventListener('click', () => {
    const d = I18N[uiLang];
    if (passwordInput.type === 'password') {
      passwordInput.type = 'text';
      togglePasswordBtn.textContent = d.hide;
    } else {
      passwordInput.type = 'password';
      togglePasswordBtn.textContent = d.show;
    }
  });

  async function checkBootstrapStatus() {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const data = await res.json();
      // NEVER auto-redirect to dashboard from /login; always require explicit credentials
      if (data && data.setupRequired) {
        setupNoticeBox.classList.remove('hidden');
      }
    } catch {
      // Ignore network hiccup on initial check
    }
  }

  function showIdleReasonIfPresent() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('reason') === 'idle') {
        showError(I18N[uiLang].idleNotice);
      }
    } catch {
      // Ignore
    }
  }

  // Clear password field if browser restores /login from Back/Forward cache
  window.addEventListener('pageshow', () => {
    passwordInput.value = '';
    try { sessionStorage.removeItem(TAB_AUTH_KEY); } catch {}
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();
    const d = I18N[uiLang];
    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      showError(d.errEmpty);
      return;
    }

    loginSubmitBtn.disabled = true;
    uiLoginBtnText.textContent = d.submitting;

    try {
      let csrfToken = getCookie('tg_csrf_token');
      if (!csrfToken) {
        await fetch('/api/auth/me', { credentials: 'same-origin' });
        csrfToken = getCookie('tg_csrf_token');
      }

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken
        },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && data.user && data.user.id) {
        try {
          sessionStorage.setItem(TAB_AUTH_KEY, data.user.id);
        } catch {
          // Ignore
        }
        window.location.replace('/');
        return;
      }

      const message = uiLang === 'km'
        ? (data.errorKm || data.error || d.errEmpty)
        : (data.error || data.errorKm || d.errEmpty);
      showError(message);
      passwordInput.value = '';
      passwordInput.focus();
    } catch {
      showError(d.errNetwork);
    } finally {
      loginSubmitBtn.disabled = false;
      uiLoginBtnText.textContent = I18N[uiLang].submit;
    }
  });

  function syncThemeButton() {
    if (!themeToggleBtn || !window.SchoolTheme) return;
    const isDark = window.SchoolTheme.get() === 'dark';
    if (themeIconSun) themeIconSun.classList.toggle('hidden', !isDark);
    if (themeIconMoon) themeIconMoon.classList.toggle('hidden', isDark);
    themeToggleBtn.title = isDark
      ? (uiLang === 'km' ? 'ប្តូរទៅផ្ទៃភ្លឺ (Light Mode)' : 'Switch to Light Mode')
      : (uiLang === 'km' ? 'ប្តូរទៅផ្ទៃងងឹត (Dark Mode)' : 'Switch to Dark Mode');
  }

  if (themeToggleBtn && window.SchoolTheme) {
    themeToggleBtn.addEventListener('click', () => {
      window.SchoolTheme.toggle();
      syncThemeButton();
    });
  }

  applyLang();
  syncThemeButton();
  showIdleReasonIfPresent();
  checkBootstrapStatus();
})();
