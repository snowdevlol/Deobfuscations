const indent = depth => '    '.repeat(depth);
const binaryPrecedence = {or:1,and:2,'<':3,'>':3,'<=':3,'>=':3,'~=':3,'==':3,'..':4,'+':5,'-':5,'*':6,'/':6,'%':6,'^':8};
const list = (items,depth) => items.map(x=>expression(x,depth)).join(', ');
function expression(node,depth=0,parentPrec=0,side='') {
  if(!node) throw new Error('UNSUPPORTED_SYNTAX');
  let text,prec=10;
  switch(node.type) {
    case 'Identifier': return node.name;
    case 'StringLiteral': case 'NumericLiteral': case 'BooleanLiteral': case 'NilLiteral': case 'VarargLiteral': return node.raw;
    case 'MemberExpression': return expression(node.base,depth,9)+node.indexer+node.identifier.name;
    case 'IndexExpression': return expression(node.base,depth,9)+'['+expression(node.index,depth)+']';
    case 'CallExpression': return expression(node.base,depth,9)+'('+list(node.arguments,depth)+')';
    case 'TableCallExpression': return expression(node.base,depth,9)+'('+expression(node.arguments,depth)+')';
    case 'StringCallExpression': return expression(node.base,depth,9)+'('+expression(node.argument,depth)+')';
    case 'TableConstructorExpression': return '{'+node.fields.map(field=>{
      if(field.type==='TableValue') return expression(field.value,depth);
      if(field.type==='TableKeyString') return field.key.name+' = '+expression(field.value,depth);
      if(field.type==='TableKey') return '['+expression(field.key,depth)+'] = '+expression(field.value,depth);
      throw new Error('UNSUPPORTED_SYNTAX');
    }).join(', ')+'}';
    case 'FunctionDeclaration': return 'function('+list(node.parameters,depth)+')\n'+block(node.body,depth+1)+indent(depth)+'end';
    case 'UnaryExpression': {
      prec=7; const op=node.operator==='not'?'not ':node.operator;
      text=op+expression(node.argument,depth,prec,'right'); break;
    }
    case 'BinaryExpression': case 'LogicalExpression': {
      prec=binaryPrecedence[node.operator]; if(!prec) throw new Error('UNSUPPORTED_SYNTAX');
      // Always preserve equal-precedence nested trees; Lua arithmetic and
      // metamethods are not generally associative.
      text=expression(node.left,depth,prec,'child')+' '+node.operator+' '+expression(node.right,depth,prec,'child'); break;
    }
    default: throw new Error('UNSUPPORTED_SYNTAX');
  }
  return prec<parentPrec || (prec===parentPrec && side==='child') ? '('+text+')' : text;
}
function block(body,depth) {return body.map(s=>statement(s,depth)).join('');}
function statement(s,depth) {
  const p=indent(depth), n=depth+1;
  switch(s.type) {
    case 'LocalStatement': return p+'local '+list(s.variables,depth)+(s.init.length?' = '+list(s.init,depth):'')+'\n';
    case 'AssignmentStatement': return p+list(s.variables,depth)+' = '+list(s.init,depth)+'\n';
    case 'CallStatement': return p+expression(s.expression,depth)+'\n';
    case 'ReturnStatement': return p+'return'+(s.arguments.length?' '+list(s.arguments,depth):'')+'\n';
    case 'BreakStatement': return p+'break\n';
    case 'GotoStatement': return p+'goto '+s.label.name+'\n';
    case 'LabelStatement': return p+'::'+s.label.name+'::\n';
    case 'DoStatement': return p+'do\n'+block(s.body,n)+p+'end\n';
    case 'WhileStatement': return p+'while '+expression(s.condition,depth)+' do\n'+block(s.body,n)+p+'end\n';
    case 'RepeatStatement': return p+'repeat\n'+block(s.body,n)+p+'until '+expression(s.condition,depth)+'\n';
    case 'IfStatement': return s.clauses.map((c,i)=>p+(i===0?'if ':c.type==='ElseClause'?'else':'elseif ')+(c.condition?expression(c.condition,depth)+' then':'')+'\n'+block(c.body,n)).join('')+p+'end\n';
    case 'ForNumericStatement': return p+'for '+expression(s.variable)+' = '+expression(s.start)+', '+expression(s.end)+(s.step?', '+expression(s.step):'')+' do\n'+block(s.body,n)+p+'end\n';
    case 'ForGenericStatement': return p+'for '+list(s.variables,depth)+' in '+list(s.iterators,depth)+' do\n'+block(s.body,n)+p+'end\n';
    case 'FunctionDeclaration': return p+(s.isLocal?'local ':'')+'function '+expression(s.identifier,depth)+'('+list(s.parameters,depth)+')\n'+block(s.body,n)+p+'end\n';
    default: throw new Error('UNSUPPORTED_SYNTAX');
  }
}
export function format(ast) {return block(ast.body,0);}
