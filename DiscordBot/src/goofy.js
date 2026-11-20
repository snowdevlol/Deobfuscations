'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('./process-runner');

// The v11 input is partly executed in Lupa. Keep it inside the existing
// fail-closed Landlock/seccomp boundary and never expose bot credentials.
async function runGoofy(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('Input and output must differ.'), {code:'GOOFY_FAILED'});
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname,'../..'));
  const engine = path.join(root, 'GoofyScrator');
  const deps = process.env.GOOFY_DEPS || path.join(engine, '.bot-deps');
  const sandbox = path.join(__dirname, 'goofy-sandbox.py');
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/python3.11') || !fs.existsSync(path.join(engine,'deobf.py')) || !fs.existsSync(path.join(deps,'lupa'))) {
    throw Object.assign(new Error('Goofy engine or sandbox dependencies unavailable.'),{code:'GOOFY_UNAVAILABLE'});
  }
  await fs.promises.rm(outputPath,{force:true});
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'goofy-job-'));
  try {
    const input = await fs.promises.readFile(inputPath);
    if (!input.length || input.length > 4*1024*1024 || input.includes(0)) throw Object.assign(new Error('Invalid input.'),{code:'GOOFY_FAILED'});
    await fs.promises.mkdir(path.join(work,'engine'));
    await fs.promises.mkdir(path.join(work,'tmp'));
    for (const name of ['deobf.py','runner.py','lifter.py','flow.py','lua_parse.py','readable.py','readable_cleanup.py','scope_limit.py','sandbox.lua','requirements.txt']) {
      await fs.promises.copyFile(path.join(engine,name),path.join(work,'engine',name));
    }
    await fs.promises.cp(deps,path.join(work,'deps'),{recursive:true,filter: src => !src.includes('__pycache__')});
    await fs.promises.writeFile(path.join(work,'input.lua'),input,{mode:0o600});
    let result;
    try {
      result = await runProcess('/usr/bin/python3.11',[sandbox,work],{cwd:work,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PYTHONNOUSERSITE:'1',PYTHONDONTWRITEBYTECODE:'1'},timeoutMs:Math.min(options.timeoutMs || 90000,90000),maxOutputBytes:1024*1024});
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      const code = /GOOFY_SANDBOX_UNAVAILABLE/.test(cause.stderr || '') ? 'GOOFY_UNAVAILABLE' : 'GOOFY_FAILED';
      throw Object.assign(new Error('Goofy analysis failed or is unsupported.'), {code,cause});
    }
    if (!/GOOFY_SANDBOX_READY/.test(result.stderr)) throw Object.assign(new Error('Goofy sandbox did not initialize.'),{code:'GOOFY_UNAVAILABLE'});
    const output = path.join(work,'result.lua'), reportPath = path.join(work,'result.report.json');
    const stat = await fs.promises.lstat(output);
    if (!stat.isFile() || !stat.size || stat.size > (options.maxOutputBytes || 8*1024*1024)) throw Object.assign(new Error('Invalid Goofy output.'),{code:'GOOFY_FAILED'});
    const reportStat = await fs.promises.lstat(reportPath);
    if (!reportStat.isFile() || reportStat.size > 1024*1024) throw Object.assign(new Error('Invalid Goofy report.'),{code:'GOOFY_FAILED'});
    const report = JSON.parse(await fs.promises.readFile(reportPath,'utf8'));
    if (report.syntax_checked !== true || !(report.functions > 0) || !(report.instructions > 0)) throw Object.assign(new Error('Incomplete Goofy result.'),{code:'GOOFY_FAILED'});
    const data = await fs.promises.readFile(output);
    await fs.promises.writeFile(outputPath,data,{mode:0o600});
    return {stdout:'',stderr:'',size:data.length,provider:'local',goofyReport:{functions:report.functions,instructions:report.instructions,outputKind:report.output_kind}};
  } catch (error) {
    await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    if (!error.code || error.code === 'ENOENT') throw Object.assign(new Error('Goofy analysis failed or produced no valid output.'),{code:'GOOFY_FAILED',cause:error});
    throw error;
  } finally { await fs.promises.rm(work,{recursive:true,force:true}).catch(()=>{}); }
}

const INSPECTION_MAX_INPUT = 1024 * 1024;
const INSPECTION_MAX_REPORT = 64 * 1024;
const INSPECTION_STATUS = 'inspection_only_not_deobfuscated';
const INSPECTION_TOP_KEYS = new Set(['status','decoded_bytes','second_stage_transport_bytes','serialized_values','root_fields','bootstrap_vm','constant_types','tag_counts']);
const INSPECTION_VM_KEYS = new Set(['prototypes','blocks','edges','unreachable_blocks','slots','referenced_slots']);

