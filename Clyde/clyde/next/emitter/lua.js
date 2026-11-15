// Clyde Next — Lua/Luau source emitter.
// Produces deterministic, readable, well-formatted Lua/Luau source from IR.
// Consistent indentation, correct precedence, professional formatting.

'use strict';

const PREC = {
  or: 1, and: 2,
  '<': 3, '>': 3, '<=': 3, '>=': 3, '~=': 3, '==': 3,
  '..': 5,
  '+': 6, '-': 6,
  '*': 7, '/': 7, '//': 7, '%': 7,
  unary: 8,
  '^': 10,
};
const RIGHT_ASSOC = new Set(['..', '^']);

const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for',
  'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return',
  'then', 'true', 'until', 'while', 'continue']);

function isIdent(s) {
  return typeof s === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) && !KEYWORDS.has(s);
}

function numLit(v) {
  if (!Number.isFinite(v)) return v > 0 ? '(1/0)' : (v < 0 ? '(-1/0)' : '(0/0)');
  if (Number.isInteger(v)) return String(v);
  return String(v);
}

function strLit(s) {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], k = s.charCodeAt(i);
    if (c === '"') out += '\\"';
    else if (c === '\\') out += '\\\\';
    else if (c === '\n') out += '\\n';
    else if (c === '\r') out += '\\r';
    else if (c === '\t') out += '\\t';
    else if (k < 32 || k === 127) out += '\\' + String(k).padStart(3, '0');
    else out += c;
  }
  return out + '"';
}

function expr(e, d) {
  d = d || 0;
  switch (e.kind) {
    case 'Nil': return 'nil';
    case 'Bool': return e.v ? 'true' : 'false';
    case 'Num': return numLit(e.v);
    case 'Str': return strLit(e.v != null ? e.v : '');
    case 'Name': return e.n;
    case 'Vararg': return '...';
    case 'Paren': return '(' + expr(e.e, d) + ')';
    case 'Bin': {
      const p = PREC[e.op] || 0;
      const ra = RIGHT_ASSOC.has(e.op);
      let a = expr(e.a, d), b = expr(e.b, d);
      const pa = PREC[e.a.op] || 0;
      const pb = PREC[e.b.op] || 0;
      if (pa < p || (pa === p && ra)) a = '(' + a + ')';
      if (pb < p || (pb === p && !ra)) b = '(' + b + ')';
      const sp = /^[A-Za-z]/.test(e.op) ? ' ' : ' ';
      return a + sp + e.op + sp + b;
    }
    case 'Un': {
      let a = expr(e.a, d);
      if ((PREC[e.a.op] || 99) < PREC.unary) a = '(' + a + ')';
      const sp = e.op === 'not' ? ' ' : '';
      if (e.op === '-' && /^[-]/.test(a)) a = '(' + a + ')';
      return e.op + sp + a;
    }
    case 'Index': {
      let o = expr(e.o, d);
      if (needParen(e.o)) o = '(' + o + ')';
      if (e.i && e.i.kind === 'Str' && isIdent(e.i.value)) return o + '.' + e.i.value;
      return o + '[' + expr(e.i, d) + ']';
    }
    case 'Call': {
      let f = expr(e.f, d);
      if (needParen(e.f)) f = '(' + f + ')';
      return f + '(' + (e.args || []).map(x => expr(x, d)).join(', ') + ')';
    }
    case 'Method': {
      let o = expr(e.o, d);
      if (needParen(e.o)) o = '(' + o + ')';
      return o + ':' + e.name + '(' + (e.args || []).map(x => expr(x, d)).join(', ') + ')';
    }
    case 'Table': {
      if (!e.items || !e.items.length) return '{}';
      const parts = (e.items || []).map(it => {
        if (it.key === undefined || it.key === null) return expr(it.value, d);
        if (it.key.kind === 'Str' && isIdent(it.key.value)) return it.key.value + ' = ' + expr(it.value, d);
        return '[' + expr(it.key, d) + '] = ' + expr(it.value, d);
      });
      return '{ ' + parts.join(', ') + ' }';
    }
    case 'Func': {
      const params = (e.params || []).concat(e.isVararg ? ['...'] : []).join(', ');
      const head = 'function(' + params + ')';
      if (!e.body || !e.body.length) return head + ' end';
      return head + '\n' + block(e.body, d + 1) + '\n' + pad(d) + 'end';
    }
    default:
      return '--[[?' + e.kind + ']]nil';
  }
}

