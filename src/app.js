'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { config } = require('./config');
const { ensureCsrfCookie } = require('./security/csrf');
const { createRateLimiter } = require('./security/rateLimit');
const {
  noStoreHeaders,
  resolveAuthenticatedUser,
  requireAuthPage
} = require('./middleware/auth');
const { createAuthRouter } = require('./routes/authRoutes');
const { createReportRouter } = require('./routes/reportRoutes');
const { createAdminRouter } = require('./routes/adminRoutes');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  if (config.trustProxy !== false) {
    app.set('trust proxy', config.trustProxy);
  }

  // Strict HTTP Security Headers
  const cspDirectives = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"]
  };
  if (!config.isProduction) {
    cspDirectives.upgradeInsecureRequests = null;
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: cspDirectives
      },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: config.isProduction
        ? { maxAge: 31536000, includeSubDomains: true, preload: false }
        : false,
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      crossOriginEmbedderPolicy: false
    })
  );

  // Additional hardening headers
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    return next();
  });

  // Strict JSON body parsing with DoS size cap
  app.use(express.json({ limit: '32kb', strict: true }));

  // Malformed JSON handler
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ ok: false, error: 'Malformed JSON body.' });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ ok: false, error: 'Request payload too large.' });
    }
    return next(err);
  });

  // General API rate limiter
  const apiRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 120,
    keyPrefix: 'api_global',
    message: 'Too many API requests. Please slow down.'
  });
  app.use('/api', apiRateLimiter);

  // Static public assets ONLY (CSS/JS; NO HTML views inside public/)
  app.use(
    express.static(path.resolve(__dirname, '../public'), {
      dotfiles: 'deny',
      index: false,
      etag: true,
      maxAge: config.isProduction ? '1h' : 0
    })
  );

  // Healthcheck for hosting providers (Render, Railway, Docker)
  app.get('/healthz', (req, res) => {
    res.json({ ok: true });
  });

  // Avoid noisy browser 404 on /favicon.ico
  app.get('/favicon.ico', (req, res) => {
    res.status(204).end();
  });

  const viewsDir = path.resolve(__dirname, '../views');
  const loginPath = path.join(viewsDir, 'login.html');
  const dashboardPath = path.join(viewsDir, 'dashboard.html');
  const stripAdminHtml = (html) =>
    html.replace(/<!--\s*ADMIN_ONLY_START\s*-->[\s\S]*?<!--\s*ADMIN_ONLY_END\s*-->/g, '');

  const cachedLoginHtml = config.isProduction ? fs.readFileSync(loginPath, 'utf8') : null;
  const cachedDashboardFull = config.isProduction ? fs.readFileSync(dashboardPath, 'utf8') : null;
  const cachedDashboardTeacher = cachedDashboardFull ? stripAdminHtml(cachedDashboardFull) : null;

  // Public Login Page (NEVER auto-redirects into dashboard — always requires explicit sign-in)
  app.get('/login', noStoreHeaders, (req, res) => {
    ensureCsrfCookie(req, res);
    res.type('html');
    if (config.isProduction) {
      return res.send(cachedLoginHtml);
    }
    return res.send(fs.readFileSync(loginPath, 'utf8'));
  });

  // Server-gated Dashboard Page with Server-Side RBAC HTML stripping:
  // Teachers NEVER receive Admin button/panel HTML at all!
  app.get('/', requireAuthPage, (req, res) => {
    res.type('html');
    const isAdmin = Boolean(req.user && req.user.role === 'admin');
    if (config.isProduction) {
      return res.send(isAdmin ? cachedDashboardFull : cachedDashboardTeacher);
    }
    const freshFull = fs.readFileSync(dashboardPath, 'utf8');
    return res.send(isAdmin ? freshFull : stripAdminHtml(freshFull));
  });

  // API Routes
  const authRouter = createAuthRouter();
  const reportRouter = createReportRouter();
  const adminRouter = createAdminRouter();

  app.use('/api/auth', authRouter);
  app.use('/api/reports', reportRouter);
  app.use('/api/admin', adminRouter);

  // 404 Handler
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ ok: false, error: 'API endpoint not found.' });
    }
    return res.status(404).send('Not Found');
  });

  // Fail-safe Error Handler (never leaks internal stack traces)
  app.use((err, req, res, _next) => {
    if (!config.isTest) {
      console.error('[SERVER ERROR]', err && err.message ? err.message : err);
    }
    if (res.headersSent) return;
    if (req.path.startsWith('/api/')) {
      return res.status(500).json({ ok: false, error: 'Internal server error.' });
    }
    return res.status(500).send('Internal Server Error');
  });

  app._resetAllRateLimits = () => {
    apiRateLimiter.resetAll();
    authRouter._resetRateLimits();
    reportRouter._resetRateLimits();
    adminRouter._resetRateLimits();
  };

  return app;
}

module.exports = { createApp };
