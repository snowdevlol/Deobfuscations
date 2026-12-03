'use strict';

const http = require('node:http');

// This server exposes no bot commands, credentials, or engine endpoints.
// Readiness reflects Discord's own client state; Railway probes only at deploy.
// The commit is repeated in the body because "the fix is merged" and "the fix is
// running" are different claims, and this is the one place a running service can
// answer the second one: `/healthz` says `ok d68157c` for the commit it was built
// from. Nothing but a short SHA is added.
function startHealthServer({ port, isReady, commit }) {
  const suffix = typeof commit === 'string' && /^[a-f0-9]{7,40}$/i.test(commit)
    ? ` ${commit.slice(0, 7).toLowerCase()}`
    : '';
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be a valid TCP port.');
  if (typeof isReady !== 'function') throw new TypeError('isReady callback required');
  const server = http.createServer((req, res) => {
    const pathname = (req.url || '').split('?')[0];
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8', allow: 'GET, HEAD' });
      return res.end();
    }
    if (pathname !== '/healthz') {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('not found\n');
    }
    let ready = false;
    try { ready = isReady() === true; } catch { /* report unready */ }
    res.writeHead(ready ? 200 : 503, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(ready ? `ok${suffix}\n` : `not ready${suffix}\n`);
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 6000;
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      server.removeListener('error', reject);
      resolve(server);
    });
  });
}

module.exports = { startHealthServer };
