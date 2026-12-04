'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const { decompile } = require('./decomplier');
const { formatSource } = require('./lua-formatter');
const luaparse = require('luaparse');
const {cleanPsuSource,cleanPsuLua52,readablePsuLua52} = require('./arena-cleaner');
const {classifyPsuRaw} = require('./psu-raw');
const {improvePsuLua52} = require('./psu-lua52-cleanup');
const {enrichPsu}=require('./psu-runtime');
const marker = '-- PSU devirtualized Lua 5.1; unverified reconstruction.\n';
const fail = code => Object.assign(new Error(code), {code});
const engineCodes = new Set(['PSU_PARSE_FAILED','PSU_UNSUPPORTED_SYNTAX','PSU_STAGE_WRAPPER',
  'PSU_STAGE_PAYLOAD','PSU_STAGE_CHUNK','PSU_STAGE_INSTRUCTIONS',
  'PSU_STAGE_LIFT','PSU_UNLUAC_FAILED','PSU_SOURCE_FAILED']);

async function runPsu(input, output, options, locations) {
  const start = Date.now(), limit = options.timeoutMs || 90000;
  const remaining = () => { const n = limit - (Date.now() - start); if (n <= 0) throw fail('ETIMEDOUT'); return n; };
  const max = Math.min(options.maxOutputBytes || 8 * 1024 * 1024, 512 * 1024);
  const rawPath = output + '.raw.lua';
  if ([output, rawPath].some(p => path.resolve(input) === path.resolve(p))) throw fail('PSU_FAILED');
  await fs.rm(output, {force:true});
  await fs.rm(rawPath, {force:true});
  const engine = path.join(locations.toolsRoot, 'PSU');
  const jar = locations.unluacJar;
  try { await fs.access(path.join(engine, 'bot-adapter.js')); await fs.access(jar); }
  catch { throw fail('PSU_UNAVAILABLE'); }
  const work = await fs.mkdtemp(path.join(options.tmpDir || path.dirname(output), 'psu-'));
  try {
    await fs.chmod(work, 0o700);
    const engineCopy = path.join(work, 'engine');
    await fs.cp(engine, engineCopy, {recursive:true, filter: source => !source.split(path.sep).includes('node_modules')});
    const dep = path.dirname(require.resolve('luaparse/package.json'));
    await fs.mkdir(path.join(work, 'node_modules'), {recursive:true});
    await fs.cp(dep, path.join(work, 'node_modules', 'luaparse'), {recursive:true});
    const rawInput = path.join(work, 'input.lua'), rawOutput = path.join(work, 'raw.lua');
    const size = (await fs.stat(input)).size;
    if (!size || size > (options.maxInputBytes || 4 * 1024 * 1024)) throw fail('INPUT_LIMIT');
    await fs.copyFile(input, rawInput);
    const finish=result=>enrichPsu(rawInput,output,result,locations.toolsRoot,remaining,max,options);
    const finalize=async result=>{
      // Optional, bounded cleanup, after runtime matching and existing passes.
      // Keep the original unluac result internally and never lose a candidate.
      try {
        const before=await fs.readFile(output,'utf8');
        const cleaned=await require('./decoded-source').cleanDecodedSourceAsync(before,result.syntax,Math.max(0,remaining()-500));
        if(!Number.isSafeInteger(cleaned?.changes) || cleaned.changes<1 || typeof cleaned.source!=='string' || !cleaned.source.trim() ||
           !['lua51','lua52'].includes(cleaned.syntax) || Buffer.byteLength(cleaned.source)>max) return result;
        const temporary=path.join(work,'final-readable.lua');
        await fs.writeFile(temporary,cleaned.source,{encoding:'utf8',mode:0o600,flag:'wx'});
        if(!result.psuRawCandidate) await fs.writeFile(rawPath,rawData,{mode:0o600,flag:'wx'});
        await fs.rename(temporary,output);
        return {...result,syntax:cleaned.syntax,size:Buffer.byteLength(cleaned.source),
          decodedCleanupChanges:cleaned.changes,psuRawCandidate:{outputPath:rawPath}};
      } catch { return result; }
    };
    const env = {PATH:'/usr/local/bin:/usr/bin:/bin', HOME:work, TMPDIR:work, LANG:'C.UTF-8', JAVA_TOOL_OPTIONS:'-Xmx256m'};
    try {
      await (options.runProcess || runProcess)(process.env.PYTHON_BIN || 'python3',
        [path.join(__dirname,'psu-limits.py'), process.execPath, '--max-old-space-size=384', path.join(engineCopy,'bot-adapter.js'), rawInput, rawOutput, jar],
        {cwd:work, env, readOnlyPaths:[path.join(__dirname,'psu-limits.py'), jar], timeoutMs:remaining(), maxOutputBytes:65536});
    } catch (err) {
      if (['ETIMEDOUT','OUTPUT_LIMIT'].includes(err.code)) throw err;
      if (err.code === 'ENOENT') throw fail('PSU_UNAVAILABLE');
      const stage=err.code==='ENGINE_EXIT' ? String(err.stderr ?? '').trim() : '';
      throw fail(engineCodes.has(stage) ? stage : 'PSU_STAGE_ENGINE');
    }
    let data, rawData, rawSyntax;
    try {
      const st = await fs.lstat(rawOutput);
      if (!st.isFile()) throw fail('PSU_RAW_MISSING');
      if (!st.size) throw fail('PSU_RAW_EMPTY');
      if (st.size > max - Buffer.byteLength(marker)) throw fail('OUTPUT_LIMIT');
      data = await fs.readFile(rawOutput);
      if (data.length > max - Buffer.byteLength(marker)) throw fail('OUTPUT_LIMIT');
      rawData = data;
      const classified = classifyPsuRaw(data);
      rawSyntax = classified.syntax;
      if (classified.data && !classified.data.equals(data)) data = classified.data;
    } catch (err) {
      if (['OUTPUT_LIMIT','PSU_RAW_MISSING','PSU_RAW_EMPTY','PSU_RAW_BINARY','PSU_RAW_ENCODING','PSU_RAW_SYNTAX','PSU_RAW_GOTO_SCOPE'].includes(err.code)) throw err;
      throw fail('PSU_RAW_MISSING');
    }
    if (rawSyntax === 'lua52') {
      // Only the dedicated Lua 5.2 reading passes understand this path;
      // never send goto source through the Lua 5.1 plugin or generic passes.
      const improved=await improvePsuLua52(data,locations.toolsRoot,remaining(),max,options.cleanPsuLua52 || cleanPsuLua52);
      const chosen=improved?.data || data;
      try {
        await fs.writeFile(output,chosen,{mode:0o600,flag:'wx'});
        if(improved) await fs.writeFile(rawPath,rawData,{mode:0o600,flag:'wx'});
      } catch { await fs.rm(output,{force:true}).catch(()=>{});await fs.rm(rawPath,{force:true}).catch(()=>{});throw fail('PSU_FAILED'); }
      const result=await finish({syntax:'lua52',size:chosen.length,lua52Fallback:!improved,
        ...(improved?{lua52Changes:improved.changes,psuRawCandidate:{outputPath:rawPath}}:{}),arenaCleaner:{status:'unavailable'}});
      // Match runtime evidence against the original register patterns first;
      // only afterwards fold and label the remaining local registers.
      if(!options.cleanPsuLua52) try {
        const current=await fs.readFile(output);
        const readable=await improvePsuLua52(current,locations.toolsRoot,remaining(),max,readablePsuLua52);
        if(readable) {
          if(!improved)await fs.writeFile(rawPath,rawData,{mode:0o600,flag:'wx'});
          const temp=path.join(work,'psu-readable.lua');
          await fs.writeFile(temp,readable.data,{mode:0o600,flag:'wx'});await fs.rename(temp,output);
          result.size=readable.data.length;result.lua52Fallback=false;
          result.lua52Changes=(result.lua52Changes||0)+readable.changes;
          result.psuRawCandidate={outputPath:rawPath};
        }
      } catch { /* Optional reading aid: retain the validated candidate. */ }
      return await finalize(result);
    }
    const marked = path.join(work,'marked.lua');
    await fs.writeFile(marked, Buffer.concat([Buffer.from(marker), data]), {mode:0o600});
    // Retain the unmodified unluac result internally for comparison.
    try {
      try {
        const result = await (options.decompile || decompile)(marked, output, {...options, timeoutMs:remaining(), maxOutputBytes:max});
        if (result?.family?.toLowerCase() !== 'psu' || result.mode !== 'candidate' || result.syntax !== 'lua51') throw fail('PSU_STAGE_CLEANUP');
      } catch (err) {
        if (['ETIMEDOUT','OUTPUT_LIMIT'].includes(err.code)) throw err;
        // Optional reading aid failed. Preserve the exact previously validated
        // unluac source, not a partial or stale plugin output. Syntax alone is
        // not proof of behavior or a successful recovery of the original.
        await fs.rm(output, {force:true});
        await fs.writeFile(output, data, {mode:0o600, flag:'wx'});
        await fs.copyFile(marked, rawPath);
        return await finalize(await finish({syntax:'lua51', size:data.length, cleanupFallback:true,
          arenaCleaner:{status:'unavailable'}, psuRawCandidate:{outputPath:rawPath}}));
      }
      let formattingWarning = false;
      try {
        const text = await fs.readFile(output, 'utf8');
        // Keep comments byte-for-byte: neither the AST printer nor an external
        // formatter is guaranteed to preserve all source comments.
        const hasComments = luaparse.parse(text, {luaVersion:'5.1', comments:true}).comments.length > 0;
        if (!hasComments) {
          const formatted = await (options.formatSource || formatSource)(text, {...options, timeoutMs:remaining(), maxInputBytes:max, maxOutputBytes:max});
          if (formatted.syntax !== 'lua51' || Buffer.byteLength(formatted.source) > max) throw fail('PSU_FAILED');
          const formattedPath = path.join(work, 'formatted.lua');
          await fs.writeFile(formattedPath, formatted.source, {encoding:'utf8', mode:0o600});
          await fs.rename(formattedPath, output);
        }
      } catch (err) {
        if (['ETIMEDOUT','OUTPUT_LIMIT'].includes(err.code)) throw err;
        formattingWarning = true; // Keep the validated candidate, never replace it with an unchecked formatter result.
      }
      let arenaCleaner={status:'unavailable'};
      try {
        const source=await fs.readFile(output,'utf8');
        const cleaned=await (options.cleanPsuSource || cleanPsuSource)(source, locations.toolsRoot, remaining());
        if(cleaned?.ok && typeof cleaned.code==='string' && cleaned.code.trim().length>0 && Buffer.byteLength(cleaned.code)<=max &&
           Number.isSafeInteger(cleaned.summary?.changes) && cleaned.summary.changes>=0 &&
           Number.isSafeInteger(cleaned.summary?.renamed) && cleaned.summary.renamed>=0 &&
           Number.isSafeInteger(cleaned.summary?.unresolved) && cleaned.summary.unresolved>=0 &&
           ['PARTIAL','UNVERIFIED'].includes(cleaned.summary?.confidence)) {
          luaparse.parse(cleaned.code,{luaVersion:'5.1'});
          const cleanPath=path.join(work,'arena-cleaned.lua');
          await fs.writeFile(cleanPath,cleaned.code,{encoding:'utf8',mode:0o600});
          await fs.rename(cleanPath,output);
          arenaCleaner={status:'applied',...cleaned.summary};
        }
      } catch (err) { if(err.code==='ETIMEDOUT') throw err; /* retain prior validated candidate */ }
      await fs.copyFile(marked, rawPath);
      return await finalize(await finish({syntax:'lua51', size:(await fs.stat(output)).size, formattingWarning, arenaCleaner, psuRawCandidate:{outputPath:rawPath}}));
    } catch (err) {
      await fs.rm(output, {force:true}).catch(() => {});
      await fs.rm(rawPath, {force:true}).catch(() => {});
      if (['ETIMEDOUT','OUTPUT_LIMIT'].includes(err.code)) throw err;
      throw fail('PSU_FAILED');
    }
  } finally { await fs.rm(work, {recursive:true, force:true}).catch(() => {}); }
}
module.exports = {runPsu, marker};
