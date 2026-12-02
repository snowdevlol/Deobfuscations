'use strict';
// Research only. Specialize the first opcode decision tree; never execute Lua.
// This is VM code, not application source or proof of runtime equivalence.
const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');
const UNKNOWN = Symbol('unknown');
const MAX_SOURCE = 4 * 1024 * 1024;
const MAX_OUTPUT = 8 * 1024 * 1024;

function evaluate(node, opcodeName, opcode) {
  if (!node) return UNKNOWN;
  if (node.type === 'parenthesized_expression') return evaluate(node.namedChildren[0], opcodeName, opcode);
  if (node.type === 'identifier') return node.text === opcodeName ? opcode : UNKNOWN;
  if (node.type === 'number') {
    const text = node.text.replaceAll('_', '');
    if (!/^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?)$/.test(text)) return UNKNOWN;
    const value = Number(text);
    return Number.isSafeInteger(value) ? value : UNKNOWN;
  }
  if (node.type === 'unary_expression' && node.firstChild?.type === 'not') {
    const value = evaluate(node.childForFieldName('operand'), opcodeName, opcode);
    return typeof value === 'boolean' ? !value : UNKNOWN;
  }
  if (node.type !== 'binary_expression') return UNKNOWN;
  const a = evaluate(node.childForFieldName('left'), opcodeName, opcode);
  const b = evaluate(node.childForFieldName('right'), opcodeName, opcode);
  if (typeof a !== 'number' || typeof b !== 'number') return UNKNOWN;
  const operator = node.children.find(n => !n.isNamed)?.type;
  switch (operator) {
    case '<': return a < b; case '<=': return a <= b;
    case '>': return a > b; case '>=': return a >= b;
    case '==': return a === b; case '~=': return a !== b;
    default: return UNKNOWN;
  }
}

function specializeIf(node, name, opcode) {
  const branches = [node, ...node.namedChildren.filter(n => n.type === 'elseif_statement')];
  for (const branch of branches) {
    const result = evaluate(branch.childForFieldName('condition'), name, opcode);
    if (result === UNKNOWN) return {code:node.text, decisions:0};
    if (result) return specializeBlock(branch.childForFieldName('consequence'), name, opcode);
  }
  const otherwise = node.namedChildren.find(n => n.type === 'else_statement');
  return otherwise ? specializeBlock(otherwise.childForFieldName('body'), name, opcode)
    : {code:'do end', decisions:1};
}

function specializeBlock(block, name, opcode) {
  if (!block) return {code:'do end', decisions:1};
  // Only walk down a lone nested if: do not propagate assumptions through
  // statements that could mutate or shadow the opcode local.
  const statements = block.namedChildren.filter(n => n.type !== 'empty_statement' && n.type !== 'comment');
  if (statements.length !== 1 || statements[0].type !== 'if_statement')
    return {code:'do ' + block.text + ' end', decisions:1};
  const inner = specializeIf(statements[0], name, opcode);
  return {code:'do ' + inner.code + ' end', decisions:inner.decisions + 1};
}

function locate(source) {
  if (Buffer.byteLength(source) > MAX_SOURCE) throw new Error('VM input too large');
  const parser = new Parser(); parser.setLanguage(Luau);
  const tree = parser.parse(source);
  if (tree.rootNode.hasError) throw new Error('VM syntax invalid');
  const candidates = [];
  function visit(node) {
    const loop = (node.type === 'while_statement' && node.childForFieldName('condition')?.type === 'true') ||
                 (node.type === 'repeat_statement' && node.childForFieldName('condition')?.type === 'false');
    if (loop) {
      const statements = node.childForFieldName('body')?.namedChildren.filter(n => n.type !== 'empty_statement' && n.type !== 'comment') || [];
      const local = statements[0], decision = statements[1];
      // Accept a direct array read, optionally parenthesized, but not a call.
      const match = local?.type === 'variable_declaration' && /^local\s+([A-Za-z_]\w*)\s*=\s*\(?\s*([A-Za-z_]\w*)\s*\[\s*([A-Za-z_]\w*)\s*\]\s*\)?$/.exec(local.text);
      const condition = decision?.childForFieldName('condition');
      const low = match && evaluate(condition, match[1], 15);
      const high = match && evaluate(condition, match[1], 240);
      // Reader loops also use small tag values (e.g. 0–7). Do not mistake
      // those for the wide opcode dispatcher, as earlier versions did.
      if (match && decision?.type === 'if_statement' && typeof low === 'boolean' && typeof high === 'boolean' && low !== high)
        candidates.push({node:decision, name:match[1], opcodeArray:match[2], pc:match[3]});
    }
    for (const child of node.namedChildren) visit(child);
  }
  visit(tree.rootNode);
  if (candidates.length !== 1) throw new Error('ambiguous or unsupported dispatcher');
  return candidates[0];
}

