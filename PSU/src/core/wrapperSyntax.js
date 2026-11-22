import luaparse from 'luaparse';

// Prepare the supported Luau subset for the existing Lua AST analyzer. Only
// code tokens are edited: string/long-string/comment bytes remain untouched.
// Compound assignment is lowered only for a plain identifier, and its complete
// RHS is parenthesized so its parsed expression keeps Luau's grouping. Complex
// lvalues and other unsupported syntax are rejected rather than guessed.
export function parseWrapperSyntax(source) {
  if(typeof source!=='string')throw new Error('PSU_PARSE_FAILED');
  let output='',i=0,previous=null;const updates=[];
  const append=text=>{output+=text;};
  function longBracket(at) {
    const m=/^\[(=*)\[/.exec(source.slice(at));
    if(!m)return null;
    const end=source.indexOf(']'+m[1]+']',at+m[0].length);
    if(end<0)throw new Error('PSU_PARSE_FAILED');
    return end+m[1].length+2;
  }
  function protectedString(at,quote) {
    let p=at+1;
    while(p<source.length){if(source[p]==='\\'){p+=2;continue;}if(source[p]===quote)return p+1;p++;}
    throw new Error('PSU_PARSE_FAILED');
  }
  while(i<source.length) {
    const c=source[i];
    if(c==='"'||c==="'"){const end=protectedString(i,c);append(source.slice(i,end));i=end;previous='literal';continue;}
    if(c==='-'&&source[i+1]==='-') {
      const end=longBracket(i+2);
      if(end!==null){append(source.slice(i,end));i=end;continue;}
      let p=source.indexOf('\n',i+2);if(p<0)p=source.length;append(source.slice(i,p));i=p;continue;
    }
    if(c==='['){const end=longBracket(i);if(end!==null){append(source.slice(i,end));i=end;previous='literal';continue;}}
    if(/\s/.test(c)){append(c);i++;continue;}
    if(/[A-Za-z_]/.test(c)){
      let end=i+1;while(end<source.length&&/[A-Za-z0-9_]/.test(source[end]))end++;
      const name=source.slice(i,end),start=output.length;let p=end;
      while(p<source.length&&/\s/.test(source[p]))p++;
      const operator=['..','+','-','*','/','%','^'].find(op=>source.startsWith(op+'=',p));
      if(operator){
        if(previous==='.'||previous===':')throw new Error('PSU_UNSUPPORTED_COMPOUND_TARGET');
        append(source.slice(i,p));append('='+name+operator+' ');updates.push({start,open:output.length});i=p+operator.length+1;previous='operator';continue;
      }
      append(name);i=end;previous='identifier';continue;
    }
    // Reject complex lvalues, unsupported compound operators and malformed
    // compound syntax; do not accidentally rewrite just the last field name.
    if(['..','//','+','-','*','/','%','^'].some(op=>source.startsWith(op+'=',i)))throw new Error('PSU_UNSUPPORTED_COMPOUND_TARGET');
    const entity=Object.entries({'&lt;':'<','&gt;':'>','&amp;':'&'}).find(([text])=>source.startsWith(text,i));
    if(entity){append(entity[1]);i+=entity[0].length;previous=entity[1];continue;}
    append(c);i++;previous=c;
  }
  let ast;
  try{ast=luaparse.parse(output,{luaVersion:'5.2',ranges:true,encodingMode:'x-user-defined'});}catch{throw new Error('PSU_PARSE_FAILED');}
  if(!updates.length)return {source:output,ast,updates:0};
  const wanted=new Map(updates.map(u=>[u.start,u])),stack=[ast];
  while(stack.length){
    const node=stack.pop();if(!node||typeof node!=='object')continue;
    if(Array.isArray(node)){for (const child of node) stack.push(child);continue;}
    if(node.type==='AssignmentStatement'&&wanted.has(node.range?.[0])){
      const item=wanted.get(node.range[0]);
      if(node.variables.length!==1||node.init.length!==1||node.variables[0].type!=='Identifier'||!node.init[0].range)throw new Error('PSU_PARSE_FAILED');
      item.close=node.init[0].range[1];wanted.delete(node.range[0]);
    }
    for(const [key,value] of Object.entries(node))if(!['loc','range','comments','globals'].includes(key)&&value&&typeof value==='object')stack.push(value);
  }
  if(wanted.size)throw new Error('PSU_PARSE_FAILED');
  const inserts=updates.flatMap(item=>[{at:item.open,text:'('},{at:item.close,text:')'}]).sort((a,b)=>b.at-a.at);
  for(const {at,text} of inserts)output=output.slice(0,at)+text+output.slice(at);
  try{ast=luaparse.parse(output,{luaVersion:'5.2',ranges:true,encodingMode:'x-user-defined'});}catch{throw new Error('PSU_PARSE_FAILED');}
  return {source:output,ast,updates:updates.length};
}