function isCountMap(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.values(value).every(n => Number.isSafeInteger(n) && n >= 0);
}

function validateInspectionReport(report) {
  if (!report || typeof report !== 'object' || Array.isArray(report)
      || report.status !== INSPECTION_STATUS
      || Object.keys(report).some(key => !INSPECTION_TOP_KEYS.has(key))) return false;
  for (const key of ['decoded_bytes','second_stage_transport_bytes','serialized_values','root_fields']) {
    if (!Number.isSafeInteger(report[key]) || report[key] < 0) return false;
  }
  const graph = report.bootstrap_vm;
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)
      || Object.keys(graph).length !== INSPECTION_VM_KEYS.size
      || Object.keys(graph).some(key => !INSPECTION_VM_KEYS.has(key))
      || !Object.values(graph).every(n => Number.isSafeInteger(n) && n >= 0)
      || !isCountMap(report.constant_types) || !isCountMap(report.tag_counts)) return false;
  return true;
}

// Goofy v13.3 is deliberately exposed through a separate inspection-only
// route. It returns bounded metadata JSON, never decoded Lua or VM contents.
async function inspectGoofyV13(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('Input and output must differ.'), {code:'GOOFY_FAILED'});
  const root = path.resolve(options.toolsRoot || process.env.TOOLS_ROOT || path.join(__dirname,'../..'));
  const engine = path.join(root,'GoofyScrator');
  const inspector = path.join(engine,'v13.3','inspect_v13.py');
  const parser = path.join(engine,'lua_parse.py');
  const deps = options.dependenciesPath || process.env.GOOFY_DEPS || path.join(engine,'.bot-deps');
  const sandbox = path.join(__dirname,'goofy-sandbox.py');
  const python = options.pythonExecutable || '/usr/bin/python3.11';
  if (process.platform !== 'linux' || !fs.existsSync(python)
      || !fs.existsSync(inspector) || !fs.existsSync(path.join(engine,'v13.3','luau_input.py')) || !fs.existsSync(parser) || !fs.existsSync(deps)) {
    throw Object.assign(new Error('Goofy v13.3 inspector or sandbox dependencies unavailable.'),{code:'GOOFY_UNAVAILABLE'});
  }
  await fs.promises.rm(outputPath,{force:true});
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(),'goofy-v13-inspect-'));
  try {
    const input = await fs.promises.readFile(inputPath);
    if (!input.length || input.length > INSPECTION_MAX_INPUT || input.includes(0)) {
      throw Object.assign(new Error('Invalid Goofy v13.3 inspection input.'),{code:'GOOFY_FAILED'});
    }
    await fs.promises.mkdir(path.join(work,'engine','v13.3'),{recursive:true});
    await fs.promises.mkdir(path.join(work,'tmp'));
    await fs.promises.copyFile(parser,path.join(work,'engine','lua_parse.py'));
    await fs.promises.copyFile(inspector,path.join(work,'engine','v13.3','inspect_v13.py'));
    await fs.promises.copyFile(path.join(engine,'v13.3','luau_input.py'),path.join(work,'engine','v13.3','luau_input.py'));
    await fs.promises.cp(deps,path.join(work,'deps'),{recursive:true,filter: src => !src.includes('__pycache__')});
    await fs.promises.writeFile(path.join(work,'input.lua'),input,{mode:0o600});
    let result;
    try {
      result = await (options.runProcess || runProcess)(python,[sandbox,work,'inspect-v13'],{
        cwd:work,
        env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PYTHONNOUSERSITE:'1',PYTHONDONTWRITEBYTECODE:'1'},
        timeoutMs:Math.min(options.timeoutMs || 30000,30000),
        maxOutputBytes:INSPECTION_MAX_REPORT,
      });
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      const code = /GOOFY_SANDBOX_UNAVAILABLE/.test(cause.stderr || '') ? 'GOOFY_UNAVAILABLE' : 'GOOFY_FAILED';
      throw Object.assign(new Error('Goofy v13.3 static inspection failed or is unsupported.'),{code,cause});
    }
    if (!/GOOFY_SANDBOX_READY/.test(result.stderr)) throw Object.assign(new Error('Goofy v13.3 sandbox did not initialize.'),{code:'GOOFY_UNAVAILABLE'});
    let report;
    try { report = JSON.parse(result.stdout); } catch { throw Object.assign(new Error('Goofy v13.3 returned an invalid inspection report.'),{code:'GOOFY_FAILED'}); }
    if (!validateInspectionReport(report)) throw Object.assign(new Error('Goofy v13.3 returned an incomplete inspection-only report.'),{code:'GOOFY_FAILED'});
    const data = Buffer.from(JSON.stringify(report,null,2)+'\n','utf8');
    if (!data.length || data.length > INSPECTION_MAX_REPORT) throw Object.assign(new Error('Goofy v13.3 inspection report exceeds the output limit.'),{code:'GOOFY_FAILED'});
    await fs.promises.writeFile(outputPath,data,{mode:0o600});
    return {stdout:'',stderr:'',size:data.length,provider:'local',inspectionOnly:true,inspectionStatus:INSPECTION_STATUS};
  } catch (error) {
    await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    if (!error.code || error.code === 'ENOENT') throw Object.assign(new Error('Goofy v13.3 inspection failed without a report.'),{code:'GOOFY_FAILED',cause:error});
    throw error;
  } finally { await fs.promises.rm(work,{recursive:true,force:true}).catch(()=>{}); }
}

