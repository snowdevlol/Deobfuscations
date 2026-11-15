'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DB_PATH = path.resolve(__dirname, '../data/user-languages.json');
const DEFAULT_LANGUAGE = 'en';
const SUPPORTED_LANGUAGES = new Set(['en', 'ar', 'rs']);

// In-memory fallback used when the data directory is not writable (e.g. some
// Docker/Railway deployments). Keeps the bot functional without persistence.
const MEMORY_DB = new Map();

// Track whether the filesystem database is available.
let fsDbAvailable = null;

// Ensure the data directory exists. Returns true if the filesystem is usable.
function ensureDataDir() {
  if (fsDbAvailable !== null) return fsDbAvailable;
  const dir = path.dirname(DB_PATH);
  try {
    fs.mkdirSync(dir, { recursive: true });
    // Probe write access.
    const probe = path.join(dir, '.write-probe');
    fs.writeFileSync(probe, 'ok', { encoding: 'utf8' });
    fs.unlinkSync(probe);
    fsDbAvailable = true;
    return true;
  } catch {
    fsDbAvailable = false;
    return false;
  }
}

// Read the entire database file. Falls back to in-memory map on failure.
function readDatabase() {
  if (!ensureDataDir()) {
    return Object.fromEntries(MEMORY_DB);
  }
  try {
    if (!fs.existsSync(DB_PATH)) return Object.fromEntries(MEMORY_DB);
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    if (!raw.trim()) return Object.fromEntries(MEMORY_DB);
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      // Merge with in-memory entries (memory takes precedence).
      return { ...parsed, ...Object.fromEntries(MEMORY_DB) };
    }
    return Object.fromEntries(MEMORY_DB);
  } catch {
    return Object.fromEntries(MEMORY_DB);
  }
}

// Write the entire database file atomically. Falls back to in-memory map.
function writeDatabase(data) {
  if (!ensureDataDir()) {
    // Persist everything in memory instead.
    for (const [key, value] of Object.entries(data)) MEMORY_DB.set(key, value);
    return;
  }
  const tmp = DB_PATH + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, DB_PATH);
    // Sync in-memory map as well.
    for (const [key, value] of Object.entries(data)) MEMORY_DB.set(key, value);
  } catch {
    // Last resort: keep in memory only.
    for (const [key, value] of Object.entries(data)) MEMORY_DB.set(key, value);
  }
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
  MEMORY_DB.delete(String(userId));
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
