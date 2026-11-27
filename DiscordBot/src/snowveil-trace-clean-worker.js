'use strict';
// Runs in a resource-limited child. Only syntax-tree comments are removed;
// comment-like strings and expressions are never scanned as comments.
const Parser=require('tree-sitter');
const parser=new Parser();parser.setLanguage(require('tree-sitter-luau'));
const fs=require('node:fs');
const input=fs.readFileSync(0,'utf8');
const tree=parser.parse(input);
if(tree.rootNode.hasError) throw Error('invalid trace syntax');
const edits=[];const stack=[tree.rootNode];
// Only the exact acyclic two-element logger graph is eligible. Constructor
// calls and their order are retained; parentheses prevent multiple-return
// expansion from the final expression. Unknown graphs/cycles stay untouched.
const number = '-?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
const offset = `UDim2\\.fromOffset\\(\\s*${number}\\s*,\\s*${number}\\s*\\)`;
const point = `Path2DControlPoint\\.new\\(\\s*${offset}\\s*,\\s*${offset}\\s*,\\s*${offset}\\s*\\)`;
const graph = new RegExp(`^\\(function\\s*\\(\\s*\\)\\s*local\\s+__arena_graph\\s*=\\s*\\{\\s*\\}\\s*__arena_graph\\s*\\[\\s*1\\s*\\]\\s*=\\s*\\{\\s*\\}\\s*__arena_graph\\s*\\[\\s*1\\s*\\]\\s*\\[\\s*1\\s*\\]\\s*=\\s*(${point})\\s*__arena_graph\\s*\\[\\s*1\\s*\\]\\s*\\[\\s*2\\s*\\]\\s*=\\s*(${point})\\s*return\\s+__arena_graph\\s*\\[\\s*1\\s*\\]\\s*end\\s*\\)\\s*\\(\\s*\\)$`);
while(stack.length){
  const n=stack.pop();
  if(n.type==='comment'){
    if (process.argv[2] === '--verify-empty') { edits.push([n.startIndex,n.endIndex,' ']); continue; }
    // Remove an otherwise empty comment line, not the preceding newline.
    // Inline comments are replaced with whitespace to preserve token spacing.
    const lineStart=input.lastIndexOf('\n',n.startIndex-1)+1;
    const nextNewline=input.indexOf('\n',n.endIndex);
    const lineEnd=nextNewline<0 ? input.length : nextNewline;
    const alone=/^[ \t]*$/.test(input.slice(lineStart,n.startIndex)) && /^[ \t\r]*$/.test(input.slice(n.endIndex,lineEnd));
    edits.push(alone ? [lineStart,nextNewline<0 ? lineEnd : lineEnd+1,''] : [n.startIndex,n.endIndex,' ']);
  } else if (process.argv[2]!=='--verify-empty' && n.type==='function_call' && input.startsWith('(function',n.startIndex)) {
    const match=n.endIndex-n.startIndex<=16384 ? graph.exec(n.text) : null;
    if(match) edits.push([n.startIndex,n.endIndex,`{ (${match[1]}), (${match[2]}) }`]);
    else for(let i=n.namedChildCount-1;i>=0;i--) stack.push(n.namedChild(i));
  } else for(let i=n.namedChildCount-1;i>=0;i--) stack.push(n.namedChild(i));
}
if(process.argv[2]==='--verify-empty') {
  if(edits.length) throw Error('comments remain');
  process.stdout.write('ok');
  process.exit(0);
}
edits.sort((a,b)=>a[0]-b[0]);
const pieces=[];let cursor=0;
for(const [start,end,replacement] of edits){if(start<cursor) throw Error('overlapping edit');pieces.push(input.slice(cursor,start),replacement);cursor=end;}
pieces.push(input.slice(cursor));
let result=pieces.join('');
// Discard unused *bindings*, never calls: restrict to unique top-level logger
// temporaries initialized by a known Path2D/Instance method call. A name
// appearing anywhere else is left intact (including inner scopes).
if(Buffer.byteLength(result)<=512*1024) {
  const parsed=parser.parse(result), names=new Map(), todo=[parsed.rootNode];
  while(todo.length) {
    const n=todo.pop();
    if(n.type==='identifier' && /^v[0-9]+$/.test(n.text)) names.set(n.text,(names.get(n.text)||0)+1);
    for(let i=n.namedChildCount-1;i>=0;i--) todo.push(n.namedChild(i));
  }
  const changes=[];
  const methods=new Set(['SetControlPoints','GetControlPoints','GetPositionOnCurve','GetTangentOnCurve','GetLength','GetBoundingRect','GetMaxControlPoints','Destroy','IsA']);
  for(const n of parsed.rootNode.namedChildren) {
    if(n.type!=='variable_declaration') continue;
    const assignment=n.namedChildren[0];
    if(!assignment || assignment.type!=='assignment_statement') continue;
    const vars=assignment.namedChildren[0], exprs=assignment.namedChildren[1];
    if(!vars || !exprs || vars.namedChildCount!==1 || exprs.namedChildCount!==1) continue;
    const id=vars.namedChildren[0], call=exprs.namedChildren[0];
    if(id.type!=='identifier'||!/^v[0-9]+$/.test(id.text)||names.get(id.text)!==1||call.type!=='function_call') continue;
    const callee=call.childForFieldName('name');
    if(!callee||callee.type!=='method_index_expression') continue;
    const obj=callee.childForFieldName('table'),method=callee.childForFieldName('method');
    if(!obj||obj.type!=='identifier'||!/^v[0-9]+$/.test(obj.text)||!method||!methods.has(method.text)) continue;
    changes.push([n.startIndex,n.endIndex,call.text]);
  }
  const out=[];let at=0;
  for(const [a,b,text] of changes){out.push(result.slice(at,a),text);at=b;}
  out.push(result.slice(at));result=out.join('');
}
// Scope-aware inference is optional for larger traces to bound cost; names are
// descriptive guesses, not recovered identifiers. Never rename giant inputs.
if(Buffer.byteLength(result)<=512*1024) result=require('./luau-semantic-renamer').renameLuauRegisters(result,{traceMethodNames:true});
process.stdout.write(result);
