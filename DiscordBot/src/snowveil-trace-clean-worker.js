'use strict';
// Runs in a resource-limited child. Remove ONLY logger boilerplate comments;
// preserve diagnostic, observed value, callback source and arbitrary comments.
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
    if(n.text==='--[[ simulated return ]]' || n.text==='--[[ simulated instance ]]' ||
       n.text==='-- Arena Env: Path2D uses a simulated two-point offset-only cubic curve')
      edits.push([n.startIndex,n.endIndex]);
  } else for(let i=n.namedChildCount-1;i>=0;i--) stack.push(n.namedChild(i));
}
edits.sort((a,b)=>a[0]-b[0]);
const pieces=[];let cursor=0;
for(const [start,end] of edits){pieces.push(input.slice(cursor,start),' ');cursor=end;}
pieces.push(input.slice(cursor));process.stdout.write(pieces.join(''));
