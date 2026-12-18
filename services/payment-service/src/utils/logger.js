'use strict';
const pino = require('pino');
const { name } = require('../../package.json');

module.exports = pino({ name, level: process.env.LOG_LEVEL || 'info' });
