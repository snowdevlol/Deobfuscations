'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {runIronBrew2} = require('../src/ironbrew2');
const {buildResultContainer} = require('../src/components');
const {t} = require('../src/i18n');
const root = path.resolve(__dirname, '../..');
const input = path.join(root, 'IronBrew2/tests/fixtures/descriptor/trusted.obfuscated.lua');
async function temporary(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ib2-alt-test-'));
  try { return await fn(dir); } finally { fs.rmSync(dir, {recursive:true, force:true}); }
}
const reject = () => { throw Object.assign(new Error('unsupported'), {code:'ENGINE_EXIT', exitCode:2, stderr:''}); };

test('Discord displays the unverified warning next to the alternative file', () => {
  const note=t('status_ironbrew2_alternative_note','en');
  const card=buildResultContainer({engine:'ironbrew2',success:true,reviewWarning:true,note},'en',t,['out.lua'])[0].toJSON();
  const json=JSON.stringify(card);
  assert.match(json,/Unverified alternative-engine candidate/);
  assert.match(json,/placeholder instructions/);
  assert.match(json,/attachment:\/\/out.lua/);
});

test('upstream CLI is preferred and returns an explicitly unverified candidate', async () => temporary(async dir => {
  const exe = path.join(dir, 'engine'), jar = path.join(dir, 'unluac.jar');
  fs.writeFileSync(exe, 'stub'); fs.writeFileSync(jar, 'stub');
  let calls = 0, alt;
  const out = path.join(dir, 'out.lua');
  const result = await runIronBrew2(input, out, {tmpDir:dir, paths:{ironbrewAlternative:exe,unluacJar:jar},
    runProcess:async (cmd,args,opts) => {
      calls++; alt = {cmd,args,opts};
      const outputDir=args.at(-1); fs.mkdirSync(outputDir);
      fs.writeFileSync(path.join(outputDir,'input_deobfuscated.lua'), 'return "candidate"\n');
      return {stdout:'',stderr:''};
    }});
  assert.equal(calls,1); assert.equal(alt.cmd,'/usr/bin/prlimit');
  assert.ok(alt.args.includes('--arena-upstream')); assert.ok(alt.args.includes('--as=6442450944'));
  assert.equal(alt.opts.env.UNLUAC_JAR,jar); assert.equal(alt.opts.env.DISCORD_TOKEN,undefined);
  assert.equal(result.unverifiedAlternative,true); assert.equal(result.syntax,'lua51');
  assert.equal(fs.readFileSync(out,'utf8'),'return "candidate"\n');
  assert.equal(fs.existsSync(alt.opts.cwd),false);
}));

test('partial upstream output and Latin-1 bytes are retained and marked unverified', async () => temporary(async dir => {
  const exe=path.join(dir,'engine'), jar=path.join(dir,'unluac.jar'); fs.writeFileSync(exe,''); fs.writeFileSync(jar,'');
  const bytes=Buffer.from([0x72,0x65,0x74,0x75,0x72,0x6e,0x20,0x28,0xe9]);
  const out=path.join(dir,'out.lua');
  const result=await runIronBrew2(input,out,{tmpDir:dir,paths:{ironbrewAlternative:exe,unluacJar:jar},
    runProcess:async (_cmd,args) => {fs.mkdirSync(args.at(-1));fs.writeFileSync(path.join(args.at(-1),'input_deobfuscated.lua'),bytes);return {stdout:''};}});
  assert.deepEqual(fs.readFileSync(out),bytes); assert.equal(result.unverifiedAlternative,true);
  assert.equal(result.syntax,undefined);
}));

test('failed or missing upstream file falls back to the established engine', async () => temporary(async dir => {
  const exe=path.join(dir,'engine'), jar=path.join(dir,'unluac.jar'); fs.writeFileSync(exe,''); fs.writeFileSync(jar,'');
  for (const mode of ['failure','missing','symlink']) {
    const out=path.join(dir,`out-${mode}.lua`); let calls=0, work;
    const result=await runIronBrew2(input,out,{tmpDir:dir,paths:{ironbrewAlternative:exe,unluacJar:jar},
      runProcess:async (_cmd,args,opts) => {
        if (++calls===1) {
          work=opts.cwd;
          if(mode==='failure') return reject();
          if(mode==='symlink') { fs.mkdirSync(args.at(-1)); fs.symlinkSync(input,path.join(args.at(-1),'input_deobfuscated.lua')); }
          return {stdout:'',stderr:''};
        }
        return {stdout:'return 1\n'};
      }});
    assert.equal(result.unverifiedAlternative,false); assert.equal(calls,2);
    assert.equal(fs.readFileSync(out,'utf8'),'return 1\n'); assert.equal(fs.existsSync(work),false);
  }
}));
