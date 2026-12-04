'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('./process-runner');

// The v11 input is partly executed in Lupa. The requested engine path has no
// OS sandbox; its resource limits and reduced environment are not isolation.
async function runGoofy(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('Input and output must differ.'), {code:'GOOFY_FAILED'});
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname,'../..'));
  const engine = path.join(root, 'GoofyScrator');
  const deps = process.env.GOOFY_DEPS || path.join(engine, '.bot-deps');
  const sandbox = path.join(__dirname, 'goofy-sandbox.py');
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/python3.11')
      || !fs.existsSync(path.join(engine,'deobf.py')) || !fs.existsSync(path.join(engine,'bot_v11.py'))
      || !fs.existsSync(path.join(deps,'lupa')) || !fs.existsSync(path.join(deps,'luaparser'))) {
    throw Object.assign(new Error('Goofy engine or sandbox dependencies unavailable.'),{code:'GOOFY_UNAVAILABLE'});
  }
  await fs.promises.rm(outputPath,{force:true});
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'goofy-job-'));
  try {
    const input = await fs.promises.readFile(inputPath);
    if (!input.length || input.length > 1024*1024 || input.includes(0)) throw Object.assign(new Error('Invalid input.'),{code:'GOOFY_FAILED'});
    await fs.promises.mkdir(path.join(work,'engine'));
    await fs.promises.mkdir(path.join(work,'tmp'));
    for (const name of ['bot_v11.py','deobf.py','runner.py','lifter.py','flow.py','lua_parse.py','readable.py','readable_cleanup.py','scope_limit.py','sandbox.lua','requirements.txt','v11_codecs.py','v11_final_static.py','v11_final_lift.py','v11_final_candidate.py']) {
      await fs.promises.copyFile(path.join(engine,name),path.join(work,'engine',name));
    }
    await fs.promises.cp(deps,path.join(work,'deps'),{recursive:true,filter: src => !src.includes('__pycache__')});
    await fs.promises.writeFile(path.join(work,'input.lua'),input,{mode:0o600});
    let result;
    try {
      result = await runProcess('/usr/bin/python3.11',[sandbox,work,'--unconfined'],{cwd:work,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PYTHONNOUSERSITE:'1',PYTHONDONTWRITEBYTECODE:'1'},timeoutMs:Math.min(options.timeoutMs || 90000,90000),maxOutputBytes:1024*1024});
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      const stderr = cause.stderr || '';
      const code = /GOOFY_SANDBOX_UNAVAILABLE/.test(stderr) ? 'GOOFY_UNAVAILABLE'
        : /(?:^|\n)GOOFY_UNSUPPORTED_IIFE_PROFILE(?:\r?\n|$)/.test(stderr) ? 'GOOFY_UNSUPPORTED_PROFILE' : 'GOOFY_FAILED';
      throw Object.assign(new Error('Goofy analysis failed or is unsupported.'), {code,cause});
    }
    if (!/GOOFY_ENGINE_READY/.test(result.stderr)) throw Object.assign(new Error('Goofy engine did not initialize.'),{code:'GOOFY_UNAVAILABLE'});
    const output = path.join(work,'result.lua'), reportPath = path.join(work,'result.report.json');
    const stat = await fs.promises.lstat(output);
    if (!stat.isFile() || !stat.size || stat.size > (options.maxOutputBytes || 8*1024*1024)) throw Object.assign(new Error('Invalid Goofy output.'),{code:'GOOFY_FAILED'});
    const reportStat = await fs.promises.lstat(reportPath);
    if (!reportStat.isFile() || reportStat.size > 1024*1024) throw Object.assign(new Error('Invalid Goofy report.'),{code:'GOOFY_FAILED'});
    const report = JSON.parse(await fs.promises.readFile(reportPath,'utf8'));
    const data = await fs.promises.readFile(output);
    if (report.syntax_checked !== true) throw Object.assign(new Error('Incomplete Goofy result.'),{code:'GOOFY_FAILED'});
    if (report.partial_analysis === true && report.output_kind === 'v11-final-static-candidate') {
      if (!data.toString('utf8').startsWith('-- UNVERIFIED PARTIAL CANDIDATE; NOT THE ORIGINAL PROGRAM.\n')) throw Object.assign(new Error('Invalid partial candidate.'),{code:'GOOFY_FAILED'});
      await fs.promises.writeFile(outputPath,data,{mode:0o600});
      return {stdout:'',stderr:'',size:data.length,provider:'local',partialAnalysis:true,partialKind:'goofy-final-candidate',outputPath};
    }
    if (report.partial_analysis || !(report.functions > 0) || !(report.instructions > 0)) throw Object.assign(new Error('Incomplete Goofy result.'),{code:'GOOFY_FAILED'});
    await fs.promises.writeFile(outputPath,data,{mode:0o600});
    return {stdout:'',stderr:'',size:data.length,provider:'local',goofyReport:{functions:report.functions,instructions:report.instructions,outputKind:report.output_kind}};
  } catch (error) {
    await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    if (!error.code || error.code === 'ENOENT') throw Object.assign(new Error('Goofy analysis failed or produced no valid output.'),{code:'GOOFY_FAILED',cause:error});
    throw error;
  } finally { await fs.promises.rm(work,{recursive:true,force:true}).catch(()=>{}); }
}

module.exports = {runGoofy};
