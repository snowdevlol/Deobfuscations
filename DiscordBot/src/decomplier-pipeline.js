'use strict';

// .decomplier accepts either a recognized post-deobfuscation artifact or a
// supported obfuscated input. This orchestrator never evaluates Lua/Luau.
const fs = require('node:fs/promises');
const path = require('node:path');
const { detectStatic } = require('./detect');
const { runTool } = require('./tools');
const { loadPlugins, matchingFamilies, decompile } = require('./decomplier');
const { validateSource } = require('./lua-formatter');
const luaparse = require('luaparse');
const {classifyPsuRaw}=require('./psu-raw');
const {improvePsuLua52}=require('./psu-lua52-cleanup');
const error = code => Object.assign(new Error(code), { code });

// Snapshot an actual engine artifact before passing a path to optional tools.
// Never turn empty, binary, oversized or symlinked output into a source result.
async function snapshot(file, max) {
  let stat, data;
  try { stat=await fs.lstat(file); if(!stat.isFile()||!stat.size) throw error('DECOMPLIER_INVALID_OUTPUT');
    if(stat.size>max) throw error('OUTPUT_LIMIT'); data=await fs.readFile(file);
    if(data.length>max) throw error('OUTPUT_LIMIT');
    if(!data.length||data.includes(0)) throw error('DECOMPLIER_INVALID_OUTPUT');
    new TextDecoder('utf-8',{fatal:true}).decode(data);
  } catch(e) { if(e.code==='OUTPUT_LIMIT') throw e; throw error('DECOMPLIER_INVALID_OUTPUT'); }
  return data;
}
async function validateFallback(data, options) {
  const source=new TextDecoder('utf-8',{fatal:true}).decode(data);
  for(const [version,syntax] of [['5.1','lua51'],['5.2','lua52'],['5.3','lua53']]) {
    try {
      const ast=luaparse.parse(source,{luaVersion:version});
      if(!ast.body.length) throw error('DECOMPLIER_INVALID_OUTPUT');
      return syntax;
    } catch(e) { if(e.code==='DECOMPLIER_INVALID_OUTPUT')throw e; }
  }
  // Tree-sitter is used only to reject empty/comment-only documents; the
  // existing Luau validator makes the final syntax decision without running it.
  try {
    const Parser=require('tree-sitter'),parser=new Parser();parser.setLanguage(require('tree-sitter-luau'));
    const root=parser.parse(source).rootNode;
    if(root.hasError||!root.namedChildren.some(n=>n.type!=='comment')) throw error('DECOMPLIER_INVALID_OUTPUT');
    await validateSource(source,options,'luau'); return 'luau';
  } catch(e) {if(['ETIMEDOUT','OUTPUT_LIMIT','INPUT_LIMIT'].includes(e.code))throw e;throw error('DECOMPLIER_INVALID_OUTPUT');}
}
const directSourceMarkers = {
  PSU:['-- PSU devirtualized Lua 5.1; unverified reconstruction.'],
  Hercules:['-- PARTIAL, UNVERIFIED CODE CANDIDATE','-- deobfuscated by Arena Deobfuscations (Hercules)','-- UNVERIFIED HERCULES CANDIDATE; NOT THE ORIGINAL PROGRAM.'],
  Luast:['-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)','-- Luast source-level decompilation; control flow is partially reconstructed, behavior is unverified.'],
  Goofy:['-- Arena Goofy v11 reconstructed source; behavior not verified.'],
};

