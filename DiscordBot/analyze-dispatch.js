const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');
const fs = require('fs');
const parser = new Parser(); parser.setLanguage(Luau);
const src = fs.readFileSync(process.argv[2], 'utf8');
const tree = parser.parse(src);
console.log('errors:', tree.rootNode.hasError);

const walk = (node, fn) => { fn(node); for (const c of node.children) walk(c, fn); };

// find loops with `true` condition
const loops = [];
walk(tree.rootNode, n => {
  if (n.type === 'while_statement' || n.type === 'repeat_statement') {
    const cond = n.children.find(c => c.type === 'binary_expression' || c.type === 'true' || c.type === 'identifier' );
    const trueC = n.children.find(c => c.type === 'true');
    if (trueC) loops.push({ type: n.type, node: n, size: n.endIndex - n.startIndex });
  }
});
console.log('loops with literal true:', loops.length, loops.map(l => `${l.type}:${l.size}`));

// inspect the first: statements in its block
const first = loops.sort((a,b)=>b.size-a.size)[0];
const block = first.node.children.find(c => c.type === 'block');
console.log('block statements:', block.namedChildren.map(c => c.type));

const dispatch = block.namedChildren.find(c => c.type === 'if_statement');
if (dispatch) {
  console.log('root cond:', JSON.stringify(dispatch.children.find(c => c.type === 'binary_expression')?.text));
  // count leaves: descend while a branch body is a single if_statement
  const leaves = [];
  const visitIf = (node, label) => {
    const kids = node.children;
    const branches = [];
    // build branch list: [cond, block]
    const cond = kids.find(c => c.type === 'binary_expression');
    const thenIdx = kids.findIndex(c => c.type === 'then');
    const thenBlock = kids.slice(thenIdx + 1).find(c => c.type === 'block');
    branches.push({ test: true, cond, block: thenBlock });
    for (const c of kids) {
      if (c.type === 'elseif_statement') {
        const cb = c.children.find(k => k.type === 'binary_expression');
        const blk = c.children.find(k => k.type === 'block');
        branches.push({ test: true, cond: cb, block: blk });
      }
      if (c.type === 'else_statement') branches.push({ test: false, block: c.children.find(k => k.type === 'block') });
    }
    for (const b of branches) {
      const stmts = b.block?.namedChildren ?? [];
      if (stmts.length === 1 && stmts[0].type === 'if_statement') visitIf(stmts[0], label);
      else leaves.push({ stmts: stmts.length, text: (b.block?.text ?? '').slice(0, 60) });
    }
  };
  visitIf(dispatch, '');
  console.log('leaves:', leaves.length, 'sample:', leaves.slice(0, 3));
}
