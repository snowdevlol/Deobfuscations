'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Diagnostic only. Railway may not expose a commit SHA in every deployment;
// never treat the environment variable as proof of the image's contents.
function deploymentInfo({ env = process.env, readFile = fs.readFileSync } = {}) {
  const rawCommit = env.RAILWAY_GIT_COMMIT_SHA || '';
  const commit = /^[a-f0-9]{40}$/i.test(rawCommit) ? rawCommit.toLowerCase() : 'unavailable';
  let revision = 'unavailable';
  try {
    const root = path.resolve(env.TOOLS_ROOT || path.join(__dirname, '../..'));
    const source = readFile(path.join(root, 'ExFuscator', 'decompile.py'), 'utf8');
    const match = /^-- EXF LIFTER REVISION: (\d{1,6})$/m.exec(source);
    if (match) revision = match[1];
  } catch {
    // Missing tools must not stop the Discord client or other engines.
  }
  return `Deployment commit: ${commit}; ExFuscator lifter revision: ${revision}`;
}

module.exports = { deploymentInfo };