function specializeDispatcher(source) {
  const {node, name} = locate(source);
  const handlers = [];
  let simplified = 0;
  // Account for the untouched VM and fallback before building branches; an
  // unresolved large branch must not be multiplied 256 times in memory.
  let outputBytes = Buffer.byteLength(source) + 32;
  for (let opcode = 0; opcode < 256; opcode++) {
    const fragment = specializeIf(node, name, opcode);
    if (fragment.decisions > 0) simplified++;
    const branch = (opcode ? 'elseif ' : 'if ') + name + ' == ' + opcode + ' then\n' + fragment.code + '\n';
    outputBytes += Buffer.byteLength(branch);
    if (outputBytes > MAX_OUTPUT) throw new Error('specialized VM exceeds output limit');
    handlers.push(branch);
  }
  // Preserve the original tree for values outside the explicitly modelled range.
  const replacement = handlers.join('') + 'else\n' + node.text + '\nend';
  const output = source.slice(0, node.startIndex) + replacement + source.slice(node.endIndex);
  if (Buffer.byteLength(output) > MAX_OUTPUT) throw new Error('specialized VM exceeds output limit');
  const parser = new Parser(); parser.setLanguage(Luau);
  if (parser.parse(output).rootNode.hasError) throw new Error('specialized VM syntax invalid');
  return {output, simplified};
}

// Infer sample-local physical proto slots only as structural evidence. No
// bytecode is executed and no operand values are inferred from the payload.
function inferPrototypeLayout(source) {
  const candidate = locate(source), found = [], shadowed = new Set();
  let child = candidate.node;
  while (child.parent) {
    const parent = child.parent;
    if (parent.type === 'block') {
      const owner = parent.parent;
      if (owner?.type === 'function_definition') {
        const firstParam = owner.childForFieldName('parameters')?.namedChildren[0]?.namedChildren[0];
        if (firstParam?.type === 'identifier') {
          for (const decl of parent.namedChildren) {
            if (decl.startIndex >= child.startIndex) break;
            if (decl.type !== 'variable_declaration') continue;
            const assignment = decl.firstNamedChild;
            const vars = assignment?.namedChildren.find(n => n.type === 'variable_list')?.namedChildren || [];
            const values = assignment?.namedChildren.find(n => n.type === 'expression_list')?.namedChildren || [];
            const mappings = [];
            for (let i = 0; i < Math.min(vars.length, values.length); i++) {
              let value = values[i];
              while (value?.type === 'parenthesized_expression') value = value.namedChildren[0];
              const table = value?.childForFieldName('table'), field = value?.childForFieldName('field');
              const n = field?.type === 'number' ? Number(field.text.replaceAll('_', '')) : NaN;
              if (vars[i].type === 'identifier' && !shadowed.has(vars[i].text) && value?.type === 'bracket_index_expression' && table?.text === firstParam.text &&
                  Number.isInteger(n) && n >= 1 && n <= 1024)
                mappings.push({array:vars[i].text, field:n});
            }
            if (mappings.some(m => m.array === candidate.opcodeArray)) found.push({proto:firstParam.text, mappings});
          }
        }
      }
      for (const decl of parent.namedChildren) {
        if (decl.startIndex >= child.startIndex) break;
        if (decl.type !== 'variable_declaration') continue;
        const vars = decl.firstNamedChild?.namedChildren.find(n => n.type === 'variable_list');
        for (const v of vars?.namedChildren || []) if (v.type === 'identifier') shadowed.add(v.text);
      }
    }
    if (parent.type === 'function_definition') {
      for (const parameter of parent.childForFieldName('parameters')?.namedChildren || []) {
        const name = parameter.namedChildren[0];
        if (name?.type === 'identifier') shadowed.add(name.text);
      }
    }
    child = parent;
  }
  if (found.length !== 1) throw new Error('ambiguous prototype layout');
  const layout = found[0], fields = new Set(), arrays = new Set();
  for (const item of layout.mappings) {
    if (fields.has(item.field) || arrays.has(item.array)) throw new Error('duplicate prototype layout binding');
    fields.add(item.field); arrays.add(item.array);
  }
  const opcodeField = layout.mappings.find(m => m.array === candidate.opcodeArray).field;
  return {prototype:layout.proto, opcode:candidate.name, pc:candidate.pc, opcodeField, mappings:layout.mappings};
}

function liftKnownInstructionByFields(source, opcode, fields) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new Error('invalid prototype cells');
  const layout = inferPrototypeLayout(source), cells = Object.create(null);
  for (const field of Object.keys(fields)) {
    if (!/^[1-9][0-9]*$/.test(field) || Number(field) === layout.opcodeField) throw new Error('invalid prototype field');
    const mapped = layout.mappings.find(m => m.field === Number(field));
    if (!mapped) throw new Error('unmapped prototype field');
    cells[mapped.array] = fields[field];
  }
  return liftKnownInstruction(source, opcode, cells);
}

// Lift one instruction when its sample-local operand cells are already known.
// This does not parse Luraph bytecode and does not produce a whole program.
// Refuse mutation/shadowing rather than propagating a cell across a changing PC.
function liftKnownInstruction(source, opcode, cells) {
  return liftPreparedInstruction(locate(source), opcode, cells);
}

