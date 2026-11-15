'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DB_PATH = path.resolve(__dirname, '../data/user-languages.json');
const DEFAULT_LANGUAGE = 'en';
const SUPPORTED_LANGUAGES = new Set(['en', 'ar', 'rs']);

// Ensure the data directory exists
function ensureDataDir() {
  const dir = path.dirname(DB_PATH);
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // Directory may already exist or be read-only; operations below will surface errors
  }
}

// Read the entire database file
function readDatabase() {
  ensureDataDir();
  try {
    if (!fs.existsSync(DB_PATH)) return {};
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    return {};
  } catch {
    return {};
  }
}

// Write the entire database file atomically
function writeDatabase(data) {
  ensureDataDir();
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, DB_PATH);
}

// Get a user's language preference. Returns the default if not set or invalid.
function getUserLanguage(userId) {
  const db = readDatabase();
  const lang = db[String(userId)];
  if (typeof lang === 'string' && SUPPORTED_LANGUAGES.has(lang)) return lang;
  return DEFAULT_LANGUAGE;
}

// Set a user's language preference. Returns the language that was set.
function setUserLanguage(userId, language) {
  if (!SUPPORTED_LANGUAGES.has(language)) {
    throw new Error(`Unsupported language: ${language}`);
  }
  const db = readDatabase();
  db[String(userId)] = language;
  writeDatabase(db);
  return language;
}

// Remove a user's language preference (resets to default)
function removeUserLanguage(userId) {
  const db = readDatabase();
  delete db[String(userId)];
  writeDatabase(db);
}

// Get all tracked users (for debugging/admin purposes)
function getAllUsers() {
  return readDatabase();
}

module.exports = {
  DB_PATH,
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  getUserLanguage,
  setUserLanguage,
  removeUserLanguage,
  getAllUsers,
};
