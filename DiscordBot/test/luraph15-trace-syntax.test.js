'use strict';
// Trusted synthetic source only. The launcher is still required to isolate it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('trace preserves grouped concatenation used as a method receiver', {skip:process.platform !== 'linux'}, async t => {
  const root = path.resolve(__dirname, '../..');
  const engine = path.join(root, 'Luraph v15');
  try { for (const name of ['luau', 'luau-ast', 'luau-compile']) await fs.access(path.join(engine, 'deobf/bin', name)); }
  catch { return t.skip('patched Luau binaries not built'); }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-synthetic-'));
  t.after(() => fs.rm(dir, {recursive:true, force:true}));
  const namespace = spawnSync('/usr/bin/unshare', ['--user','--map-root-user','--mount','--net','--pid','--fork', '/bin/sh', '-c', 'mount -t tmpfs tmpfs "$1"', 'sh', dir], {timeout:5000});
  if (namespace.status !== 0) return t.skip('user namespaces or tmpfs mounts unavailable');
  const input = path.join(dir, 'source.luau'), output = path.join(dir, 'trace.luau');
  await fs.writeFile(input, 'local s=game:GetService("HttpService")\nlocal d=s:JSONDecode("{}")\nlocal v=tostring(d.first).."-left"..tostring(d.second).."-right"\nv:byte(1)\nprint("done")\n');
  const result = spawnSync(path.join(engine, 'run-isolated.sh'), [input,output], {encoding:'utf8',timeout:30000, env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin', TMPDIR:dir}});
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^LPH_V1:MODE=trace$/m);
  assert.match(result.stdout, /^LPH_V1:SYNTAX=valid$/m);
  const text = await fs.readFile(output, 'utf8');
  assert.match(text, /;\(tostring\(data\.first\).*\):byte\(1\)/);
  assert.match(text, /print\("done"\)/);
});
