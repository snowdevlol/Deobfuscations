'use strict';

/**
 * GoofyScrator Dumper v14 — the bot side of the v14 engine.
 *
 * The engine is static first: `src/goofy-v14/decode.js` unwraps the packed program
 * graph and decrypts its constants with arithmetic only, and the submitted file is
 * never executed. What the payload *does* is then observed by replaying the
 * recovered driver in Arena Env, whose file system is in memory and whose network is
 * off — so an `os.execute`/`HttpPost` constant shows up as a call the simulated
 * environment has no target for, not as a command this host runs.
 *
 * Output policy: the recovered Lua and the report both pass through the same
 * credential scrubber as the rest of the bot's output, because a decrypted constant
 * can be a token.
 */

const fs = require('node:fs');
const path = require('node:path');
const { logSource, reportMarkdown } = require('./goofy-v14/logger');
const { scrubCredentials } = require('./credential-scrub');

const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30000;

function failure(code, message) {
  return Object.assign(new Error(message || code), { code });
}

// A delivered file must not become a map of this deployment: no bot directory, no
// tools root, no scratch path. None of them belong to the payload being analysed.
const BOT_PATHS = [
  path.resolve(__dirname, '..'),
  path.resolve(__dirname, '../..'),
  process.env.TOOLS_ROOT,
].filter(Boolean);

/** Strip a credential, a bot path or a scratch path from text we hand back. */
function redact(source) {
  let text = scrubCredentials(source);
  for (const botPath of BOT_PATHS) text = text.split(botPath).join('[bot path removed]');
  text = text.replace(/\/(?:tmp|var\/tmp)\/[\w.-]+/g, '[temp path removed]');
  return { text, redacted: text !== source };
}

async function runGoofyV14(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw failure('GOOFY_V14_FAILED', 'Input and output must differ.');
  const input = await fs.promises.readFile(inputPath);
  if (!input.length || input.includes(0) || input.length > MAX_INPUT_BYTES) throw failure('GOOFY_V14_FAILED', 'Invalid input.');

  let observation;
  try {
    observation = await logSource(input.toString('utf8'), {
      label: path.basename(inputPath),
      timeoutMs: Math.max(2000, Math.min(Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS, 120000)),
      trace: options.noTrace !== true,
      profile: options.profile,
    });
  } catch (error) {
    throw failure('GOOFY_V14_FAILED', String(error?.message || error).slice(0, 200));
  }
  if (observation.status !== 'decoded') throw failure('GOOFY_V14_UNSUPPORTED', observation.errorMessage || 'not a GoofyScrator v14 shell');
  if (!observation.recovered.trim()) throw failure('GOOFY_V14_UNSUPPORTED', 'no driver could be recovered');

  const recovered = redact(observation.recovered);
  await fs.promises.writeFile(outputPath, recovered.text, { mode: 0o600 });

  const reportPath = `${outputPath}.goofy-v14.report.md`;
  const report = redact(reportMarkdown([observation], { generatedAt: options.generatedAt }));
  await fs.promises.writeFile(reportPath, report.text, { mode: 0o600 });

  const statements = observation.driver.statements;
  return {
    stdout: '',
    stderr: '',
    size: Buffer.byteLength(recovered.text),
    provider: 'local',
    goofyV14: {
      shell: observation.shellVersion || 'v14',
      payloadBytes: observation.format.payloadBytes || 0,
      plainPayload: Boolean(observation.format.plainPayload),
      instructions: observation.format.instructions,
      constants: observation.format.constants,
      constantErrors: observation.format.constantErrors,
      statements: statements.length,
      unresolved: observation.driver.unresolved.length,
      writes: observation.trace?.envWrites?.length || 0,
      calls: observation.trace?.envCalls?.length || 0,
      prints: observation.trace?.prints?.length || 0,
      requests: observation.trace?.requests?.length || 0,
      traceStatus: observation.trace?.status || 'not_run',
      redacted: recovered.redacted || report.redacted,
    },
    goofyV14ReportPath: reportPath,
  };
}

module.exports = { runGoofyV14, redact };
