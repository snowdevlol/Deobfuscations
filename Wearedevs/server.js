'use strict';

const http = require('http');
const { deobfuscate, NotPrometheusError } = require('./engine/src/index');
const { detectEngine } = require('./route');

const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;
const MAX_BODY = 5 * 1024 * 1024;

function json(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('latin1')));
    req.on('error', reject);
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    json(res, 200, { ok: true, engine: 'prometheus-wearedevs' });
    return;
  }
  if (req.method === 'POST' && (req.url === '/deobfuscate' || req.url === '/')) {
    readBody(req)
      .then((source) => {
        const engine = detectEngine(source);
        if (engine === 'rbxlol') {
          json(res, 422, { ok: false, error: 'wrong_engine', detail: 'rbx.lol file: use the rbx.lol pipeline' });
          return;
        }
        try {
          const result = deobfuscate(source, { name: 'script.lua' });
          json(res, 200, { ok: true, code: result.code, notes: result.notes, warnings: result.warnings, stats: result.stats });
        } catch (e) {
          if (e instanceof NotPrometheusError) {
            json(res, 422, { ok: false, error: 'not_supported', detail: e.message });
          } else {
            json(res, 500, { ok: false, error: 'failed', detail: e.message });
          }
        }
      })
      .catch((e) => json(res, 400, { ok: false, error: 'bad_request', detail: e.message }));
    return;
  }
  json(res, 404, { ok: false, error: 'not_found' });
});

server.listen(PORT, () => {
  process.stdout.write('wearedevs deobf service on :' + PORT + '\n');
});
