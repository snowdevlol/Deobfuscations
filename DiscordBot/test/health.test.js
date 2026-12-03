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

test('the running commit is reported in the body, and not when it is unknown', async t => {
  let ready = true;
  const withCommit = await startHealthServer({ port: 0, isReady: () => ready, commit: 'D68157C4D21E1FFD895C9D7C4E7E0C2251611098' });
  t.after(() => new Promise(resolve => withCommit.close(resolve)));
  const portWith = withCommit.address().port;
  const reported = await request(portWith, '/healthz');
  assert.equal(reported.status, 200);
  assert.equal(reported.body, 'ok d68157c\n');
  ready = false;
  assert.equal((await request(portWith, '/healthz')).body, 'not ready d68157c\n');
  ready = true;

  const without = await startHealthServer({ port: 0, isReady: () => true, commit: 'not-a-sha' });
  t.after(() => new Promise(resolve => without.close(resolve)));
  assert.equal((await request(without.address().port, '/healthz')).body, 'ok\n');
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
  assert.equal(railway.deploy.sleepApplication, false);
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


test('watchdog tolerates brief disconnects and restarts only on prolonged unready state', () => {
  const { startReadinessWatchdog } = require('../src/watchdog');
  let time = 0, ready = false, tick, cleared = false, restarts = 0;
  const stop = startReadinessWatchdog({ isReady: () => ready, onTimeout: () => restarts++, now: () => time,
    intervalMs: 10, graceMs: 100, setIntervalFn: fn => (tick = fn, 123), clearIntervalFn: id => { assert.equal(id, 123); cleared = true; } });
  time = 90; tick(); assert.equal(restarts, 0);
  ready = true; time = 95; tick();
  ready = false; time = 100; tick();
  time = 199; tick(); assert.equal(restarts, 0);
  time = 200; tick(); tick(); assert.equal(restarts, 1);
  stop(); assert.equal(cleared, true);
});

test('watchdog fires with a real timer after persistent unready state', async () => {
  const { startReadinessWatchdog } = require('../src/watchdog');
  let stop;
  await new Promise((resolve, reject) => {
    const fail = setTimeout(() => { stop(); reject(new Error('watchdog did not fire')); }, 1500);
    stop = startReadinessWatchdog({ isReady: () => false, intervalMs: 10, graceMs: 30,
      onTimeout: () => { clearTimeout(fail); stop(); resolve(); } });
  });
});

test('shard reconnection changes readiness even when discord.js aggregate remains ready', () => {
  const { EventEmitter } = require('node:events');
  const { trackDiscordReadiness } = require('../src/watchdog');
  const client = new EventEmitter();
  client.isReady = () => true;
  const log = { log() {}, warn() {} };
  const ready = trackDiscordReadiness(client, log);
  assert.equal(ready(), true);
  client.emit('shardReconnecting', 0);
  assert.equal(ready(), false);
  client.emit('shardResume', 0);
  assert.equal(ready(), true);
  client.emit('shardDisconnect', { code: 4004 }, 0);
  assert.equal(ready(), false);
  client.emit('shardReady', 0);
  assert.equal(ready(), true);
});
