'use strict';
// Offline source-to-source reading aid. Never evaluates the input or output.
const fs = require('node:fs');
const path = require('node:path');
const luaparse = require(require.resolve('luaparse', {paths: [__dirname, path.resolve(__dirname, '../../DiscordBot'), '/app']}));
const MAX_INPUT = 512 * 1024;
const HEADER = '-- UNVERIFIED GOOFY READING CANDIDATE; NOT THE ORIGINAL PROGRAM.\n';
const parse = source => luaparse.parse(source, {luaVersion:'5.3', ranges:true, comments:true, encodingMode:'pseudo-latin1'});
const templates = ['guard-pattern.lua','guard-pattern-19.lua','guard-pattern-28.lua','guard-pattern-beta.lua','guard-pattern-beta-phi.lua']
  .map(file => parse(fs.readFileSync(path.join(__dirname,file),'utf8')).body);
const ignored = new Set(['range','loc','raw','comments']);
const helperPattern = parse('local unpack_values = table.unpack or unpack\nlocal function pack_values(...) return { n = select("#", ...), ... } end').body;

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
function hasStandardHelpers(ast) {
  if (ast.body.length < 2 || !helperPattern.every((node,i)=>matches(node,ast.body[i],new Map()))) return false;
  const names=new Set(['pack_values','unpack_values']);
  let shadowed=false;
  walk(ast.body.slice(2), node=>{
    const declarations = node.type==='LocalStatement' || node.type==='ForGenericStatement' ? node.variables :
      node.type==='ForNumericStatement' ? [node.variable] :
      node.type==='FunctionDeclaration' ? [...(node.parameters || []), ...(node.identifier ? [node.identifier] : [])] : [];
    if (declarations?.some(x=>x?.type==='Identifier' && names.has(x.name))) shadowed=true;
    if (node.type==='AssignmentStatement' && node.variables.some(x=>x.type==='Identifier' && names.has(x.name))) shadowed=true;
  });
  return !shadowed;
}

// An explicitly unverified reading aid: these rewrites assume the generated
// helper and ordinary select/unpack behave normally. No input is evaluated.
function simplifyTuplePlumbing(source, ast) {
  if (!hasStandardHelpers(ast)) return null;
  const edits=[];
  const references=new Map();
  walk(ast.body,node=>{if(node.type==='Identifier')references.set(node.name,(references.get(node.name)||0)+1);});
  const noComments=(start,end)=>!ast.comments.some(c=>c.range[0]>=start && c.range[0]<end);
  function addReturns(body) {
    for(let i=0; i+1<body.length; i++) {
      const a=body[i],b=body[i+1];
      if (a.type!=='LocalStatement' || a.variables.length!==1 || a.init.length!==1 ||
          a.variables[0].type!=='Identifier' || a.init[0].type!=='CallExpression' ||
          a.init[0].base?.name!=='pack_values' || !a.init[0].arguments.length ||
          b.type!=='ReturnStatement' || b.arguments.length!==1) continue;
      const call=b.arguments[0], name=a.variables[0].name;
      if (call.type!=='CallExpression' || call.base?.name!=='unpack_values' || call.arguments.length!==3 ||
          call.arguments[0]?.type!=='Identifier' || call.arguments[0].name!==name ||
          call.arguments[1]?.type!=='NumericLiteral' || call.arguments[1].value!==1 ||
          call.arguments[2]?.type!=='MemberExpression' || call.arguments[2].indexer!=='.' ||
          call.arguments[2].base?.type!=='Identifier' || call.arguments[2].base.name!==name ||
          call.arguments[2].identifier.name!=='n' || !noComments(a.range[0],b.range[1])) continue;
      if(references.get(name)!==3)continue;
      const args=a.init[0].arguments;
      edits.push([a.range[0],b.range[1],'return '+source.slice(args[0].range[0],args.at(-1).range[1])]);
      i++;
    }
  }
  walk(ast.body,node=>{if(Array.isArray(node.body))addReturns(node.body);});
  addReturns(ast.body);
  walk(ast.body,node=>{
    const c=node.type==='CallStatement' && node.expression;
    if(!c || c.type!=='CallExpression' || c.base?.name!=='pack_values' || c.arguments.length!==1) return;
    const arg=c.arguments[0];
    if(!['CallExpression','TableCallExpression','StringCallExpression'].includes(arg.type) || !noComments(c.range[0],c.range[1])) return;
    edits.push([c.range[0],c.range[1],source.slice(arg.range[0],arg.range[1])]);
  });
  if(!edits.length)return null;
  // Nested transformations can overlap. Keep the outer edit only rather than
  // applying stale source offsets inside it.
  edits.sort((a,b)=>a[0]-b[0] || b[1]-a[1]);
  const selected=[];
  let end=-1;
  for(const edit of edits)if(edit[0]>=end){selected.push(edit);end=edit[1];}
  for(const [start,end,text] of selected.reverse())source=source.slice(0,start)+text+source.slice(end);
  return source;
}

function removeUnusedHelpers(source, ast) {
  if(!hasStandardHelpers(ast))return null;
  const edits=[];
  for(const [index,name] of [[0,'unpack_values'],[1,'pack_values']]) {
    const node=ast.body[index];
    if(!mentions(ast.body.slice(2),new Set([name])) &&
       !ast.comments.some(c=>c.range[0]>=node.range[0] && c.range[0]<node.range[1])) edits.push(node.range);
  }
  if(!edits.length)return null;
  for(const [start,end] of edits.sort((a,b)=>b[0]-a[0]))source=source.slice(0,start)+source.slice(end);
  return source;
}

function stripKnownGuard(source, ast) {
  const offset=hasStandardHelpers(ast) ? 2 : 0;
  for (const template of templates) {
    if (ast.body.length <= template.length + offset) continue;
    const captures=new Map();
    if (!template.every((statement,i)=>matches(statement,ast.body[offset+i],captures))) continue;
    const end=ast.body[offset+template.length-1].range[1], start=ast.body[offset].range[0];
    // Don't discard comments inside the bundle or locals referenced afterward.
    if (ast.comments.some(comment=>comment.range[0]>=start && comment.range[0]<end)) continue;
    const visible=[];
    for (const statement of template) {
      if (statement.type==='LocalStatement') visible.push(...statement.variables.map(v=>captures.get(v.name)));
      if (statement.type==='FunctionDeclaration' && statement.isLocal && statement.identifier) visible.push(captures.get(statement.identifier.name));
    }
    // A legacy beta output can contain a leaked global phi assignment.
    // Never strip the guard if any assigned name is referenced later.
    walk(ast.body.slice(offset,offset+template.length), node=>{
      if(node.type==='AssignmentStatement') for(const target of node.variables)
        if(target.type==='Identifier')visible.push(target.name);
    });
    if (mentions(ast.body.slice(offset+template.length),new Set(visible))) continue;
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
  const originalTree=parse(source);
  const simplified=simplifyTuplePlumbing(source,originalTree);
  let working=simplified || source;
  const tree=simplified ? parse(working) : originalTree;
  const stripped=stripKnownGuard(working,tree);
  if(stripped) working=stripped;
  else {
    const inlined=inlineAdjacentChecks(working,tree);
    if(inlined) working=inlined;
  }
  if (working===source) return {mode:'formatted',source};
  const withoutHelpers=removeUnusedHelpers(working,parse(working));
  if(withoutHelpers)working=withoutHelpers;
  if(simplified) working='-- Tuple helpers simplified assuming standard select/unpack; behavior and debug traces may differ.\n'+working;
  const result=HEADER+working;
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