function needParen(e) {
  return !(e && (e.kind === 'Name' || e.kind === 'Index' || e.kind === 'Call' ||
    e.kind === 'Method' || e.kind === 'Paren'));
}

const IND = '  ';

function block(stmts, depth) {
  const out = [];
  let hasStatement = false;
  for (const s of stmts) {
    let line = stmt(s, depth);
    if (hasStatement && line && line.trimStart().startsWith('(')) line = pad(depth) + ';' + line.trimStart();
    out.push(line);
    if (line && s.kind !== 'Comment') hasStatement = true;
  }
  return out.filter(x => x !== null && x !== '').join('\n');
}

function pad(d) { return IND.repeat(d); }

function stmt(s, d) {
  const p = pad(d);
  const ex = (e) => expr(e, d);
  switch (s.kind) {
    case 'Local': {
      const names = s.names.join(', ');
      if (!s.values || !s.values.length) return p + 'local ' + names;
      return p + 'local ' + names + ' = ' + s.values.map(ex).join(', ');
    }
    case 'LocalFunction': {
      const params = s.params.concat(s.isVararg ? ['...'] : []).join(', ');
      return p + 'local function ' + s.name + '(' + params + ')\n' +
        block(s.body, d + 1) + '\n' + p + 'end';
    }
    case 'Assign':
      return p + (s.targets || []).map(ex).join(', ') + ' = ' + (s.values || []).map(ex).join(', ');
    case 'CallStat':
      return p + ex(s.call);
    case 'Return':
      return p + 'return' + ((s.values && s.values.length) ? ' ' + s.values.map(ex).join(', ') : '');
    case 'Break': return p + 'break';
    case 'Continue': return p + 'continue';
    case 'Do':
      return p + 'do\n' + block(s.body, d + 1) + '\n' + p + 'end';
    case 'While':
      return p + 'while ' + ex(s.cond) + ' do\n' + block(s.body, d + 1) + '\n' + p + 'end';
    case 'Repeat':
      return p + 'repeat\n' + block(s.body, d + 1) + '\n' + p + 'until ' + ex(s.cond);
    case 'ForNum': {
      const step = s.step ? ', ' + ex(s.step) : '';
      return p + 'for ' + s.var + ' = ' + ex(s.start) + ', ' + ex(s.limit) + step + ' do\n' +
        block(s.body, d + 1) + '\n' + p + 'end';
    }
    case 'ForIn':
      return p + 'for ' + (s.vars || []).join(', ') + ' in ' + (s.iters || []).map(ex).join(', ') + ' do\n' +
        block(s.body, d + 1) + '\n' + p + 'end';
    case 'If': {
      let out = p + 'if ' + ex(s.clauses[0].cond) + ' then\n' + block(s.clauses[0].body, d + 1);
      for (let i = 1; i < (s.clauses || []).length; i++) {
        out += '\n' + p + 'elseif ' + ex(s.clauses[i].cond) + ' then\n' + block(s.clauses[i].body, d + 1);
      }
      if (s.orelse) out += '\n' + p + 'else\n' + block(s.orelse, d + 1);
      return out + '\n' + p + 'end';
    }
    case 'Comment': return p + '-- ' + s.text;
    case 'Raw': return p + s.text;
    default: return p + '-- ?' + s.kind;
  }
}

function emitLua(ir, options = {}) {
  const indent = options.indent || '  ';
  // Override IND if needed
  return block(ir.statements || [], 0);
}

module.exports = { emitLua, expr, stmt, block, isIdent, strLit, numLit };
