(function () {
  'use strict';

  var THEME_KEY = 'school_tg_theme_v1';

  function getPreferredTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) {
      // Ignore storage access errors
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  function applyTheme(theme) {
    var isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch (e) {
      // Ignore
    }
    window.dispatchEvent(new CustomEvent('school-theme-change', { detail: { theme: isDark ? 'dark' : 'light' } }));
  }

  // Apply immediately before first paint to prevent white flash
  applyTheme(getPreferredTheme());

  window.SchoolTheme = {
    get: function () {
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    },
    set: applyTheme,
    toggle: function () {
      applyTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
    }
  };
})();
