'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { startHealthServer } = require('../src/health');

function request(port, pathname, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: pathname, method, headers: { host: 'healthcheck.railway.app' } }, res => {
      let body = ''; res.setEncoding('utf8'); res.on('data', chunk => { body += chunk; }); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject); req.end();
  });
}

test('real health HTTP server reports Discord readiness and isolates unrelated routes', async t => {
  let ready = false;
  const server = await startHealthServer({ port: 0, isReady: () => ready });
  t.after(() => new Promise(resolve => server.close(resolve)));
  assert.equal(server.address().address, '0.0.0.0');
  const port = server.address().port;
  assert.equal((await request(port, '/healthz')).status, 503);
  ready = true;
  const result = await request(port, '/healthz');
  assert.equal(result.status, 200); assert.equal(result.body, 'ok\n');
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal((await request(port, '/healthz', 'HEAD')).status, 200);
  assert.equal((await request(port, '/anything')).status, 404);
  assert.equal((await request(port, '/healthz', 'POST')).status, 405);
  ready = false;
  assert.equal((await request(port, '/healthz')).status, 503);
});

test('health config fails closed on invalid ports and callback errors', async t => {
  assert.throws(() => startHealthServer({ port: -1, isReady: () => true }), /PORT/);
  assert.throws(() => startHealthServer({ port: 65536, isReady: () => true }), /PORT/);
  const server = await startHealthServer({ port: 0, isReady: () => { throw new Error('not available'); } });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const result = await request(server.address().port, '/healthz');
  assert.equal(result.status, 503); assert.doesNotMatch(result.body, /not available/);
});

test('Railway healthcheck matches the isolated listener and restart policy', () => {
  const railway = require('../../railway.json');
  assert.equal(railway.deploy.healthcheckPath, '/healthz');
  assert.equal(railway.deploy.restartPolicyType, 'ALWAYS');
  assert.equal(railway.build.dockerfilePath, 'DiscordBot/Dockerfile');
});

test('actual bot startup exposes readiness on PORT without authenticating in this test', async t => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { spawn } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-health-start-'));
  const preload = path.join(dir, 'fake-discord.js');
  const discordPath = require.resolve('discord.js');
  fs.writeFileSync(preload, `const {Client} = require(${JSON.stringify(discordPath)});\nClient.prototype.login = async function() { this.__ready = false; setTimeout(() => { this.__ready = true; }, 600); return 'fake'; };\nClient.prototype.isReady = function() { return this.__ready === true; };\n`);
  const reserve = await startHealthServer({ port: 0, isReady: () => false });
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  const child = spawn(process.execPath, ['--require', preload, path.join(__dirname, '../src/index.js')], {
    env: { PATH: process.env.PATH || '', PORT: String(port), DISCORD_TOKEN: 'test-only-token', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = ''; child.stderr.on('data', b => { stderr += b; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) { child.kill('SIGTERM'); await new Promise(resolve => child.once('exit', resolve)); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const deadline = Date.now() + 10000;
  let seenStarting = false, seenReady = false;
  while (Date.now() < deadline && !seenReady) {
    if (child.exitCode !== null) assert.fail(`bot exited early: ${stderr}`);
    try {
      const status = (await request(port, '/healthz')).status;
      if (status === 503) seenStarting = true;
      if (status === 200) seenReady = true;
    } catch (error) { if (error.code !== 'ECONNREFUSED') throw error; }
    if (!seenReady) await new Promise(resolve => setTimeout(resolve, 25));
  }
  assert.equal(seenStarting, true, 'health server must not claim readiness before Discord');
  assert.equal(seenReady, true, stderr);
});
