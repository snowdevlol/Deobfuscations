// Lexical binding analysis for the luaparse Lua AST. Never executes source.
// Declaration activation follows Lua: initializers precede local declarations,
// local functions are visible in their own body, and repeat locals remain in
// scope through the until condition. Unknown node types fail closed.
export function analyzeBindings(ast) {
  const scopes=[], symbols=[], references=[], nodeSymbol=new WeakMap(),nodeReference=new WeakMap();
  let nextFunction=0;
  const loc=n=>n?.loc?.start ? {line:n.loc.start.line,column:n.loc.start.column,start:n.range[0],end:n.range[1]} : null;
  function scope(parent,kind,fn) {const s={id:scopes.length,parent,kind,fn,bindings:new Map()};scopes.push(s);return s;}
  function declare(s,node,kind) {
    const sym={id:symbols.length,name:node.name,node,kind,scope:s.id,ownerFunction:s.fn,declaration:loc(node),references:[],captured:false};
    symbols.push(sym);s.bindings.set(node.name,sym);nodeSymbol.set(node,sym);return sym;
  }
  function reference(s,node,role) {
    let cur=s,sym;while(cur&&!sym){sym=cur.bindings.get(node.name);cur=cur.parent;}
    const ref={node,name:node.name,role,location:loc(node),symbol:sym?.id??null,functionId:s.fn};
    if(sym) {nodeSymbol.set(node,sym);sym.references.push(ref);if(sym.ownerFunction!==s.fn) sym.captured=true;}
    references.push(ref);nodeReference.set(node,ref);
  }
  function expr(s,n) {
    if(!n)return;
    switch(n.type) {
      case 'Identifier': reference(s,n,'read');break;
      case 'StringLiteral':case 'NumericLiteral':case 'BooleanLiteral':case 'NilLiteral':case 'VarargLiteral':break;
      case 'MemberExpression':expr(s,n.base);break;
      case 'IndexExpression':expr(s,n.base);expr(s,n.index);break;
      case 'CallExpression':expr(s,n.base);for(const a of n.arguments)expr(s,a);break;
      case 'TableCallExpression':expr(s,n.base);expr(s,n.arguments);break;
      case 'StringCallExpression':expr(s,n.base);expr(s,n.argument);break;
      case 'UnaryExpression':expr(s,n.argument);break;
      case 'BinaryExpression':case 'LogicalExpression':expr(s,n.left);expr(s,n.right);break;
      case 'TableConstructorExpression':for(const f of n.fields){if(f.type==='TableKey')expr(s,f.key);expr(s,f.value);}break;
      case 'FunctionDeclaration': fn(s,n);break;
      default:throw new Error('UNSUPPORTED_AST');
    }
  }
  function target(s,n) {
    if(n.type==='Identifier') reference(s,n,'write');
    else if(n.type==='MemberExpression') expr(s,n.base);
    else if(n.type==='IndexExpression'){expr(s,n.base);expr(s,n.index);}
    else throw new Error('UNSUPPORTED_AST');
  }
  function fn(parent,n) {
    const f=scope(parent,'function',++nextFunction);
    // Method declarations provide an implicit `self` parameter.
    if(n.identifier?.type==='MemberExpression'&&n.identifier.indexer===':') declare(f,{name:'self'},'implicit-parameter');
    for(const p of n.parameters) if(p.type==='Identifier')declare(f,p,'parameter');
    body(f,n.body);
  }
  function body(s,statements) {for(const n of statements)stmt(s,n);}
  function stmt(s,n) {
    switch(n.type) {
      case 'LocalStatement':for(const e of n.init)expr(s,e);for(const v of n.variables)declare(s,v,'local');break;
      case 'AssignmentStatement':for(const v of n.variables)target(s,v);for(const e of n.init)expr(s,e);break;
      case 'FunctionDeclaration':
        if(n.isLocal) {declare(s,n.identifier,'local-function');fn(s,n);}
        else {if(n.identifier)target(s,n.identifier);fn(s,n);}break;
      case 'CallStatement':expr(s,n.expression);break;
      case 'ReturnStatement':for(const e of n.arguments)expr(s,e);break;
      case 'DoStatement':body(scope(s,'do',s.fn),n.body);break;
      case 'IfStatement':for(const c of n.clauses){if(c.condition)expr(s,c.condition);body(scope(s,'branch',s.fn),c.body);}break;
      case 'WhileStatement':expr(s,n.condition);body(scope(s,'while',s.fn),n.body);break;
      case 'RepeatStatement':{const child=scope(s,'repeat',s.fn);body(child,n.body);expr(child,n.condition);break;}
      case 'ForNumericStatement':{expr(s,n.start);expr(s,n.end);expr(s,n.step);const child=scope(s,'for',s.fn);declare(child,n.variable,'for');body(child,n.body);break;}
      case 'ForGenericStatement':{for(const e of n.iterators)expr(s,e);const child=scope(s,'for',s.fn);for(const v of n.variables)declare(child,v,'for');body(child,n.body);break;}
      case 'BreakStatement':case 'GotoStatement':case 'LabelStatement':break;
      default:throw new Error('UNSUPPORTED_AST');
    }
  }
  const root=scope(null,'chunk',0);body(root,ast.body);
  return {symbols,references,nodeSymbol,nodeReference,scopes:scopes.map(s=>({id:s.id,parent:s.parent?.id??null,kind:s.kind,functionId:s.fn}))};
}
