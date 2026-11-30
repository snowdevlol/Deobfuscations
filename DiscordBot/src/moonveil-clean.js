'use strict';
// MoonVeil 2.x cleaner.
//
// The constants pass hands back the same program with readable numbers. This
// hands back the same program with readable *names and control flow*: the
// standard library a chunk reaches for through `getfenv()`, the boxes it hides
// values in, the registers it reuses one statement at a time, and the state
// variable whose numbers are really the addresses of its own blocks.
//
// Every step is text in, text out, and none of them decides whether the result
// ships — the engine runs the upload against the cleaned copy first. What the
// module promises is that each rewrite is one a reader can check by eye: a local
// named after the library function it holds is that function, a box built as
// `{[3] = x}` holds `x` at 3 and nothing else, and `pc = 774` means "continue at
// the block that serves 774".

const { luauParser, structureLayout } = require('./moonveil-v2');

const LIBRARIES = new Set(['bit32', 'string', 'table', 'math', 'os', 'coroutine', 'utf8', 'debug', 'buffer']);
const LIBRARY_PATH = /^(bit32|string|table|math|os|coroutine|utf8|buffer)\.([A-Za-z_]\w*)$/;
const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in',
  'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while', 'continue', 'goto']);
const COMPARISONS = new Set(['<', '<=', '>', '>=', '==']);

const parse = source => {
  try {
    const tree = luauParser().parse(String(source ?? ''));
    return tree && !tree.rootNode.hasError ? tree : null;
  } catch {
    return null;
  }
};

const spliceAll = (text, edits) => {
  let out = text;
  for (const edit of [...edits].sort((a, b) => b.from - a.from)) {
    out = out.slice(0, edit.from) + edit.with + out.slice(edit.to);
  }
  return out;
};

const walk = (node, visit) => {
  visit(node);
  for (const child of node.children) walk(child, visit);
};

const isFunction = node => node.type === 'function_definition' || node.type === 'function_declaration';

/** The two ways this grammar writes an index: `a.b` and `a[b]`. */
const indexed = node => {
  if (node?.type === 'bracket_index_expression') return { object: node.children[0], index: node.children[2] };
  if (node?.type === 'dot_index_expression') return { object: node.children[0], index: node.children[2] };
  return null;
};

