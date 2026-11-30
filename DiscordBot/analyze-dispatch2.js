const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');
const fs = require('fs');
const parser = new Parser(); parser.setLanguage(Luau);
const src = fs.readFileSync(process.argv[2], 'utf8');
const tree = parser.parse(src);
const walk = (node, fn) => { fn(node); for (const c of node.children) walk(c, fn); };

// collect conditions of the dispatch variable
const loops = [];
walk(tree.rootNode, n => {
  if ((n.type === 'while_statement' || n.type === 'repeat_statement') && n.children.some(c => c.type === 'true')) loops.push(n);
});

const parseCond = text => {
  const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*(<=|>=|<|>|==|~=)\s*(0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9]+)$/.exec(text.replace(/\s+/g, ''));
  if (!m) return null;
  const raw = m[3].replace(/_/g, '');
  const value = /^0x/i.test(raw) ? parseInt(raw.slice(2), 16) : /^0b/i.test(raw) ? parseInt(raw.slice(2), 2) : parseInt(raw, 10);
  return { name: m[1], op: m[2], value };
};

for (const loop of loops) {
  const block = loop.children.find(c => c.type === 'block');
  const stmts = block.namedChildren;
  if (stmts.length !== 1 || stmts[0].type !== 'if_statement') { console.log('loop body is not a single if'); continue; }
  let variable = null;
  const leaves = [];
  let bad = 0;

  const visitIf = (node, range) => {
    const kids = node.children;
    const branches = [];
    const cond = kids.find(c => c.type === 'binary_expression');
    const thenBlock = kids.slice(kids.findIndex(c => c.type === 'then') + 1).find(c => c.type === 'block');
    branches.push({ cond, block: thenBlock });
    for (const c of kids) {
      if (c.type === 'elseif_statement') branches.push({ cond: c.children.find(k => k.type === 'binary_expression'), block: c.children.find(k => k.type === 'block') });
      if (c.type === 'else_statement') branches.push({ cond: null, block: c.children.find(k => k.type === 'block') });
    }
    const cut = (r, condition, positive) => {
      const { op, value } = condition;
      const [lo, hi] = r;
      switch (op) {
        case '<': return positive ? [lo, Math.min(hi, value - 1)] : [Math.max(lo, value), hi];
        case '<=': return positive ? [lo, Math.min(hi, value)] : [Math.max(lo, value + 1), hi];
        case '>': return positive ? [Math.max(lo, value + 1), hi] : [lo, Math.min(hi, value)];
        case '>=': return positive ? [Math.max(lo, value), hi] : [lo, Math.min(hi, value - 1)];
        case '==': return positive ? [Math.max(lo, value), Math.min(hi, value)] : r;
        default: return r;
      }
    };
    // remaining space after taking the earlier branches
    let remaining = range;
    for (const b of branches) {
      if (!b.cond) { descend(b.block, remaining); continue; }
      const parsed = parseCond(b.cond.text);
      if (!parsed) { bad += 1; continue; }
      if (!variable) variable = parsed.name;
      else if (variable !== parsed.name) bad += 1;
      const taken = cut(remaining, parsed, true);
      descend(b.block, taken);
      remaining = cut(remaining, parsed, false);
    }
  };
  const descend = (block, range) => {
    const kids = block?.namedChildren ?? [];
    if (kids.length === 1 && kids[0].type === 'if_statement') visitIf(kids[0], range);
    else leaves.push(range);
  };
  visitIf(stmts[0], [-Infinity, Infinity]);

  const singletons = leaves.filter(([lo, hi]) => lo === hi).length;
  const unbounded = leaves.filter(([lo]) => lo === -Infinity).length;
  const distinct = new Set(leaves.map(([lo, hi]) => `${lo}:${hi}`)).size;
  console.log(`variable=${variable} leaves=${leaves.length} singletons=${singletons} unbounded=${unbounded} distinct=${distinct} bad=${bad}`);
  console.log('  sample:', leaves.slice(0, 5), 'ranges:', leaves.filter(([lo,hi]) => lo !== hi).slice(0, 3));
}
