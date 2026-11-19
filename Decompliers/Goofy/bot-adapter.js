'use strict';
// Offline source-to-source reading aid. Never evaluates the input or output.
const fs = require('node:fs');
const path = require('node:path');
const luaparse = require(require.resolve('luaparse', {paths: [__dirname, path.resolve(__dirname, '../../DiscordBot'), '/app']}));
const MAX_INPUT = 512 * 1024;
const HEADER = '-- UNVERIFIED GOOFY READING CANDIDATE; NOT THE ORIGINAL PROGRAM.\n';
const parse = source => luaparse.parse(source, {luaVersion:'5.3', ranges:true, comments:true, encodingMode:'pseudo-latin1'});
const templates = ['guard-pattern.lua','guard-pattern-19.lua','guard-pattern-28.lua']
  .map(file => parse(fs.readFileSync(path.join(__dirname,file),'utf8')).body);
const ignored = new Set(['range','loc','raw','comments']);

// Match every AST property and every statement of the known guard bundle.
// Captures must map consistently to distinct identifiers; string wildcards
// are only the traceback marker and error message, not executable expressions.
function matches(pattern, node, captures) {
  if (pattern && typeof pattern === 'object' && !Array.isArray(pattern) && pattern.type === 'Identifier' && pattern.name.startsWith('__g_')) {
    if (!node || node.type !== 'Identifier') return false;
    if (captures.has(pattern.name)) return captures.get(pattern.name) === node.name;
    if ([...captures.values()].includes(node.name)) return false;
    captures.set(pattern.name,node.name);
    return true;
  }
  if (pattern && pattern.type === 'StringLiteral' && ['__GOOFY_MARKER__','__GOOFY_ERROR__'].includes(pattern.value)) {
    return !!node && node.type === 'StringLiteral' && typeof node.value === 'string' && node.value.length > 0 && node.value.length <= 1024;
  }
  if (Array.isArray(pattern)) return Array.isArray(node) && pattern.length === node.length && pattern.every((v,i)=>matches(v,node[i],captures));
  if (!pattern || typeof pattern !== 'object') return pattern === node;
  if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
  const pk=Object.keys(pattern).filter(k=>!ignored.has(k)).sort();
  const nk=Object.keys(node).filter(k=>!ignored.has(k)).sort();
  return pk.length === nk.length && pk.every((k,i)=>k===nk[i] && matches(pattern[k],node[k],captures));
}
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const item of node) walk(item,fn); return; }
  fn(node);
  for (const [key,value] of Object.entries(node)) if (!ignored.has(key)) walk(value,fn);
}
function mentions(nodes, names) {
  let found=false;
  walk(nodes, node=>{if (node.type==='Identifier' && names.has(node.name)) found=true;});
  return found;
}
function stripKnownGuard(source, ast) {
  for (const template of templates) {
    if (ast.body.length <= template.length) continue;
    const captures=new Map();
    if (!template.every((statement,i)=>matches(statement,ast.body[i],captures))) continue;
    const end=ast.body[template.length-1].range[1], start=ast.body[0].range[0];
    // Don't discard comments inside the bundle or locals referenced afterward.
    if (ast.comments.some(comment=>comment.range[0]>=start && comment.range[0]<end)) continue;
    const visible=[];
    for (const statement of template) {
      if (statement.type==='LocalStatement') visible.push(...statement.variables.map(v=>captures.get(v.name)));
      if (statement.type==='FunctionDeclaration' && statement.isLocal && statement.identifier) visible.push(captures.get(statement.identifier.name));
    }
    if (mentions(ast.body.slice(template.length),new Set(visible))) continue;
    const rest=source.slice(0,start)+source.slice(end);
    if (!rest.trim()) continue;
    return '-- Heuristic payload view: a matched guard bundle, including calls and early returns, was removed.\n' +
      '-- This can change errors, side effects and execution paths; the original output is the authoritative reference.\n' + rest.trimStart();
  }
  return null;
}
function inlineAdjacentChecks(source, ast) {
  const edits=[];
  for (let i=0;i+1<ast.body.length;i++) {
    const a=ast.body[i], b=ast.body[i+1];
    if (a.type!=='LocalStatement' || a.variables.length!==1 || a.init.length!==1 || a.init[0].type!=='CallExpression' ||
        b.type!=='IfStatement' || b.clauses[0]?.type!=='IfClause' || b.clauses[0].condition?.type!=='Identifier') continue;
    const name=a.variables[0].name, condition=b.clauses[0].condition;
    if (condition.name!==name || mentions(a.init,new Set([name]))) continue;
    let count=0;
    walk(ast.body.slice(i+1), node=>{if(node.type==='Identifier' && node.name===name) count++;});
    if (count!==1 || ast.comments.some(c=>c.range[0]>=a.range[0] && c.range[0]<b.range[0])) continue;
    edits.push([a.range[0],a.range[1],''],[condition.range[0],condition.range[1],`(${source.slice(...a.init[0].range)})`]);
    i++;
  }
  if (!edits.length) return null;
  edits.sort((a,b)=>b[0]-a[0]);
  for(const [start,end,text] of edits) source=source.slice(0,start)+text+source.slice(end);
  return '-- Adjacent single-use call results were inlined; scope, stack traces and debug observations may differ.\n'+source;
}
function transform(source) {
  if (Buffer.byteLength(source)>MAX_INPUT || source.includes('\0')) throw new Error('input limit');
  const tree=parse(source);
  const stripped=stripKnownGuard(source,tree);
  const changed=stripped || inlineAdjacentChecks(source,tree);
  if (!changed) return {mode:'formatted',source};
  const result=HEADER+changed;
  parse(result); // Reject malformed transformations before writing anything.
  return {mode:'candidate',source:result};
}
if (require.main===module) {
  try {
    if(process.argv.length!==4 || path.resolve(process.argv[2])===path.resolve(process.argv[3])) throw new Error('usage');
    const stat=fs.lstatSync(process.argv[2]);
    if(!stat.isFile() || stat.size===0 || stat.size>MAX_INPUT) throw new Error('input limit');
    const source=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(process.argv[2]));
    const result=transform(source);
    fs.writeFileSync(process.argv[3],result.source,{encoding:'utf8',mode:0o600});
    process.stdout.write(`DECOMPLIER_V1:MODE=${result.mode}\n`);
  } catch { try { if(process.argv[3] && path.resolve(process.argv[2])!==path.resolve(process.argv[3])) fs.rmSync(process.argv[3],{force:true}); } catch {} process.exitCode=1; }
}
module.exports={transform,HEADER,MAX_INPUT};