function liftPreparedInstruction(prepared, opcode, cells) {
  if (!Number.isInteger(opcode) || opcode < 0 || opcode > 255 || !cells || typeof cells !== 'object' || Array.isArray(cells))
    throw new Error('invalid instruction');
  const {node, name, pc, opcodeArray} = prepared;
  const keys = Object.keys(cells);
  if (!keys.length || keys.length > 64 || keys.some(k => !/^[A-Za-z_]\w*$/.test(k) || k === name || k === pc || k === opcodeArray))
    throw new Error('invalid operand array names');
  const literal = value => {
    if (value === null) return 'nil';
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    if (typeof value === 'number' && Number.isSafeInteger(value) && !Object.is(value, -0)) return String(value);
    if (typeof value === 'string') {
      const bytes = Buffer.from(value, 'utf8');
      if (bytes.length > 4096 || bytes.toString('utf8') !== value) throw new Error('unsupported operand value');
      return '"' + [...bytes].map(b => '\\' + String(b).padStart(3, '0')).join('') + '"';
    }
    throw new Error('unsupported operand value');
  };
  const literals = Object.fromEntries(keys.map(k => [k, literal(cells[k])]));
  const fragment = specializeIf(node, name, opcode);
  if (!fragment.decisions) throw new Error('opcode branch unresolved');
  const wrapper = 'do ' + fragment.code + ' end';
  const parser = new Parser(); parser.setLanguage(Luau);
  const tree = parser.parse(wrapper);
  if (tree.rootNode.hasError) throw new Error('handler syntax invalid');
  const replacements = [], protectedNames = new Set([pc, name, opcodeArray, ...keys]);
  function unparen(n) {
    while (n?.type === 'parenthesized_expression') n = n.namedChildren[0];
    return n;
  }
  function visit(n) {
    if (n.type === 'function_definition' || n.type === 'function_declaration' || n.type === 'for_statement')
      throw new Error('unsupported handler scope');
    if (n.type === 'variable_declaration') {
      const variables = n.firstNamedChild?.namedChildren.find(c => c.type === 'variable_list');
      if (variables?.namedChildren.some(v => v.type === 'identifier' && protectedNames.has(v.text)))
        throw new Error('handler shadows a protected name');
    }
    if (n.type === 'assignment_statement' || n.type === 'update_statement') {
      const variables = n.namedChildren.find(c => c.type === 'variable_list');
      for (const target of variables?.namedChildren || []) {
        if (target.type === 'identifier' && protectedNames.has(target.text)) throw new Error('handler mutates a protected name');
        const table = unparen(target.childForFieldName('table'));
        if ((target.type === 'bracket_index_expression' || target.type === 'dot_index_expression') &&
            table?.type === 'identifier' && keys.includes(table.text))
          throw new Error('handler mutates an operand array');
      }
    }
    if (n.type === 'identifier' && n.text === name) throw new Error('opcode remains in handler');
    if (n.type === 'identifier' && n.text === pc) throw new Error('unresolved program counter access');
    if (n.type === 'bracket_index_expression') {
      const table = n.childForFieldName('table'), field = n.childForFieldName('field');
      if (table?.type === 'identifier' && Object.hasOwn(literals, table.text) && field?.type === 'identifier' && field.text === pc) {
        replacements.push({start:n.startIndex, end:n.endIndex, text:'(' + literals[table.text] + ')'});
        return;
      }
    }
    for (const child of n.namedChildren) visit(child);
  }
  visit(tree.rootNode);
  if (!replacements.length) throw new Error('no matching operand reads');
  let lifted = wrapper;
  for (const r of replacements.sort((a, b) => b.start - a.start)) lifted = lifted.slice(0, r.start) + r.text + lifted.slice(r.end);
  if (parser.parse(lifted).rootNode.hasError) throw new Error('lifted handler syntax invalid');
  return {code:lifted, replacements:replacements.length};
}

// Prepare the expensive VM parse once for a bounded batch. Each result still
// goes through the same conservative per-handler checks as the single API.
function liftInstructionBatch(source, instructions) {
  if (!Array.isArray(instructions) || instructions.length > 50000) throw new Error('invalid instruction batch');
  const layout = inferPrototypeLayout(source), prepared = locate(source);
  const byField = new Map(layout.mappings.map(m => [String(m.field), m.array]));
  return instructions.map(instruction => {
    try {
      if (!instruction || typeof instruction !== 'object' || Array.isArray(instruction)) throw new Error('invalid instruction');
      const {opcode, fields} = instruction;
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new Error('invalid prototype cells');
      const cells = Object.create(null);
      for (const field of Object.keys(fields)) {
        if (!byField.has(field) || Number(field) === layout.opcodeField) throw new Error('unmapped prototype field');
        cells[byField.get(field)] = fields[field];
      }
      return {code:liftPreparedInstruction(prepared, opcode, cells).code};
    } catch (error) {
      return {error:error.message};
    }
  });
}

module.exports = {specializeDispatcher, liftKnownInstruction, inferPrototypeLayout, liftKnownInstructionByFields, liftInstructionBatch, locateDispatcher: locate};
