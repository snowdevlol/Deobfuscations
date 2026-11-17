'use strict';

const http = require('node:http');

// This server exposes no bot commands, credentials, or engine endpoints.
// Readiness reflects Discord's own client state; Railway probes only at deploy.
function startHealthServer({ port, isReady }) {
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
    return res.end(ready ? 'ok\n' : 'not ready\n');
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
