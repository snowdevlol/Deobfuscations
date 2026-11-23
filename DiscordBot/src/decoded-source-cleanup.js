'use strict';
const luaparse = require('luaparse');

// Conservative cleanup on already decompiled Lua: local self-assignments and
// jumps to an immediately following label, an adjacent literal return, and
// uninitialized generated locals with no other identifier occurrence. Function-wide label accounting
// deliberately treats same-named labels in distinct blocks as ambiguous.
// No Lua code is executed. Debug hooks/local introspection can observe changes.
function cleanDecodedSource(source, syntax) {
  const unchanged = {source, syntax, changes:0};
  if (!['lua51','lua52'].includes(syntax) || Buffer.byteLength(source) > 1024*1024) return unchanged;
  try {
    const version = syntax === 'lua52' ? '5.2' : '5.1';
    const ast = luaparse.parse(source, {luaVersion:version, scope:true, ranges:true, comments:true});
    const scopes = [{labels:[], jumps:[], blocks:[], nestedNames:new Set(), parent:null}];
    const stack = [{node:ast, scope:scopes[0]}];
    let visited = 0;
    const identifierCounts = new Map();
    while (stack.length) {
      if (++visited > 500000) return unchanged;
      let {node,scope} = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) { for (const child of node) stack.push({node:child,scope}); continue; }
      if (node.type === 'FunctionDeclaration') {scope={labels:[],jumps:[],blocks:[],nestedNames:new Set(),parent:scope};scopes.push(scope);}
      if (node.type === 'Identifier') {
        identifierCounts.set(node.name,(identifierCounts.get(node.name)||0)+1);
        for (let parent=scope.parent;parent;parent=parent.parent) parent.nestedNames.add(node.name);
      }
      if (Array.isArray(node.body)) scope.blocks.push(node.body);
      if (node.type === 'GotoStatement') scope.jumps.push(node);
      if (node.type === 'LabelStatement') scope.labels.push(node);
      for (const [key,value] of Object.entries(node)) {
        if (!['comments','range','loc','globals'].includes(key) && value && typeof value === 'object') stack.push({node:value,scope});
      }
    }
    const generated = /^(?:[LAB]\d+_\d+|v\d+|r\d+|var_\d+|value\d+|local_\d+|Register\d+)$/;
    const edits = [];
    const hasComment = node => (ast.comments || []).some(c => c.range[0] < node.range[1] && c.range[1] > node.range[0]);
    const removedJumps = new Set(), removedNodes = new Set();
    for (const scope of scopes) {
      for (const body of scope.blocks) for (let i=0;i<body.length;i++) {
        const st=body[i], a=st.variables?.[0], b=st.init?.[0];
        if (st.type === 'LocalStatement' && st.init.length === 0 && !hasComment(st) &&
            !/[\r\n]/.test(source.slice(...st.range))) {
          const keep=st.variables.filter(v=>!generated.test(v.name) || identifierCounts.get(v.name)!==1);
          if (keep.length !== st.variables.length) {
            edits.push({start:st.range[0],end:st.range[1],text:keep.length?'local '+keep.map(v=>v.name).join(', '):''});
            if (keep.length) st.variables=keep; else removedNodes.add(st);
          }
        }
        if (st.type === 'AssignmentStatement' && st.variables.length === 1 && st.init.length === 1 &&
            a?.type === 'Identifier' && b?.type === 'Identifier' && a.isLocal && b.isLocal && a.name === b.name &&
            generated.test(a.name) && !hasComment(st))
          { edits.push({start:st.range[0],end:st.range[1]}); removedNodes.add(st); }
        const next=body[i+1];
        // A literal assigned to a private local immediately before returning
        // that one local needs no register; captured values must remain writes.
        if (st.type === 'AssignmentStatement' && st.variables.length === 1 && st.init.length === 1 &&
            a?.type === 'Identifier' && a.isLocal && generated.test(a.name) && !scope.nestedNames.has(a.name) &&
            ['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral'].includes(b?.type) &&
            next?.type === 'ReturnStatement' && next.arguments.length === 1 &&
            next.arguments[0]?.type === 'Identifier' && next.arguments[0].isLocal && next.arguments[0].name === a.name &&
            source.slice(...next.arguments[0].range) === a.name && !hasComment(st) && !hasComment(next)) {
          edits.push({start:st.range[0],end:st.range[1]}); removedNodes.add(st);
          const argument=next.arguments[0];
          edits.push({start:argument.range[0],end:argument.range[1],text:source.slice(...b.range)});
          next.arguments[0]=b;
        }
        if (st.type === 'GotoStatement' && next?.type === 'LabelStatement' && st.label.name === next.label.name &&
            scope.labels.filter(l => l.label.name === st.label.name).length === 1 && !hasComment(st)) {
          edits.push({start:st.range[0],end:st.range[1]});removedJumps.add(st);removedNodes.add(st);
        }
      }
      for (const label of scope.labels) {
        if (scope.labels.filter(l => l.label.name === label.label.name).length !== 1 || hasComment(label)) continue;
        if (!scope.jumps.some(j => j.label.name === label.label.name && !removedJumps.has(j))) { edits.push({start:label.range[0],end:label.range[1]}); removedNodes.add(label); }
      }
    }
    if (!edits.length || edits.length > 10000) return unchanged;
    // Remove the whole otherwise-empty line, but never consume a trailing
    // comment or a neighboring statement. The AST check below guards token
    // joining when removing the newline would change the surrounding code.
    for (const edit of edits) if (!edit.text) {
      const lineStart=source.lastIndexOf('\n',edit.start-1)+1;
      const newline=source.indexOf('\n',edit.end);
      const lineEnd=newline<0?source.length:newline;
      if (/^[ \t]*$/.test(source.slice(lineStart,edit.start)) &&
          /^[ \t\r]*$/.test(source.slice(edit.end,lineEnd))) {
        edit.start=lineStart; edit.end=newline<0?lineEnd:lineEnd+1;
      }
    }
    edits.sort((a,b)=>b.start-a.start);
    let output=source;
    for (const e of edits) output=output.slice(0,e.start)+(e.text || '')+output.slice(e.end);
    // Removing a statement can accidentally join neighboring tokens, e.g.
    // f() / local-copy / (g)() becoming f()(g)(). Require the candidate AST
    // to equal the original AST with precisely these nodes removed.
    for (const scope of scopes) for (const body of scope.blocks) {
      for (let i=body.length-1;i>=0;i--) if (removedNodes.has(body[i])) body.splice(i,1);
    }
    const parsed = luaparse.parse(output,{luaVersion:version,scope:true,comments:true});
    const serialize = tree => JSON.stringify(tree,(key,value)=>
      ['range','loc','comments','globals'].includes(key) ? undefined : value);
    if (serialize(ast) !== serialize(parsed)) return unchanged;
    let outputSyntax=syntax;
    if (syntax === 'lua52') try { luaparse.parse(output,{luaVersion:'5.1',scope:true}); outputSyntax='lua51'; } catch { /* still Lua 5.2 */ }
    return {source:output,syntax:outputSyntax,changes:edits.length};
  } catch { return unchanged; }
}
module.exports={cleanDecodedSource};
