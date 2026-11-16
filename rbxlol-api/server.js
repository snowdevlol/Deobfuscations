'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { detectEngine } = require('./route');

const PORT = process.env.PORT ? Number(process.env.PORT) : 8081;
const MAX_BODY = 5 * 1024 * 1024;
const DEOBF = path.join(__dirname, '..', 'rbx.lol', 'deobfuscate.py');
const PYTHON = process.env.PYTHON || 'python3';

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
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function runPython(srcBuf) {
  return new Promise((resolve) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rbxlol-'));
    const input = path.join(dir, 'in.lua');
    const output = path.join(dir, 'out.lua');
    fs.writeFileSync(input, srcBuf);
    const child = spawn(PYTHON, [DEOBF, input, '-o', output], { cwd: path.dirname(DEOBF) });
    let err = '';
    child.stderr.on('data', (c) => { err += c; });
    child.on('error', (e) => {
      cleanup(dir);
      resolve({ ok: false, status: 500, body: { ok: false, error: 'spawn_failed', detail: e.message } });
    });
    child.on('close', (code) => {
      if (code === 0 && fs.existsSync(output)) {
        const out = fs.readFileSync(output);
        cleanup(dir);
        resolve({ ok: true, status: 200, body: { ok: true, code: out.toString('utf8') } });
        return;
      }
      cleanup(dir);
      const msg = (err || '').trim().split('\n').pop() || 'unknown error';
      resolve({ ok: false, status: 422, body: { ok: false, error: 'not_supported', detail: msg } });
    });
  });
}

function cleanup(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    json(res, 200, { ok: true, engine: 'rbxlol-python' });
    return;
  }
  if (req.method === 'POST' && (req.url === '/deobfuscate' || req.url === '/')) {
    readBody(req)
      .then((srcBuf) => {
        const engine = detectEngine(srcBuf.toString('latin1'));
        if (engine === 'wearedevs') {
          json(res, 422, { ok: false, error: 'wrong_engine', detail: 'Prometheus/WeAreDevs signature: not an rbx.lol file' });
          return;
        }
        return runPython(srcBuf).then((r) => {
          json(res, r.status, r.body);
        });
      })
      .catch((e) => json(res, 400, { ok: false, error: 'bad_request', detail: e.message }));
    return;
  }
  json(res, 404, { ok: false, error: 'not_found' });
});

server.listen(PORT, () => {
  process.stdout.write('rbx.lol deobf service on :' + PORT + '\n');
});