module.exports={runGoofy,inspectGoofyV13,validateInspectionReport,INSPECTION_STATUS};

// Probe statically before invoking v11, so a recognized v13 input never runs
// through the legacy Lupa-based path. Only the exact researched schema can
// yield a partially structured Luau candidate, not recovered source.
async function runGoofyAdaptive(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('Input and output must differ.'), {code:'GOOFY_FAILED'});
  await fs.promises.rm(outputPath,{force:true});
  const size = (await fs.promises.stat(inputPath)).size;
  // A too-large file cannot be safely classified; never route it to v11.
  if (size > INSPECTION_MAX_INPUT) throw Object.assign(new Error('Goofy input exceeds the static probe limit.'), {code:'GOOFY_FAILED'});
  const started = Date.now();
  try {
    return await exportGoofyV13Candidate(inputPath, outputPath, options);
  } catch (error) {
    if (error.code !== 'GOOFY_V13_UNRECOGNIZED') throw error;
    const remaining = (options.timeoutMs || 90000) - (Date.now() - started);
    if (remaining <= 0) throw Object.assign(new Error('Goofy time limit exceeded.'), {code:'ETIMEDOUT'});
    return runGoofy(inputPath, outputPath, {...options, timeoutMs:remaining});
  }
}

async function extractGoofyV13Constants(inputPath, outputPath, options = {}) {
  const root = path.resolve(options.toolsRoot || process.env.TOOLS_ROOT || path.join(__dirname,'../..'));
  const engine = path.join(root,'GoofyScrator');
  const deps = options.dependenciesPath || process.env.GOOFY_DEPS || path.join(engine,'.bot-deps');
  const sandbox = path.join(__dirname,'goofy-sandbox.py');
  const python = options.pythonExecutable || '/usr/bin/python3.11';
  const files = ['constants_v13.py','candidate_listing.py','inspect_v13.py','luau_input.py','codec_research.py',
    'diagnostic_lua.py','stream_recognizer.py','vm_model.py','vm_statements.py'];
  if (process.platform !== 'linux' || !fs.existsSync(python) || !fs.existsSync(deps)
      || !fs.existsSync(path.join(engine,'lua_parse.py'))
      || files.some(name => !fs.existsSync(path.join(engine,'v13.3',name)))) {
    throw Object.assign(new Error('Goofy static analyzer or sandbox dependencies unavailable.'),{code:'GOOFY_UNAVAILABLE'});
  }
  const partialPath = `${outputPath}.v13.constants.txt`;
  if ([inputPath, outputPath].some(p => path.resolve(p) === path.resolve(partialPath))) throw Object.assign(new Error('Invalid output path.'),{code:'GOOFY_FAILED'});
  await fs.promises.rm(partialPath,{force:true});
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(),'goofy-v13-constants-'));
  try {
    const input = await fs.promises.readFile(inputPath);
    if (!input.length || input.length > INSPECTION_MAX_INPUT || input.includes(0)) throw Object.assign(new Error('Invalid input.'),{code:'GOOFY_FAILED'});
    await fs.promises.mkdir(path.join(work,'engine','v13.3'),{recursive:true});
    await fs.promises.mkdir(path.join(work,'tmp'));
    await fs.promises.copyFile(path.join(engine,'lua_parse.py'),path.join(work,'engine','lua_parse.py'));
    for (const name of files) await fs.promises.copyFile(path.join(engine,'v13.3',name),path.join(work,'engine','v13.3',name));
    await fs.promises.cp(deps,path.join(work,'deps'),{recursive:true,filter: src => !src.includes('__pycache__')});
    await fs.promises.writeFile(path.join(work,'input.lua'),input,{mode:0o600});
    let result;
    try {
      result = await (options.runProcess || runProcess)(python,[sandbox,work,'constants-v13'],{
        cwd:work,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PYTHONNOUSERSITE:'1',PYTHONDONTWRITEBYTECODE:'1'},
        timeoutMs:Math.min(options.timeoutMs || 30000,30000),maxOutputBytes:64*1024,
      });
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      const stderr = cause.stderr || '';
      const code = /GOOFY_SANDBOX_UNAVAILABLE/.test(stderr) ? 'GOOFY_UNAVAILABLE'
        : /^GOOFY_V13_UNRECOGNIZED$/m.test(stderr) ? 'GOOFY_V13_UNRECOGNIZED' : 'GOOFY_FAILED';
      throw Object.assign(new Error('Goofy static constants extraction failed or is unsupported.'), {code});
    }
    if (!/GOOFY_SANDBOX_READY/.test(result.stderr)) throw Object.assign(new Error('Goofy sandbox did not initialize.'),{code:'GOOFY_UNAVAILABLE'});
    const candidate = path.join(work,'result.constants.txt');
    const stat = await fs.promises.lstat(candidate);
    if (!stat.isFile() || !stat.size || stat.size > Math.min(options.maxOutputBytes || 1024*1024,1024*1024)) throw Object.assign(new Error('Invalid constants output.'),{code:'GOOFY_FAILED'});
    const data = await fs.promises.readFile(candidate);
    if (!data.subarray(0,80).toString('ascii').startsWith('GOOFY V13.3 - PARTIAL UNVERIFIED CANDIDATE CONSTANTS\n')) throw Object.assign(new Error('Invalid constants marker.'),{code:'GOOFY_FAILED'});
    await fs.promises.writeFile(partialPath,data,{mode:0o600});
    return {stdout:'',stderr:'',size:data.length,provider:'local',outputPath:partialPath,
      partialAnalysis:true,partialKind:'constants',analysisStatus:'UNVERIFIED_CONSTANTS',goofyCandidateConstants:true};
  } catch (error) {
    await fs.promises.rm(partialPath,{force:true}).catch(()=>{});
    if (!error.code || error.code === 'ENOENT') throw Object.assign(new Error('Goofy constants extraction failed.'),{code:'GOOFY_FAILED'});
    throw error;
  } finally { await fs.promises.rm(work,{recursive:true,force:true}).catch(()=>{}); }
}