async function runDecomplier(inputPath, outputPath, options = {}) {
  const started = Date.now(), limit = options.timeoutMs || 90000;
  function remaining() {
    const ms = limit - (Date.now() - started);
    if (ms <= 0) throw error('ETIMEDOUT');
    return ms;
  }
  if(path.resolve(inputPath)===path.resolve(outputPath))throw error('DECOMPLIER_CONFIG');
  await fs.rm(outputPath,{force:true});
  const contents = await fs.readFile(inputPath);
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(contents); }
  catch { throw error('INVALID_UTF8'); }
  const plugins = await (options.loadPlugins || loadPlugins)(options.root);
  let candidates = matchingFamilies(source, plugins);
  // Known source markers remain recognizable even when the optional plugin is
  // missing. These are only claims, not evidence that the input was decoded.
  if(!candidates.length) candidates=Object.entries(directSourceMarkers).filter(([,markers])=>markers.some(m=>source.trimStart().startsWith(m))).map(([family])=>family);
  if (candidates.length > 1) throw error('DECOMPLIER_AMBIGUOUS');
  // A PSU candidate filename or source marker is a forgeable routing hint,
  // not proof of origin. This path never invokes the PSU evaluator.
  const psuHint=/\.psu\.readable-candidate\.lua(?:\.txt)?$/i.test(path.basename(String(options.sourceFilename||''))) ||
    source.trimStart().startsWith(directSourceMarkers.PSU[0]);
  if(psuHint && (!candidates.length || candidates[0].toLowerCase()==='psu')) {
    if(contents.length>1024*1024)throw error('INPUT_LIMIT');
    let syntax;
    try {syntax=classifyPsuRaw(contents).syntax;} catch { /* normal detection handles non-candidates */ }
    if(syntax==='lua52') {
      const max=options.maxOutputBytes||8*1024*1024;
      if(contents.length>max)throw error('OUTPUT_LIMIT');
      const root=path.resolve(process.env.TOOLS_ROOT||path.join(__dirname,'../..'));
      const improved=await improvePsuLua52(contents,root,remaining(),max,options.cleanPsuLua52);
      const data=improved?.data||contents;
      await fs.writeFile(outputPath,data,{mode:0o600,flag:'wx'});
      return {family:'PSU',mode:improved?'psu-lua52-readable':'input-unprocessed',syntax:'lua52',size:data.length,
        ...(improved?{lua52Changes:improved.changes}:{})};
    }
  }
  const runDecompile = options.decompile || decompile;
  if (candidates.length === 1) {
    try { return await runDecompile(inputPath, outputPath, { ...options, timeoutMs: remaining() }); }
    catch(err) {
      await fs.rm(outputPath,{force:true}).catch(()=>{});
      if (['ETIMEDOUT','OUTPUT_LIMIT','INPUT_LIMIT','DECOMPLIER_AMBIGUOUS','DECOMPLIER_CONFIG'].includes(err.code)) throw err;
      const family=candidates[0];
      // Only recognized source/candidate markers, never constants reports or
      // unknown files. Markers are forgeable: this is the supplied input,
      // not proof that an engine decoded it.
      if(!(directSourceMarkers[family]||[]).some(m=>source.trimStart().startsWith(m)))throw err;
      const data=contents;
      if(data.length>(options.maxOutputBytes||8*1024*1024))throw error('OUTPUT_LIMIT');
      if(!data.length||data.includes(0))throw error('DECOMPLIER_INVALID_OUTPUT');
      const syntax=await validateFallback(data,{...options,timeoutMs:remaining()});
      await fs.rm(outputPath,{force:true});await fs.writeFile(outputPath,data,{mode:0o600,flag:'wx'});
      return {family,mode:'input-unprocessed',size:data.length,syntax};
    }
  }
  // Uniform Arena headers intentionally do not encode a family. Bot output
  // filenames carry the family for these three plugins; this is a forgeable
  // hint, not proof. Restore the plugin marker only in a temporary copy.
  const {BANNER} = require('./output-branding');
  const named = /\.(luast|hercules|goofy)\.(?:deobfuscated|partial-candidate|readable-candidate)\.lua(?:u)?$/i.exec(path.basename(String(options.sourceFilename || '')));
  const prefix = /^(?:\uFEFF)?(?:#![^\r\n]*(?:\r?\n))?(?:--![^\r\n]*(?:\r?\n))*([^\r\n]*)/.exec(source);
  if (named && [BANNER, '-- This File Deobfuscation By Arena Devs,'].includes(prefix?.[1])) {
    const family = named[1].toLowerCase();
    const markers = {
      luast: '-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)',
      hercules: '-- deobfuscated by Arena Deobfuscations (Hercules)',
      goofy: '-- Arena Goofy v11 reconstructed source; behavior not verified.',
    };
    const marked = path.join(options.tmpDir || path.dirname(outputPath), 'decomplier-branded-input.lua');
    if ([inputPath, outputPath].some(p => path.resolve(p) === path.resolve(marked))) throw error('DECOMPLIER_CONFIG');
    try {
      await fs.writeFile(marked, `${markers[family]}\n${source}`, {encoding:'utf8', mode:0o600});
      try {
        const result = await runDecompile(marked, outputPath, {...options, timeoutMs:remaining()});
        if (result.family.toLowerCase() !== family) throw error('DECOMPLIER_AMBIGUOUS');
        return result;
      } catch(err) {
        await fs.rm(outputPath,{force:true}).catch(()=>{});
        if (['ETIMEDOUT','OUTPUT_LIMIT','INPUT_LIMIT','DECOMPLIER_AMBIGUOUS','DECOMPLIER_CONFIG'].includes(err.code)) throw err;
        if(contents.length>(options.maxOutputBytes||8*1024*1024))throw error('OUTPUT_LIMIT');
        if(!contents.length||contents.includes(0))throw error('DECOMPLIER_INVALID_OUTPUT');
        const syntax=await validateFallback(contents,{...options,timeoutMs:remaining()});
        await fs.writeFile(outputPath,contents,{mode:0o600,flag:'wx'});
        return {family:named[1],mode:'input-unprocessed',size:contents.length,syntax};
      }
    } finally { await fs.rm(marked, {force:true}).catch(() => {}); }
  }

  const detection = await (options.detectStatic || detectStatic)(source, { timeoutMs: Math.min(remaining(), 15000) });
  if (detection.status === 'conflict') throw error('DECOMPLIER_AMBIGUOUS');
  if (detection.status !== 'identified' || detection.candidates.length !== 1) throw error('DECOMPLIER_UNKNOWN');
  const family = detection.candidates[0].family;
  // Raw PSU requires an AST interpreter that is not sandboxed. Never route
  // an untrusted input to it from this pipeline as if it were static-only.
  if (family === 'PSU') throw error('DECOMPLIER_PSU_ISOLATION');
  const key = { Hercules: 'hercules', Luast: 'luast', Goofy: 'goofy' }[family];
  if (!key) throw error('DECOMPLIER_UNKNOWN');

  const intermediate = path.join(options.tmpDir || path.dirname(outputPath), 'decomplier-decoded-stage.lua');
  if ([inputPath, outputPath].some(p => path.resolve(p) === path.resolve(intermediate))) throw error('DECOMPLIER_CONFIG');
  const run = options.runTool || runTool;
  if (key === 'goofy') {
    const decoded = await run(key, inputPath, intermediate, { ...options, timeoutMs: remaining(), skipGoofyDecompiler: true });
    if (decoded.inspectionOnly) throw error('GOOFY_FAILED');
    if (decoded.partialAnalysis) {
      if (decoded.partialKind !== 'goofy-final-candidate' || path.resolve(decoded.outputPath || '') !== path.resolve(intermediate)) throw error('GOOFY_FAILED');
      const data = await fs.readFile(intermediate);
      if (!data.length || data.length > (options.maxOutputBytes || 8 * 1024 * 1024)
          || !data.toString('utf8').startsWith('-- UNVERIFIED PARTIAL CANDIDATE; NOT THE ORIGINAL PROGRAM.\n')) throw error('GOOFY_FAILED');
      await fs.writeFile(outputPath, data, {mode:0o600});
      return {family:'Goofy', mode:'partial-candidate', size:data.length};
    }
    const marked = intermediate + '.goofy-marked';
    if ([inputPath, outputPath, intermediate].some(p => path.resolve(p) === path.resolve(marked))) throw error('DECOMPLIER_CONFIG');
    let data;
    try { data=await snapshot(intermediate, options.maxOutputBytes || 8 * 1024 * 1024); }
    catch(err) {if(err.code==='OUTPUT_LIMIT')throw err;throw error('GOOFY_FAILED');}
    try {
      if (data.length > 512 * 1024) throw error('DECOMPLIER_FAILED');
      await fs.writeFile(marked, Buffer.concat([Buffer.from('-- Arena Goofy v11 reconstructed source; behavior not verified.\n'), data]), {mode:0o600});
      const result = await runDecompile(marked, outputPath, { ...options, timeoutMs: remaining() });
      if (result.family.toLowerCase() !== 'goofy') throw error('DECOMPLIER_AMBIGUOUS');
      return result;
    } catch (err) {
      await fs.rm(outputPath,{force:true}).catch(()=>{});
      if (['ETIMEDOUT', 'OUTPUT_LIMIT', 'INPUT_LIMIT', 'DECOMPLIER_AMBIGUOUS', 'DECOMPLIER_CONFIG'].includes(err.code)) throw err;
      const syntax=await validateFallback(data,{...options,timeoutMs:remaining()});
      await fs.rm(outputPath,{force:true});await fs.writeFile(outputPath,data,{mode:0o600,flag:'wx'});
      return { family: 'Goofy', mode: 'source-unprocessed', size:data.length, syntax };
    } finally { await fs.rm(marked, {force:true}).catch(() => {}); }
  }
  const decoded = await run(key, inputPath, intermediate, { ...options, timeoutMs: remaining(), skipHerculesDecompiler: true, skipLuastDecompiler: true });
  const stage = decoded.partialAnalysis ? decoded.outputPath : intermediate;
  if (!stage) throw error('DECOMPLIER_FAILED');

  // Constants alone are not enough to recover the program; retain the actual
  // diagnostic separately and label it as partial, never source success.
  if (decoded.partialAnalysis && decoded.partialKind !== 'candidate') {
    await fs.copyFile(stage, outputPath);
    return { family, mode: 'constants', size: (await fs.stat(outputPath)).size };
  }
  const data=await snapshot(stage,options.maxOutputBytes||8*1024*1024);
  try {
    const result = await runDecompile(stage, outputPath, { ...options, timeoutMs: remaining() });
    if (result.family.toLowerCase() !== family.toLowerCase()) throw error('DECOMPLIER_AMBIGUOUS');
    if (key === 'luast' && result.mode === 'formatted') result.mode = 'formatted-source';
    if (key === 'luast' && result.mode === 'decompiled') result.mode = 'decompiled-source';
    return { ...result, ...(decoded.stringsCandidate ? { stringsCandidate: decoded.stringsCandidate } : {}),
      ...(decoded.stringsCandidateUnavailable ? { stringsCandidateUnavailable: true } : {}) };
  } catch (err) {
    // Keep the upstream artifact if the optional plugin cannot process it.
    // Never hide timeouts, input limits, or ambiguous family detection.
    await fs.rm(outputPath,{force:true}).catch(()=>{});
    if (['ETIMEDOUT', 'OUTPUT_LIMIT', 'INPUT_LIMIT', 'DECOMPLIER_AMBIGUOUS', 'DECOMPLIER_CONFIG'].includes(err.code)) throw err;
    const syntax=decoded.partialAnalysis ? decoded.syntax : await validateFallback(data,{...options,timeoutMs:remaining()});
    await fs.rm(outputPath,{force:true});await fs.writeFile(outputPath,data,{mode:0o600,flag:'wx'});
    return { family, mode: key === 'hercules' ? (decoded.partialAnalysis ? 'candidate-fallback' : 'source-unprocessed') : 'formatted-fallback',
      size: data.length, syntax,
      ...(decoded.stringsCandidate ? { stringsCandidate: decoded.stringsCandidate } : {}),
      ...(decoded.stringsCandidateUnavailable ? { stringsCandidateUnavailable: true } : {}) };
  }
}
module.exports = { runDecomplier };
