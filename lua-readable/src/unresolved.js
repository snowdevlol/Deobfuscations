import {walk} from './walk.js';

const generated=/^(?:L\d+_\d+|A\d+_\d+|r\d+|v\d+)$/;
const localId=n=>n?.type==='Identifier' && n.isLocal===true;
const blocked=new Set(['FunctionDeclaration','GotoStatement','LabelStatement']);
const supportedStatements=new Set(['LocalStatement','AssignmentStatement','CallStatement','ReturnStatement',
  'IfStatement','DoStatement','WhileStatement','RepeatStatement','ForNumericStatement','ForGenericStatement','BreakStatement']);

// Analyze one function or chunk, allowing only branches/do blocks without
// nested local declarations. A placeholder is nil like the original Lua
// local; it is not a recovered original value. Joins conservatively retain
// "definitely uninitialized" only when it holds on every path. While/repeat
// loop entries conservatively invalidate all locals written in any iteration;
// for-loop bodies remain opaque and invalidate potentially written locals.
function analyzeScope(scope,allocate) {
  const declarations=new Set();
  let safe=scope.body.every(s=>supportedStatements.has(s.type)), hasControl=false;
  const topLevel=new Set(scope.body);
  let localCount=(scope.parameters||[]).length;
  // Lua method declarations have an implicit self parameter.
  if(scope.identifier?.type==='MemberExpression'&&scope.identifier.indexer===':') localCount++;
  for(const parameter of scope.parameters||[]) {
    if(parameter.type==='Identifier' && generated.test(parameter.name)) {
      if(declarations.has(parameter.name)) safe=false;
      declarations.add(parameter.name);
    }
  }
  walk(scope.body,(node,parent,key)=>{
    if(blocked.has(node.type)) safe=false;
    if(node.type.endsWith('Statement') && !supportedStatements.has(node.type)) safe=false;
    if(['IfStatement','DoStatement','WhileStatement','RepeatStatement','ForNumericStatement','ForGenericStatement','BreakStatement'].includes(node.type)) hasControl=true;
    // Hidden for-loop control slots are counted conservatively, even when
    // multiple loops cannot be active at the same time.
    if(node.type==='ForNumericStatement') localCount+=4;
    if(node.type==='ForGenericStatement') localCount+=3+node.variables.length;
    if(node.type==='LocalStatement'&&!topLevel.has(node)) safe=false;
    if(node.type!=='Identifier') return;
    if(/^UNRESOLVED_/.test(node.name)) safe=false;
    if(parent?.type==='LocalStatement' && key==='variables') {
      localCount++;
      if(generated.test(node.name)) {
        if(declarations.has(node.name)) safe=false;
        declarations.add(node.name);
      }
    }
  });
  if(!safe) return {complete:false,count:0};
  const replacements=new Map(), edits=[];
  function collectReads(node,state) {
    const reads=[];
    walk(node,item=>{if(localId(item)&&state.has(item.name)) reads.push(item);});
    reads.sort((a,b)=>(a.range?.[0]??0)-(b.range?.[0]??0));
    for(const read of reads) {
      if(state.get(read.name)!==false) continue;
      if(!replacements.has(read.name)) replacements.set(read.name,null);
      edits.push([read,read.name]);
    }
  }
  function possiblyWritten(node) {
    const written=new Set();
    walk(node,item=>{
      if(item.type==='AssignmentStatement') for(const target of item.variables) if(localId(target)) written.add(target.name);
      if(item.type==='ForNumericStatement' && localId(item.variable)) written.add(item.variable.name);
      if(item.type==='ForGenericStatement') for(const variable of item.variables) if(localId(variable)) written.add(variable.name);
    });
    return written;
  }
  function invalidate(state,written) {
    for(const name of written) if(state.has(name)) state.set(name,true);
  }
  function analyzeBody(body,state) {
    for(const statement of body) {
      if(statement.type==='WhileStatement'||statement.type==='RepeatStatement') {
        const written=possiblyWritten(statement.body);
        const loopState=new Map(state);
        invalidate(loopState,written);
        if(statement.type==='WhileStatement') collectReads(statement.condition,loopState);
        analyzeBody(statement.body,loopState);
        if(statement.type==='RepeatStatement') collectReads(statement.condition,loopState);
        // A while can execute zero times; including every possible write is
        // conservative for both while and repeat and for break/return paths.
        invalidate(state,written);
        continue;
      }
      if(statement.type==='ForNumericStatement'||statement.type==='ForGenericStatement') {
        // Do not rewrite loop bodies/iterators: their lexical loop variables
        // can shadow function registers. Over-approximate their writes instead.
        invalidate(state,possiblyWritten(statement));
        continue;
      }
      if(statement.type==='BreakStatement') continue;
      if(statement.type==='IfStatement') {
        const branches=[];
        for(const clause of statement.clauses) {
          if(clause.condition) collectReads(clause.condition,state);
          branches.push(analyzeBody(clause.body,new Map(state)));
        }
        if(!statement.clauses.some(clause=>clause.type==='ElseClause')) branches.push(new Map(state));
        // Include even branches that return: this may miss some possible
        // placeholders, but it never promotes a mixed path to definite nil.
        for(const name of state.keys()) state.set(name,branches.some(branch=>branch.get(name)!==false));
        continue;
      }
      if(statement.type==='DoStatement') {analyzeBody(statement.body,state);continue;}
      if(statement.type==='LocalStatement') collectReads(statement.init,state);
      else if(statement.type==='AssignmentStatement') {
        for(const target of statement.variables) if(target.type!=='Identifier') collectReads(target,state);
        collectReads(statement.init,state);
      } else if(statement.type==='CallStatement') collectReads(statement.expression,state);
      else if(statement.type==='ReturnStatement') collectReads(statement.arguments,state);
      if(statement.type==='LocalStatement') {
        const init=statement.init, last=init.at(-1);
        const multi=['CallExpression','TableCallExpression','StringCallExpression','VarargLiteral'].includes(last?.type);
        statement.variables.forEach((variable,index)=>{
          if(generated.test(variable.name)) state.set(variable.name,index<init.length || (multi && index>=init.length-1));
        });
      } else if(statement.type==='AssignmentStatement') {
        for(const target of statement.variables) if(localId(target)&&state.has(target.name)) state.set(target.name,true);
      }
    }
    return state;
  }
  analyzeBody(scope.body,new Map());
  // Do not allocate names before this check: skipped scopes must not consume
  // placeholders and make the next run produce different numbering.
  if(localCount+replacements.size>200) return {complete:false,count:0};
  for(const original of replacements.keys()) replacements.set(original,allocate());
  for(const [node,original] of edits) node.name=replacements.get(original);
  if(replacements.size) scope.body.unshift({type:'LocalStatement',variables:[...replacements.values()].map(name=>({type:'Identifier',name,isLocal:true})),init:[]});
  return {complete:!hasControl,count:replacements.size};
}

export function resolveUninitialized(ir) {
  const used=new Set(), functions=[];
  walk(ir.ast,node=>{
    if(node.type==='Identifier') used.add(node.name);
    if(node.type==='FunctionDeclaration') functions.push(node);
  });
  let next=1;
  const allocate=()=>{
    while(used.has(`unresolved_${next}`)) next++;
    const name=`unresolved_${next++}`; used.add(name); return name;
  };
  const root=analyzeScope(ir.ast,allocate);
  let count=root.count;
  for(const fn of functions) count+=analyzeScope(fn,allocate).count;
  // The overall report remains unknown whenever the chunk cannot be fully
  // analyzed, even if individual callbacks were analyzed successfully.
  return {complete:root.complete,count};
}
