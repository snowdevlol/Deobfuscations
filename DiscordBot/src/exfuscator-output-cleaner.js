'use strict';
// Conservative Lua 5.2 presentation pass. This is not devirtualization.
// Only rewrite an ASCII literal-key index to the exact equivalent dot field;
// no expression is removed, evaluated, reordered, or inferred from a trace.
const fs = require('node:fs');
const {TextDecoder} = require('node:util');
const keywords = new Set('and break do else elseif end false for function goto if in local nil not or repeat return then true until while'.split(' '));

function cleanFields(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 8 * 1024 * 1024 || source.includes('\0') || source.includes('`')) return {source, changes:0, refused:true};
  const tokens = [];
  const add = (kind,start,end) => { if (tokens.length >= 200000) throw Error('token limit'); tokens.push({kind,start,end,text:source.slice(start,end)}); };
  const longOpen = (at) => /^\[(=*)\[/.exec(source.slice(at));
  const skipLong = (at, match) => {
    const close = ']' + match[1] + ']';
    const end = source.indexOf(close, at + match[0].length);
    if (end < 0) throw Error('unterminated long string');
    return end + close.length;
  };
  try {
    let i=0;
    while (i < source.length) {
      const c=source[i], start=i;
      if (/\s/.test(c)) { i++; continue; }
      if (c === '-' && source[i+1] === '-') {
        const open=longOpen(i+2);
        if (open) i=skipLong(i+2,open);
        else { const end=source.indexOf('\n',i+2); i=end < 0 ? source.length : end; }
        continue;
      }
      if (c === '[') {
        const open=longOpen(i);
        if (open) { i=skipLong(i,open); add('string',start,i); continue; }
      }
      if (c === '"' || c === "'") {
        i++;
        let closed=false;
        while (i < source.length) {
          if (source[i] === '\\') { if (i+1 >= source.length) throw Error('unfinished escape'); i+=2; continue; }
          if (source[i] === c) { i++; closed=true; break; }
          if (source[i] === '\n' || source[i] === '\r') throw Error('unterminated string');
          i++;
        }
        if (!closed) throw Error('unterminated string');
        add('string',start,i); continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        i++; while (i < source.length && /[A-Za-z0-9_]/.test(source[i])) i++;
        add('identifier',start,i); continue;
      }
      // Keep number suffixes separate from identifiers. Numbers cannot serve as
      // a receiver for this pass, even when the following syntax is malformed.
      if (/[0-9]/.test(c)) {
        i++; while (i < source.length && /[A-Za-z0-9_.]/.test(source[i])) i++;
        add('number',start,i); continue;
      }
      i++; add('punct',start,i);
    }
    const edits=[];
    for (let i=1; i+2<tokens.length; i++) {
      const prev=tokens[i-1], open=tokens[i], key=tokens[i+1], close=tokens[i+2];
      if (open.text !== '[' || key.kind !== 'string' || close.text !== ']' || prev.end !== open.start ||
          open.end !== key.start || key.end !== close.start ||
          !((prev.kind === 'identifier' && !keywords.has(prev.text)) || prev.text === ')' || prev.text === ']')) continue;
      const match=/^(["'])([A-Za-z_][A-Za-z0-9_]*)\1$/.exec(key.text);
      if (!match || keywords.has(match[2])) continue;
      edits.push({start:open.start,end:close.end,value:'.'+match[2]}); i+=2;
    }
    if (!edits.length) return {source,changes:0,refused:false};
    let output='', cursor=0;
    for (const edit of edits) { output+=source.slice(cursor,edit.start)+edit.value; cursor=edit.end; }
    output+=source.slice(cursor);
    return {source:output,changes:edits.length,refused:false};
  } catch { return {source,changes:0,refused:true}; }
}

async function cleanExfuscatorOutput(result, options={}) {
  const target=result.exfSourceCandidate?.status === 'partial_model_reconstructed'
    ? result.exfSourceCandidate.outputPath : result.outputPath;
  try {
    const stat=await fs.promises.lstat(target);
    if (!stat.isFile() || stat.size < 1 || stat.size > Math.min(options.maxOutputBytes || 8*1024*1024,8*1024*1024)) throw Error('invalid output');
    const source=new TextDecoder('utf-8',{fatal:true}).decode(await fs.promises.readFile(target));
    const cleaned=cleanFields(source);
    if (cleaned.refused) return {...result, outputCleaner:{status:'skipped',changes:0}};
    if (cleaned.changes) {
      const adjacent=`${target}.field-clean.tmp`; let created=false;
      try {
        await fs.promises.writeFile(adjacent,cleaned.source,{encoding:'utf8',mode:0o600,flag:'wx'}); created=true;
        await fs.promises.rename(adjacent,target); created=false;
      } finally { if(created) await fs.promises.unlink(adjacent).catch(()=>{}); }
    }
    return {...result, ...(target === result.outputPath ? {size:Buffer.byteLength(cleaned.source)} : {}), outputCleaner:{status:'completed',changes:cleaned.changes}};
  } catch { return {...result,outputCleaner:{status:'skipped',changes:0}}; }
}
module.exports={cleanFields,cleanExfuscatorOutput};
