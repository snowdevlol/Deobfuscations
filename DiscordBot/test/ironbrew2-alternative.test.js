'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {runIronBrew2} = require('../src/ironbrew2');
const root = path.resolve(__dirname, '../..');
const input = path.join(root, 'IronBrew2/tests/fixtures/descriptor/trusted.obfuscated.lua');
async function temporary(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ib2-alt-test-'));
  try { return await fn(dir); } finally { fs.rmSync(dir, {recursive:true, force:true}); }
}
const reject = () => { throw Object.assign(new Error('unsupported'), {code:'ENGINE_EXIT', exitCode:2, stderr:''}); };

test('restricted fallback is invoked after a rejected primary candidate', async () => temporary(async dir => {
  const exe = path.join(dir, 'engine'), jar = path.join(dir, 'unluac.jar');
  fs.writeFileSync(exe, 'stub'); fs.writeFileSync(jar, 'stub');
  let calls = 0, alt;
  const out = path.join(dir, 'out.lua');
  const result = await runIronBrew2(input, out, {tmpDir:dir, paths:{ironbrewAlternative:exe,unluacJar:jar},
    runProcess:async (cmd,args,opts) => {
      if (++calls === 1) return reject();
      alt = {cmd,args,opts};
      fs.writeFileSync(path.join(opts.cwd,'candidate.lua'), 'return "safe candidate"\n');
      return {stdout:'',stderr:''};
    }});
  assert.equal(calls,2); assert.equal(alt.cmd,'/usr/bin/prlimit');
  assert.ok(alt.args.includes('--arena')); assert.ok(alt.args.includes('--as=6442450944'));
  assert.equal(alt.opts.env.UNLUAC_JAR,jar); assert.equal(alt.opts.env.DISCORD_TOKEN,undefined);
  assert.equal(result.syntax,'lua51'); assert.equal(fs.readFileSync(out,'utf8'),'return "safe candidate"\n');
  assert.equal(fs.existsSync(alt.opts.cwd),false);
}));

test('failed, absent, partial or invalid fallback never becomes a candidate', async () => temporary(async dir => {
  const exe=path.join(dir,'engine'), jar=path.join(dir,'unluac.jar'); fs.writeFileSync(exe,''); fs.writeFileSync(jar,'');
  for (const mode of ['failure','missing','invalid','unresolved','symlink']) {
    const out=path.join(dir,`out-${mode}.lua`); let calls=0, work;
    await assert.rejects(runIronBrew2(input,out,{tmpDir:dir,paths:{ironbrewAlternative:exe,unluacJar:jar},
      runProcess:async (_cmd,_args,opts) => {
        if (++calls===1) return reject(); work=opts.cwd;
        if (mode==='failure') return reject();
        if (mode==='invalid') fs.writeFileSync(path.join(work,'candidate.lua'),'return (');
        if (mode==='unresolved') fs.writeFileSync(path.join(work,'candidate.lua'),'return L0_0');
        if (mode==='symlink') fs.symlinkSync(input,path.join(work,'candidate.lua'));
        return {stdout:'',stderr:''};
      }}), error => ['IRONBREW2_FAILED','IRONBREW2_UNSUPPORTED'].includes(error.code));
    assert.equal(fs.existsSync(out),false); assert.equal(fs.existsSync(work),false);
  }
}));
