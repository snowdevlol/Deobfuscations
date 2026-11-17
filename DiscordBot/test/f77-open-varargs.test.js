'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { F77_LUAC51: luac, F77_LUA51: lua51, F77_LUA52: lua52, F77_LUAU: luau, UNLUAC_JAR: jar } = process.env;
test('source-built unluac preserves open vararg forwarding including zero, nil and many values',
  { skip: !(luac && lua51 && lua52 && luau && jar) }, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-vararg-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const source = 'return function(...) return ... end\n';
    const src = path.join(dir, 'in.lua'), bc = path.join(dir, 'in.luac');
    fs.writeFileSync(src, source);
    execFileSync(luac, ['-s', '-o', bc, src]);
    const recovered = execFileSync(process.env.F77_JAVA || 'java', ['-jar', jar, bc], { encoding: 'utf8' });
    assert.match(recovered, /return \.\.\./);
    const harness = `
local function inspect(...)
  print(select('#', ...))
  for i = 1, select('#', ...) do print(i, select(i, ...)) end
end
inspect(f())
inspect(f(nil))
inspect(f(1, nil, 3, 4, 5, 6, 7, 8, 9, 10))
`;
    const wrap = body => 'local f = (function()\n' + body + '\nend)()\n' + harness;
    const original = path.join(dir, 'original.lua'), output = path.join(dir, 'output.lua');
    fs.writeFileSync(original, wrap(source)); fs.writeFileSync(output, wrap(recovered));
    for (const runtime of [lua51, lua52, luau]) {
      const run = file => execFileSync(runtime, [file], { encoding: 'utf8' });
      assert.equal(run(output), run(original), runtime);
    }
  });
