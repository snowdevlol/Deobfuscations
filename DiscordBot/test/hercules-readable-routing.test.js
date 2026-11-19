'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runTool } = require('../src/tools');
const raw = `-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.
-- Status: PARTIAL_SUCCESS
local function candidate_entry(__herc_ambiguous_empty)
  return function()
    local Arena1
    local __herc_pc = 0
    while true do
      if __herc_pc == 0 then
        Arena1 = print
        Arena1("trusted synthetic")
        return __herc_ambiguous_empty
      else
        break
      end
    end
  end
end
`;
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'herc-readable-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.lua'), adapter = path.join(dir, 'adapter.py');
  fs.writeFileSync(input, '-- synthetic'); fs.writeFileSync(adapter, '# mocked');
  return { dir, input, output, adapter };
}
function engine(text) {
  return async (_cmd, args) => {
    fs.writeFileSync(args[4], text);
    throw Object.assign(new Error('partial'), { code: 'ENGINE_EXIT', exitCode: 2, stderr: 'HERCULES_V1:ERROR=CANDIDATE' });
  };
}
test('partial Hercules output retains raw candidate alongside readable candidate', async t => {
  const f = fixture(t);
  const options = { paths: { herculesAdapter: f.adapter }, tmpDir: f.dir, timeoutMs: 30000, runProcess: engine(raw) };
  const r = await runTool('hercules', f.input, f.output, options);
  assert.equal(fs.readFileSync(r.outputPath, 'utf8'), raw);
  assert.equal(r.partialKind, 'candidate');
  assert.ok(r.herculesReadableCandidate);
  const readable = fs.readFileSync(r.herculesReadableCandidate.outputPath, 'utf8');
  assert.match(readable, /^-- UNVERIFIED HERCULES CANDIDATE/);
  assert.match(readable, /candidate_entry\(__herc_ambiguous_empty/);
  assert.match(readable, /trusted synthetic/);
  assert.doesNotMatch(readable, /unknown empty value.*was replaced/);
  const withoutPlugin = await runTool('hercules', f.input, f.output, { ...options, skipHerculesDecompiler: true });
  assert.equal(withoutPlugin.herculesReadableCandidate, undefined);
  assert.equal(fs.readFileSync(withoutPlugin.outputPath, 'utf8'), raw);
});
test('unsupported readability transformation falls back to untouched partial', async t => {
  const f = fixture(t), malformed = '-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.\n-- Status: PARTIAL_SUCCESS\nnot valid lua !\n';
  const r = await runTool('hercules', f.input, f.output, { paths: { herculesAdapter: f.adapter }, tmpDir: f.dir, timeoutMs: 30000, runProcess: engine(malformed) });
  assert.equal(r.herculesReadableCandidate, undefined);
  assert.equal(fs.readFileSync(r.outputPath, 'utf8'), malformed);
  assert.equal(fs.existsSync(r.outputPath + '.readable.txt'), false);
});