/** A constant key, as text: `"bit32"` is `bit32`, `9` is `9`. */
const literalKey = index => {
  if (!index) return null;
  if (index.type === 'number') return index.text.replace(/_/g, '');
  if (index.type === 'string') {
    const content = index.namedChildren.find(child => child.type === 'string_content');
    if (!content) return null;
    if (/^\[=*\[/.test(index.text)) return content.text;
    return content.text.replace(/\\(.)/g, '$1');
  }
  if (index.type === 'identifier') return index.text;
  return null;
};

const lastName = node => {
  const parts = indexed(node);
  if (!parts) return node?.type === 'identifier' ? node.text : '';
  return literalKey(parts.index) || lastName(parts.object);
};

const digits = value => {
  const text = String(value ?? '').trim();
  if (!/^-?\d+$/.test(text)) return null;
  const number = Number(text);
  return Number.isSafeInteger(number) ? number : null;
};

const numberIn = node => {
  if (!node) return null;
  if (node.type === 'number') return digits(node.text);
  if (node.type === 'parenthesized_expression') {
    return numberIn(node.namedChildren[0]);
  }
  if (node.type === 'unary_expression') {
    const [operator, operand] = node.children;
    if (operator?.type === '-') {
      const value = numberIn(operand);
      return value === null ? null : -value;
    }
  }
  return null;
};

/** The targets of a declaration or an assignment, as a list of identifiers. */
const targets = node => {
  const head = node.type === 'variable_declaration' ? node.children[1] : node.children[0];
  const list = head?.type === 'assignment_statement' ? head.children[0] : head;
  return list?.namedChildren?.filter(child => child.type === 'identifier') ?? [];
};

/** The values of a declaration or an assignment. */
const values = node => {
  const head = node.type === 'variable_declaration' ? node.children[1] : node;
  const list = head?.type === 'assignment_statement' ? head.children[2] : null;
  return list?.namedChildren ?? [];
};

const parameterNames = node => {
  const parameters = node.children.find(child => child.type === 'parameters');
  return (parameters?.namedChildren ?? [])
    .map(parameter => (parameter.type === 'parameter' ? parameter.namedChildren[0]?.text : parameter.text))
    .filter(Boolean);
};

const bodyOf = node => node.children.find(child => child.type === 'block') || null;

/** The blocks a statement owns, including the ones behind `else`/`elseif`. */
const childBlocks = node => {
  const out = [];
  const visit = current => {
    for (const child of current.children) {
      if (child.type === 'block') out.push(child);
      else if (child.type === 'else_statement' || child.type === 'elseif_statement' || child.type === 'if_statement') visit(child);
      else if (child.type === 'do_statement') {
        const inner = bodyOf(child);
        if (inner) out.push(inner);
      }
    }
  };
  visit(node);
  return out;
};

/** Every local that a box declaration wraps, in either shape. */
function boxTargets(tree) {
  const names = [];
  walk(tree.rootNode, node => {
    if (node.type !== 'assignment_statement') return;
    const target = targets(node)[0];
    const value = values(node)[0];
    if (!target || !value || value.type !== 'table_constructor') return;
    const fields = value.namedChildren.filter(child => child.type === 'field');
    if (fields.length < 1 || fields.length > 2) return;
    const pairs = fields.map(field => {
      const [key, fieldValue] = field.children.filter(child => !['[', ']', '='].includes(child.type));
      return { key: literalKey(key), value: fieldValue };
    });
    const held = pairs.find(pair => pair.key === '3');
    if (held?.value?.type === 'identifier' && held.value.text === target.text) names.push(target.text);
  });
  return names;
}

/** The nearest enclosing function that declares this name, or the chunk. */
function scopeOf(node, name, scopes) {
  for (let current = ownerOf(node); current; current = ownerOf(current.parent)) {
    if (scopes.get(current)?.has(name)) return current;
    if (current.type === 'chunk') return null;
  }
  return null;
}

function ownerOf(node) {
  for (let current = node; current; current = current.parent) {
    if (isFunction(current)) return current;
    if (current.type === 'chunk') return current;
  }
  return null;
}

/** Parameters and `local` names declared directly in one function. */
function declaredIn(scope) {
  const names = new Map();
  if (isFunction(scope)) {
    for (const name of parameterNames(scope)) names.set(name, scope.startIndex);
  }
  const collect = block => {
    for (const statement of block?.namedChildren ?? []) {
      if (statement.type === 'variable_declaration') {
        for (const target of targets(statement)) {
          if (!names.has(target.text)) names.set(target.text, target.startIndex);
        }
      }
      if (statement.type === 'function_declaration') {
        const name = statement.children.find(child => child.type === 'identifier');
        if (name && !names.has(name.text)) names.set(name.text, name.startIndex);
      }
      for (const inner of childBlocks(statement)) collect(inner);
    }
  };
  collect(isFunction(scope) ? bodyOf(scope) : scope);
  return names;
}

const allScopes = tree => {
  const scopes = new Map();
  walk(tree.rootNode, node => {
    if (!isFunction(node) && node.type !== 'chunk') return;
    const names = declaredIn(node);
    if (names.size) scopes.set(node, names);
  });
  return scopes;
};

const evaluate = (node, known) => {
  if (!node) return null;
  if (node.type === 'identifier') {
    if (LIBRARIES.has(node.text)) return node.text;
    return known.get(node.text) || null;
  }
  const parts = indexed(node);
  if (parts) {
    const base = evaluate(parts.object, known);
    const key = literalKey(parts.index);
    return base && key ? `${base}.${key}` : null;
  }
  if (/^getfenv\s*\(\s*\)$/.test(node.text)) return 'getfenv()';
  return null;
};

/** Walk statements in source order, keeping what each local holds. */
const scanStatements = (block, known, visit) => {
  for (const statement of block?.namedChildren ?? []) {
    visit(statement, known);
    for (const inner of childBlocks(statement)) scanStatements(inner, known, visit);
  }
};

/**
 * `getfenv()` reached through a table: `a._["bit32"]["bxor"]` is `bit32.bxor`.
 *
 * The chunk keeps the real environment in a local so the machine table can hand
 * out primitives by name at run time. A reader does not need the detour: after
 * this pass the call sites say what they call.
 */
function resolveGlobals(source) {
  const text = String(source ?? '');
  const tree = parse(text);
  if (!tree) return text;
  const fenvNames = new Set();
  const looksLikeFenv = node => Boolean(node) && /^getfenv\s*\(\s*\)$/.test(node.text);
  walk(tree.rootNode, node => {
    if (node.type === 'assignment_statement' || node.type === 'variable_declaration') {
      const list = values(node);
      if (!looksLikeFenv(list[0])) return;
      for (const target of targets(node)) fenvNames.add(target.text);
      return;
    }
    // `{ _ = getfenv(), ... }` — the machine table carries the environment as a
    // field and reads it back as `a._["bit32"]`.
    if (node.type === 'field') {
      const [name, , value] = node.children;
      if (name?.type === 'identifier' && looksLikeFenv(value)) fenvNames.add(name.text);
    }
  });
  if (!fenvNames.size) return text;

  // `_.a["bit32"]["bxor"]` is two reads stacked: rewriting both would splice the
  // same text twice, so only the innermost one that names the environment is
  // taken here and the outer is read back from the rewritten chunk.
  const holdsFenv = node => {
    let found = false;
    walk(node, inner => {
      if (found) return;
      const parts = indexed(inner);
      if (parts && fenvNames.has(lastName(parts.object))) found = true;
    });
    return found;
  };
  const first = [];
  walk(tree.rootNode, node => {
    // Only the bracketed form: `.a` is the machine table's own path, and treating
    // it as a library read would rewrite the chain into itself.
    if (node.children[1]?.type !== '[') return;
    const parts = indexed(node);
    if (!parts || parts.index?.type !== 'string') return;
    if (!fenvNames.has(lastName(parts.object))) return;
    const key = literalKey(parts.index);
    if (!key) return;
    if (parts.object.type !== 'identifier' && holdsFenv(parts.object)) return;
    first.push({ from: node.startIndex, to: node.endIndex, with: key });
  });
  if (!first.length) return text;
  const out = spliceAll(text, first);

  const tree2 = parse(out);
  if (!tree2) return out;
  const second = [];
  walk(tree2.rootNode, node => {
    const parts = indexed(node);
    if (!parts || parts.object?.type !== 'identifier' || !LIBRARIES.has(parts.object.text)) return;
    const key = literalKey(parts.index);
    if (!key || !/^[A-Za-z_]\w*$/.test(key)) return;
    second.push({ from: node.startIndex, to: node.endIndex, with: `${parts.object.text}.${key}` });
  });
  return second.length ? spliceAll(out, second) : out;
}

/**
 * `d, i = i["bxor"], bit32` is one statement doing two things: taking a field of
 * the library `i` already holds, and putting the library back into `i` for the
 * next line. Both halves are written out: the field becomes the path it names,
 * and the re-read of a value that is already in the register goes away.
 */
function foldLibraryReads(source) {
  const text = String(source ?? '');
  const tree = parse(text);
  if (!tree) return text;
  const edits = [];
  const visit = (statement, known) => {
    if (statement.type !== 'assignment_statement' && statement.type !== 'variable_declaration') return;
    const left = targets(statement);
    const right = values(statement);
    if (!left.length || left.length !== right.length) return;
    const resolved = right.map(value => evaluate(value, known));
    const paths = right.map((value, index) => (resolved[index] && LIBRARY_PATH.test(resolved[index]) ? resolved[index] : null));
    const redundant = left.map((target, index) => Boolean(known.get(target.text)) && known.get(target.text) === resolved[index]);
    const useful = left.map((target, index) => !redundant[index]);
    if (!paths.some(Boolean) && !redundant.some(Boolean)) {
      left.forEach((target, index) => (resolved[index] ? known.set(target.text, resolved[index]) : known.delete(target.text)));
      return;
    }
    const keptLeft = left.filter((target, index) => useful[index]).map(target => target.text);
    const keptRight = right.map((value, index) => paths[index] || value.text).filter((text, index) => useful[index]);
    if (keptLeft.length && (keptLeft.length !== left.length || keptRight.some((text, index) => text !== right[index].text))) {
      const isLocal = statement.type === 'variable_declaration';
      edits.push({
        from: statement.startIndex,
        to: statement.endIndex,
        with: `${isLocal ? 'local ' : ''}${keptLeft.join(', ')} = ${keptRight.join(', ')}`,
      });
    }
    left.forEach((target, index) => (resolved[index] ? known.set(target.text, resolved[index]) : known.delete(target.text)));
  };
  walk(tree.rootNode, node => {
    if (!isFunction(node) && node.type !== 'chunk') return;
    const body = isFunction(node) ? bodyOf(node) : node;
    if (body) scanStatements(body, new Map(), visit);
  });
  return edits.length ? spliceAll(text, edits) : text;
}

/**
 * `x = {[3] = x}` is a box holding `x` at key 3, written so the value cannot be
 * recognised from the declaration. Where every use of `x` in its scope is
 * `x[3]`, the box has no other purpose and both the declaration and the key go.
 */
function unboxLocals(source) {
  const text = String(source ?? '');
  const tree = parse(text);
  if (!tree) return text;
  const scopes = allScopes(tree);
  const boxes = [];
  walk(tree.rootNode, node => {
    if (node.type !== 'assignment_statement') return;
    const target = targets(node)[0];
    const value = values(node)[0];
    if (!target || !value || value.type !== 'table_constructor') return;
    const fields = value.namedChildren.filter(child => child.type === 'field');
    if (fields.length < 1 || fields.length > 2) return;
    const pairs = fields.map(field => {
      const [key, fieldValue] = field.children.filter(child => !['[', ']', '='].includes(child.type));
      return { key: literalKey(key), value: fieldValue };
    });
    const held = pairs.find(pair => pair.key === '3');
    if (!held || held.value?.type !== 'identifier' || held.value.text !== target.text) return;
    if (!pairs.every(pair => pair.key === '3' || pair.key === '1')) return;
    const owner = scopeOf(node, target.text, scopes);
    if (!owner) return;
    boxes.push({ node, owner, name: target.text, indirect: pairs.length === 2 });
  });
  if (!boxes.length) return text;
  const byOwner = new Map();
  for (const box of boxes) {
    if (!byOwner.has(box.owner)) byOwner.set(box.owner, new Map());
    byOwner.get(box.owner).set(box.name, box);
  }
  const blocked = new Set();
  const selfWrite = new Map();
  walk(tree.rootNode, node => {
    const parts = indexed(node);
    if (!parts || parts.object?.type !== 'identifier') return;
    const owner = scopeOf(node, parts.object.text, scopes);
    const box = owner && byOwner.get(owner)?.get(parts.object.text);
    if (!box) return;
    const key = literalKey(parts.index);
    if (key === '3') return;
    // `x[2] = x` is the second half of the two-field box, not a use of it.
    const statement = node.parent?.type === 'variable_list' ? node.parent.parent : node.parent;
    if (key === '2' && box.indirect && statement?.type === 'assignment_statement') {
      const [variables, , expressions] = statement.children;
      if (variables?.namedChildren?.[0]?.startIndex === node.startIndex && expressions?.namedChildren?.[0]?.text === box.name) {
        selfWrite.set(box, statement);
        return;
      }
    }
    blocked.add(box);
  });
  const edits = [];
  const active = new Set(boxes.filter(box => !blocked.has(box)));
  for (const box of active) {
    edits.push({ from: box.node.startIndex, to: box.node.endIndex, with: '' });
    const tail = selfWrite.get(box);
    if (tail) edits.push({ from: tail.startIndex, to: tail.endIndex, with: '' });
  }
  walk(tree.rootNode, node => {
    const parts = indexed(node);
    if (!parts || parts.object?.type !== 'identifier') return;
    const owner = scopeOf(node, parts.object.text, scopes);
    const box = owner && byOwner.get(owner)?.get(parts.object.text);
    if (!box || !active.has(box) || literalKey(parts.index) !== '3') return;
    edits.push({ from: parts.object.startIndex, to: node.endIndex, with: parts.object.text });
  });
  return edits.length ? spliceAll(text, edits) : text;
}

/** The width of the ring the machine hands its payload: what `:q({ … })` is given. */
function ringWidth(source) {
  const tree = parse(source);
  if (!tree) return 0;
  let width = 0;
  walk(tree.rootNode, node => {
    if (node.type !== 'function_call') return;
    const callee = node.children[0];
    const parts = callee?.type === 'method_index_expression'
      ? { object: callee.children[0], index: callee.children[2] }
      : callee?.type === 'identifier' ? { index: callee } : indexed(callee);
    if (!parts || parts.index?.text !== 'q') return;
    const ring = node.children[1]?.namedChildren.find(child => child.type === 'table_constructor');
    if (!ring) return;
    const fields = ring.namedChildren.filter(child => child.type === 'field');
    const positional = fields.every(field => {
      if (field.children.some(child => ['[', ']', '='].includes(child.type))) return false;
      return field.namedChildren.length === 1 && field.namedChildren[0].type === 'identifier';
    });
    if (positional) width = Math.max(width, fields.length);
  });
  return width;
}

/**
 * The ring's readers ask for `c[9][3]`, the box's value at key 3. Once the ring
 * is unboxed the key is gone: `c[9]` carries the value itself.
 */
function dropRingBoxReads(source, width) {
  const text = String(source ?? '');
  if (!width) return text;
  const tree = parse(text);
  if (!tree) return text;
  const edits = [];
  walk(tree.rootNode, node => {
    const parts = indexed(node);
    if (!parts || literalKey(parts.index) !== '3') return;
    const inner = indexed(parts.object);
    if (!inner) return;
    const slot = digits(literalKey(inner.index));
    if (slot === null || slot < 1 || slot > width) return;
    edits.push({ from: parts.index.startIndex - 1, to: node.endIndex, with: '' });
  });
  return edits.length ? spliceAll(text, edits) : text;
}

/**
 * Name a local after the library function it holds, and a function's table
 * parameter after the role it plays.
 */
function nameLocals(source, options = {}) {
  const text = String(source ?? '');
  const tree = parse(text);
  if (!tree) return text;
  const scopes = allScopes(tree);
  if (!scopes.size) return text;
  // `x = {[3] = x}` is about to make `x` a box; naming the box after the value
  // inside it would be a lie the reader has to undo.
  const boxed = options.skipBoxed ? new Set(boxTargets(tree)) : new Set();
  const taken = new Set();
  for (const names of scopes.values()) for (const name of names.keys()) taken.add(name);

  const wanted = new Map();
  const visit = (statement, known) => {
    if (statement.type !== 'assignment_statement' && statement.type !== 'variable_declaration') return;
    const left = targets(statement);
    const right = values(statement);
    if (!left.length || left.length !== right.length) return;
    const resolved = right.map(value => evaluate(value, known));
    left.forEach((target, index) => {
      if (boxed.has(target.text)) return;
      const path = resolved[index];
      const library = path && LIBRARY_PATH.exec(path);
      const wish = library ? library[2] : path === 'getfenv()' ? 'fenv' : null;
      if (wish && !KEYWORDS.has(wish)) {
        const owner = scopeOf(target, target.text, scopes);
        if (owner && !(wanted.get(owner)?.has(target.text))) {
          if (!wanted.has(owner)) wanted.set(owner, new Map());
          wanted.get(owner).set(target.text, wish);
        }
      }
      if (path) known.set(target.text, path);
      else known.delete(target.text);
    });
  };
  walk(tree.rootNode, node => {
    if (!isFunction(node) && node.type !== 'chunk') return;
    const body = isFunction(node) ? bodyOf(node) : node;
    if (body) scanStatements(body, new Map(), visit);
  });

  const renames = new Map();
  for (const [scope, perScope] of wanted) {
    const chosen = new Map();
    for (const [name, wish] of perScope) {
      let candidate = wish;
      let counter = 2;
      while (taken.has(candidate) && candidate !== name) candidate = `${wish}${counter++}`;
      if (candidate === name) continue;
      taken.add(candidate);
      chosen.set(name, candidate);
    }
    if (chosen.size) renames.set(scope, chosen);
  }
  if (!renames.size) return text;

  const edits = [];
  const seen = new Set();
  walk(tree.rootNode, node => {
    if (node.type !== 'identifier' || seen.has(node.startIndex)) return;
    const scope = scopeOf(node, node.text, scopes);
    if (!scope) return;
    const next = renames.get(scope)?.get(node.text);
    if (!next) return;
    seen.add(node.startIndex);
    edits.push({ from: node.startIndex, to: node.endIndex, with: next });
  });
  return edits.length ? spliceAll(text, edits) : text;
}

/** The interval of state numbers one branch of the chain serves. */
const bounds = (condition, name, from, to) => {
  if (!condition || condition.type !== 'binary_expression') return null;
  const [left, operator, right] = condition.children;
  if (!COMPARISONS.has(operator?.type)) return null;
  if (left?.type !== 'identifier' || left.text !== name) return null;
  const value = numberIn(right);
  if (value === null) return null;
  if (operator.type === '<') return [from, Math.min(to, value - 1)];
  if (operator.type === '<=') return [from, Math.min(to, value)];
  if (operator.type === '>') return [Math.max(from, value + 1), to];
  if (operator.type === '>=') return [Math.max(from, value), to];
  if (value < from || value > to) return null;
  return [value, value];
};

/** Every terminal block of a dispatch chain, with the states it serves. */
function dispatchLeaves(statement, name, from = -Infinity, to = Infinity, leaves = []) {
  const branches = chainBranches(statement);
  if (!branches) return null;
  let low = from;
  for (const branch of branches) {
    if (branch.condition === null) {
      if (low <= to) leaves.push({ lo: low, hi: to, block: branch.block });
      return leaves;
    }
    const yes = bounds(branch.condition, name, low, to);
    if (!yes) return null;
    if (yes[0] <= yes[1]) leaves.push({ lo: yes[0], hi: yes[1], block: branch.block });
    low = yes[1] + 1;
    if (low > to) return leaves;
  }
  return leaves;
}

/** `if … then … elseif … else … end` as a flat list of branches. */
function chainBranches(statement) {
  if (statement?.type !== 'if_statement') return null;
  const [, condition, , block, ...rest] = statement.children;
  if (!condition || !block) return null;
  const branches = [{ condition, block }];
  for (const child of rest) {
    if (child.type === 'elseif_statement') {
      const [, nextCondition, , nextBlock] = child.children;
      if (!nextCondition || !nextBlock) return null;
      branches.push({ condition: nextCondition, block: nextBlock });
    }
    if (child.type === 'else_statement') {
      const elseBlock = child.children.find(c => c.type === 'block');
      if (elseBlock) branches.push({ condition: null, block: elseBlock });
    }
  }
  return branches;
}

/** Numeric assignments to `name` inside a statement, at any depth. */
function stateWrites(statement, name, found = []) {
  walk(statement, node => {
    if (node.type !== 'assignment_statement') return;
    const left = targets(node);
    const right = values(node);
    if (left.length !== 1 || right.length !== 1 || left[0].text !== name) return;
    const value = numberIn(right[0]);
    if (value !== null) found.push(value);
  });
  return found;
}

/**
 * The state variable is a program counter: `if pc < 616 then` is a block, and
 * `pc = 774` is a jump. The chain tests intervals only because the generator
 * sorts its blocks by address; every state that is actually written lands in
 * exactly one of them, so the chain can test the states themselves.
 *
 * Luau has no `goto`, so the jump stays a variable — but `if pc == 774` names
 * its block, where `if pc < 616` only names its neighbourhood.
 */
function statesToCases(source) {
  let out = String(source ?? '');
  const failed = new Set();
  for (let round = 0; round < 256; round += 1) {
    const tree = parse(out);
    if (!tree) return out;
    const loops = dispatchLoops(tree);
    const attempt = loops.find(loop => {
      const key = dispatchKey(loop);
      return !failed.has(key) && !failed.has(`${key}#done`);
    });
    if (!attempt) return out;
    const rewritten = rewriteDispatch(out, attempt);
    if (!rewritten) {
      failed.add(dispatchKey(attempt));
      continue;
    }
    failed.add(`${dispatchKey(attempt)}#done`);
    out = rewritten;
  }
  return out;
}

/** A stable name for a chain, so a loop that cannot be rewritten is not retried. */
const dispatchKey = loop => {
  const text = loop.chain.text;
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) | 0;
  return `${text.length}:${hash}`;
};

/** Every `repeat … until false` / `while true do … end` that is one interval chain. */
function dispatchLoops(tree) {
  const found = [];
  walk(tree.rootNode, node => {
    if (node.type !== 'repeat_statement' && node.type !== 'while_statement') return;
    const body = bodyOf(node);
    const statements = body?.namedChildren ?? [];
    if (statements.length !== 1 || statements[0].type !== 'if_statement') return;
    const condition = statements[0].children[1];
    const [left, operator, right] = condition?.children ?? [];
    const name = left?.type === 'identifier' ? left.text : null;
    const tail = node.children.slice(node.children.indexOf(body) + 1).map(child => child.text).join(' ');
    const endless = node.type === 'repeat_statement'
      ? /^until\s+false$/.test(tail)
      : node.children[0]?.text === 'while' && node.children[1]?.text === 'true';
    // Interval tests only: a chain that already names its states is done.
    const interval = ['<', '<=', '>', '>='].includes(operator?.type);
    if (!name || !interval || !endless || numberIn(right) === null) return;
    found.push({ node, chain: statements[0], name });
  });
  return found;
}

/** The value the counter holds when the loop is entered. */
function startingState(loop) {
  const siblings = loop.node.parent?.namedChildren ?? [];
  const previous = siblings[siblings.indexOf(loop.node) - 1];
  if (!previous || previous.type !== 'assignment_statement') return null;
  if (targets(previous)[0]?.text !== loop.name) return null;
  return numberIn(values(previous)[0]);
}

const why = reason => {
  if (process.env.MV_CLEAN_DEBUG) console.error(`[clean] ${reason}`);
  return null;
};

function rewriteDispatch(text, loop) {
  const leaves = dispatchLeaves(loop.chain, loop.name);
  if (!leaves?.length) return why(`no leaves for pc ${loop.name}`);
  const start = startingState(loop);
  if (start === null) return why(`no entry state for pc ${loop.name}`);

  const states = new Set([start]);
  for (const leaf of leaves) for (const value of stateWrites(leaf.block, loop.name)) states.add(value);
  const serve = value => leaves.findIndex(leaf => leaf.lo <= value && value <= leaf.hi);
  for (const value of states) if (serve(value) < 0) return why(`state ${value} lands in no block`);

  // One branch per block, testing the states that reach it.
  const cases = new Map();
  for (const value of [...states].sort((a, b) => a - b)) {
    const leaf = serve(value);
    if (!cases.has(leaf)) cases.set(leaf, []);
    cases.get(leaf).push(value);
  }
  const order = [...cases.keys()].sort((a, b) => Math.min(...cases.get(a)) - Math.min(...cases.get(b)));
  if (order.some(leaf => leaves[leaf].block.namedChildren.length === 0)) return why('a block is empty');

  const chain = order.map((leaf, index) => {
    const test = cases.get(leaf).map(value => `${loop.name} == ${value}`).join(' or ');
    const body = leaves[leaf].block.namedChildren.map(statement => statement.text.trim()).join('\n');
    return `${index === 0 ? 'if' : 'elseif'} ${test} then\n${body}`;
  });
  const replacement = `${chain.join('\n')}\nend`;
  return spliceAll(text, [{ from: loop.chain.startIndex, to: loop.chain.endIndex, with: replacement }]);
}

/** Names nothing reads any more: the library holders, the old counters. */
function dropUnusedLocals(source) {
  const text = String(source ?? '');
  const tree = parse(text);
  if (!tree) return text;
  const scopes = allScopes(tree);
  if (!scopes.size) return text;
  const prune = (current, scopeMap) => {
    const writes = new Set();
    walk(current.rootNode, node => {
      if (node.type === 'assignment_statement' || node.type === 'variable_declaration') {
        for (const target of targets(node)) writes.add(target.startIndex);
      }
    });
    // A local that is only ever written is still a local: dropping its
    // declaration would not remove a dead variable, it would turn every write
    // into a write to a global of the same name.
    const assigned = new Map();
    walk(current.rootNode, node => {
      if (node.type !== 'assignment_statement') return;
      for (const target of targets(node)) {
        const scope = scopeOf(target, target.text, scopeMap);
        if (!scope) continue;
        if (!assigned.has(scope)) assigned.set(scope, new Map());
        const perScope = assigned.get(scope);
        perScope.set(target.text, (perScope.get(target.text) || 0) + 1);
      }
    });
    current.assigned = assigned;
    const reads = new Map();
    walk(current.rootNode, node => {
      if (node.type !== 'identifier' || writes.has(node.startIndex)) return;
      const scope = scopeOf(node, node.text, scopeMap);
      if (!scope) return;
      if (!reads.has(scope)) reads.set(scope, new Map());
      const perScope = reads.get(scope);
      perScope.set(node.text, (perScope.get(node.text) || 0) + 1);
    });
    return reads;
  };
  const reads = prune(tree, scopes);
  const edits = [];
  walk(tree.rootNode, node => {
    if (node.type !== 'variable_declaration') return;
    const declared = targets(node);
    const scope = declared[0] ? scopeOf(node, declared[0].text, scopes) : null;
    const perScope = reads.get(scope) || new Map();
    const written = tree.assigned?.get(scope) || new Map();
    const keep = declared.filter(target => (perScope.get(target.text) || 0) > 0
      || (written.get(target.text) || 0) > 0);
    if (keep.length === declared.length) return;
    if (!keep.length) {
      edits.push({ from: node.startIndex, to: node.endIndex, with: '' });
      return;
    }
    const head = node.children[1]?.type === 'assignment_statement' ? node.children[1] : null;
    if (head) return;
    edits.push({ from: node.children[1].startIndex, to: node.children[1].endIndex, with: ` ${keep.map(target => target.text).join(', ')}` });
  });
  if (!edits.length) return text;
  let out = spliceAll(text, edits);

  const tree2 = parse(out);
  if (!tree2) return out;
  const scopes2 = allScopes(tree2);
  const reads2 = prune(tree2, scopes2);
  const dead = [];
  walk(tree2.rootNode, node => {
    if (node.type !== 'assignment_statement') return;
    const target = targets(node)[0];
    if (!target) return;
    const scope = scopeOf(node, target.text, scopes2);
    if (!scope) return;
    if ((reads2.get(scope)?.get(target.text) || 0) > 0) return;
    if (numberIn(values(node)[0]) === null) return;
    dead.push({ from: node.startIndex, to: node.endIndex, with: '' });
  });
  return dead.length ? spliceAll(out, dead) : out;
}

/** The whole cleanup, in the order a reader would do it. */
function clean2(source, options = {}) {
  const unbox = options.unbox !== false;
  let code = String(source ?? '');
  const steps = [];
  const step = (name, apply) => {
    const next = apply(code);
    if (next !== code) steps.push(name);
    code = next;
  };
  step('globals', resolveGlobals);
  step('reads', foldLibraryReads);
  if (unbox) {
    step('boxes', unboxLocals);
    step('ring', text => dropRingBoxReads(text, ringWidth(text)));
  }
  step('names', text => nameLocals(text, { skipBoxed: !unbox }));
  step('states', statesToCases);
  // Last thing the control flow gets: the state tests turn back into the loops
  // and branches they spell, where the graph can be read (see moonveil-deflat).
  // Required lazily because that module reads this one for its parser.
  if (options.deflat) step('deflat', text => require('./moonveil-deflat').deflatten(text).code);
  step('dead', dropUnusedLocals);
  step('tidy', text => structureLayout(text) || text);
  return { code, steps };
}

module.exports = {
  clean2,
  resolveGlobals,
  foldLibraryReads,
  unboxLocals,
  boxTargets,
  dropRingBoxReads,
  ringWidth,
  nameLocals,
  statesToCases,
  dropUnusedLocals,
  dispatchLeaves,
  parse,
  walk,
  spliceAll,
  declaredIn,
  ownerOf,
  targets,
  values,
};