async function exportGoofyV13(inputPath, outputPath, options = {}) {
  return runGoofyV13Export(inputPath, outputPath, options, false);
}

async function exportGoofyV13Candidate(inputPath, outputPath, options = {}) {
  return runGoofyV13Export(inputPath, outputPath, options, true);
}

async function runGoofyV13Export(inputPath, outputPath, options, luau) {
  const root = path.resolve(options.toolsRoot || process.env.TOOLS_ROOT || path.join(__dirname,'../..'));
  const engine = path.join(root,'GoofyScrator');
  const deps = options.dependenciesPath || process.env.GOOFY_DEPS || path.join(engine,'.bot-deps');
  const sandbox = path.join(__dirname,'goofy-sandbox.py');
  const python = options.pythonExecutable || '/usr/bin/python3.11';
  const files = ['constants_v13.py','candidate_listing.py','inspect_v13.py','luau_input.py','codec_research.py',
    'diagnostic_lua.py','stream_recognizer.py','vm_model.py','vm_statements.py','vm_export.py', ...(luau ? ['readable_v13.py','lexical_v13.py','string_unwrap_v13.py','cfg_structurer.py','vm_cache.py'] : [])];
  if (process.platform !== 'linux' || !fs.existsSync(python) || !fs.existsSync(deps)
      || !fs.existsSync(path.join(engine,'lua_parse.py'))
      || files.some(name => !fs.existsSync(path.join(engine,'v13.3',name)))) {
    throw Object.assign(new Error('Goofy static analyzer or sandbox dependencies unavailable.'),{code:'GOOFY_UNAVAILABLE'});
  }
  const partialPath = `${outputPath}${luau ? '.v13.candidate.luau' : '.v13.vm.json'}`;
  if ([inputPath, outputPath].some(p => path.resolve(p) === path.resolve(partialPath))) throw Object.assign(new Error('Invalid output path.'),{code:'GOOFY_FAILED'});
  await fs.promises.rm(partialPath,{force:true});
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(),'goofy-v13-vm-'));
  try {
    const input = await fs.promises.readFile(inputPath);
    if (!input.length || input.length > INSPECTION_MAX_INPUT || input.includes(0)) throw Object.assign(new Error('Invalid input.'),{code:'GOOFY_FAILED'});
    await fs.promises.mkdir(path.join(work,'engine','v13.3'),{recursive:true});
    await fs.promises.mkdir(path.join(work,'tmp'));
    await fs.promises.copyFile(path.join(engine,'lua_parse.py'),path.join(work,'engine','lua_parse.py'));
    for (const name of files) await fs.promises.copyFile(path.join(engine,'v13.3',name),path.join(work,'engine','v13.3',name));
    await fs.promises.cp(deps,path.join(work,'deps'),{recursive:true,filter: src => !src.includes('__pycache__')});
    await fs.promises.writeFile(path.join(work,'input.lua'),input,{mode:0o600});
    let result;
    try {
      result = await (options.runProcess || runProcess)(python,[sandbox,work,luau ? 'luau-v13' : 'vm-v13'],{
        cwd:work,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PYTHONNOUSERSITE:'1',PYTHONDONTWRITEBYTECODE:'1'},
        timeoutMs:Math.min(options.timeoutMs || 30000,30000),maxOutputBytes:64*1024,
      });
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      const stderr = cause.stderr || '';
      const code = /GOOFY_SANDBOX_UNAVAILABLE/.test(stderr) ? 'GOOFY_UNAVAILABLE'
        : /^GOOFY_V13_UNRECOGNIZED$/m.test(stderr) ? 'GOOFY_V13_UNRECOGNIZED' : 'GOOFY_FAILED';
      throw Object.assign(new Error('Goofy static VM export failed or is unsupported.'), {code});
    }
    if (!/GOOFY_SANDBOX_READY/.test(result.stderr)) throw Object.assign(new Error('Goofy sandbox did not initialize.'),{code:'GOOFY_UNAVAILABLE'});
    const candidate = path.join(work,luau ? 'result.candidate.luau' : 'result.vm.json');
    const stat = await fs.promises.lstat(candidate);
    if (!stat.isFile() || !stat.size) throw Object.assign(new Error('Invalid VM data output.'),{code:'GOOFY_FAILED'});
    if (stat.size > Math.min(options.maxOutputBytes || 8*1024*1024,16*1024*1024)) throw Object.assign(new Error('VM data exceeds the output limit.'),{code:'OUTPUT_LIMIT'});
    const data = await fs.promises.readFile(candidate);
    if (luau) {
      if (!data.toString('ascii',0,128).startsWith('-- GoofyScrator V13.3 BETA - UNVERIFIED STRUCTURED LUAU CANDIDATE\n')) {
        throw Object.assign(new Error('Invalid Luau candidate marker.'),{code:'GOOFY_FAILED'});
      }
    } else {
      let report;
      try { report = JSON.parse(data.toString('utf8')); } catch { throw Object.assign(new Error('Invalid VM data JSON.'),{code:'GOOFY_FAILED'}); }
      if (report?.schema !== 'goofy-v13-vm-export-v1' || report?.status !== 'unverified_static_candidates_not_decompiled'
          || !Array.isArray(report.opcode_map) || !Array.isArray(report.constants_stage_0_candidate)
          || !report.vm_stages?.bootstrap?.vm || !report.vm_stages?.stage_0_candidate?.vm || !report.vm_stages?.stage_1_candidate?.vm) {
        throw Object.assign(new Error('Invalid VM data marker or schema.'),{code:'GOOFY_FAILED'});
      }
    }
    await fs.promises.writeFile(partialPath,data,{mode:0o600});
    return luau
      ? {stdout:'',stderr:'',size:data.length,provider:'local',outputPath:partialPath,
         partialAnalysis:true,partialKind:'candidate',analysisStatus:'UNVERIFIED_LUAU_CANDIDATE',goofyCandidateLuau:true}
      : {stdout:'',stderr:'',size:data.length,provider:'local',outputPath:partialPath,
         partialAnalysis:true,partialKind:'vm-data',analysisStatus:'UNVERIFIED_VM_DATA',goofyVmData:true};
  } catch (error) {
    await fs.promises.rm(partialPath,{force:true}).catch(()=>{});
    if (!error.code || error.code === 'ENOENT') throw Object.assign(new Error('Goofy VM export failed.'),{code:'GOOFY_FAILED'});
    throw error;
  } finally { await fs.promises.rm(work,{recursive:true,force:true}).catch(()=>{}); }
}

module.exports.runGoofyAdaptive = runGoofyAdaptive;
module.exports.extractGoofyV13Constants = extractGoofyV13Constants;
module.exports.exportGoofyV13 = exportGoofyV13;
module.exports.exportGoofyV13Candidate = exportGoofyV13Candidate;
