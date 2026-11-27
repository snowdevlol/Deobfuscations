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
while(stack.length){
  const n=stack.pop();
  if(n.type==='comment'){
    edits.push([n.startIndex,n.endIndex]);
  } else for(let i=n.namedChildCount-1;i>=0;i--) stack.push(n.namedChild(i));
}
if(process.argv[2]==='--verify-empty') {
  if(edits.length) throw Error('comments remain');
  process.stdout.write('ok');
  process.exit(0);
}
edits.sort((a,b)=>a[0]-b[0]);
const pieces=[];let cursor=0;
for(const [start,end] of edits){pieces.push(input.slice(cursor,start),' ');cursor=end;}
pieces.push(input.slice(cursor));process.stdout.write(pieces.join(''));
