'use strict';

// Vercel Serverless Function entrypoint
const { createApp } = require('../src/app');

const app = createApp();

module.exports = app;
