'use strict';

const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

function positiveInteger(value, fallback, ceiling) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, ceiling);
}

function csvSet(value) {
  return new Set(String(value || '').split(',').map((part) => part.trim()).filter(Boolean));
}

module.exports = {
  token: process.env.DISCORD_TOKEN || '',
  allowedGuildIds: csvSet(process.env.ALLOWED_GUILD_IDS),
  allowedUserIds: csvSet(process.env.ALLOWED_USER_IDS),
  maxInputBytes: positiveInteger(process.env.MAX_INPUT_BYTES, 4 * 1024 * 1024, 8 * 1024 * 1024),
  maxOutputBytes: positiveInteger(process.env.MAX_OUTPUT_BYTES, 8 * 1024 * 1024, 16 * 1024 * 1024),
  processTimeoutMs: positiveInteger(process.env.PROCESS_TIMEOUT_MS, 150000, 180000),
  userCooldownMs: positiveInteger(process.env.USER_COOLDOWN_MS, 15000, 300000),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  geminiEndpoint: process.env.GEMINI_ENDPOINT || 'https://generativelanguage.googleapis.com/v1beta/models',
};
