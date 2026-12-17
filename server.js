'use strict';

// Express import at entrypoint ensures Vercel's native Express builder detects server.js cleanly
const express = require('express');
const { config, getTelegramPublicStatus } = require('./src/config');
const { userStore } = require('./src/services/userStore');
const { createApp } = require('./src/app');

void express;

const app = createApp();

if (require.main === module) {
  const server = app.listen(config.port, '0.0.0.0', () => {
    const tg = getTelegramPublicStatus();
    console.log('==============================================================');
    console.log(' School Telegram Report System (Secure Server)');
    console.log(` Listening on: http://0.0.0.0:${config.port} (local: http://localhost:${config.port})`);
    console.log(` Environment : ${config.isProduction ? 'production' : 'development'}`);
    console.log(` User Source : ${userStore.getSource()} (writable: ${userStore.isWritable()})`);
    console.log(` Telegram    : Token=${tg.tokenConfigured ? 'Configured' : 'Missing'} | ChatID=${tg.chatIdConfigured ? 'Configured' : 'Optional/Missing'}`);
    if (!userStore.hasAnyUsers()) {
      console.warn(' [!] No accounts found yet. Run "npm run setup" or set USERS_JSON / ADMIN_PASSWORD_HASH.');
    }
    console.log('==============================================================');
  });

  function shutdown(signal) {
    console.log(`[SERVER] Received ${signal}. Shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = app;
