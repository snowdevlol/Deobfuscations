'use strict';

/**
 * GoofyScrator v14 — lift the decoded program back into Lua you can read.
 *
 * A v14 file is a readable driver plus a packed pool of values: the driver asks
 * `getConstant(n)` for whatever it needs. Once those constants are decrypted the
 * driver is no longer opaque, so the lift here is a rewrite, not a guess: every
 * `getConstant(n)` and every `local getX = getConstant(n)` call site is replaced
 * with the literal it decrypted to. A statement the rewrite does not recognise is
 * kept verbatim under a `-- unsupported:` marker instead of being dropped, so the
 * output never claims more than it recovered.
 */

/** A Lua literal for a decoded constant, safe to paste into generated source. */
function luaLiteral(value, kind) {
  if (kind === 'number') {
    if (Number.isNaN(value)) return '(0/0)';
    if (value === Number.POSITIVE_INFINITY) return '(1/0)';
    if (value === Number.NEGATIVE_INFINITY) return '(-1/0)';
    if (Object.is(value, -0)) return '(-0.0)';
    return String(value);
  }
  if (kind === 'boolean') return value ? 'true' : 'false';
  if (value === null || value === undefined) return 'nil';
  const escaped = String(value).replace(/[\\"\n\r\t\0]/g, (char) => {
    if (char === '\\') return '\\\\';
    if (char === '"') return '\\"';
    if (char === '\n') return '\\n';
    if (char === '\r') return '\\r';
    if (char === '\t') return '\\t';
    return '\\0';
  });
  return `"${escaped}"`;
}

/** The body of `local function run()` (or `function run()`), braces balanced. */
function extractDriver(source) {
  const start = /\b(?:local\s+)?function\s+run\s*\(\s*\)/.exec(source);
  if (!start) return null;
  const open = source.indexOf(')', start.index);
  const bodyStart = open === -1 ? source.indexOf('\n', start.index) : open + 1;
  const tokens = /\b(function|if|do|then|elseif|else|end|repeat|until|for|while|return|local|break)\b|--\[(=*)\[|--[^\n]*|\[(=*)\[|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
  tokens.lastIndex = bodyStart;
  let depth = 0;
  let match;
  while ((match = tokens.exec(source)) !== null) {
    const token = match[0];
    if (token.startsWith('--')) continue;
    if (token.startsWith('[') || token.startsWith('"') || token.startsWith("'")) continue;
    if (token === 'function' || token === 'if' || token === 'do' || token === 'repeat') depth += 1;
    else if (token === 'end' || token === 'until') {
      if (depth === 0) return { body: source.slice(bodyStart, match.index).trim(), start: bodyStart, end: match.index };
      depth -= 1;
    }
  }
  return null;
}

/** `local getX = getConstant(11)` -> {getX: 11} */
function constantBindings(body) {
  const bindings = new Map();
  for (const match of body.matchAll(/\blocal\s+([A-Za-z_]\w*)\s*=\s*getConstant\s*\(\s*(\d+)\s*\)/g)) {
    bindings.set(match[1], Number(match[2]));
  }
  return bindings;
}

/** `local value = getFlagValue()` and friends: a local that holds a decoded constant. */
function aliasBindings(body, bindings) {
  const aliases = new Map();
  for (const match of body.matchAll(/\blocal\s+([A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*)\s*\(\s*\)/g)) {
    if (bindings.has(match[2])) aliases.set(match[1], bindings.get(match[2]));
  }
  return aliases;
}

/** Shell plumbing: the decoder and the anti-tamper gate, not payload behaviour. */
const SHELL_ONLY = /\b(?:packedProgram|decodeProgramGraph|prepareProgramGraph|makeProgramConstant|decodeBase91|decompress|deserialize|runGuard|consumeGuardToken|acquireGuardToken|resolveEnvironment|environments|unseal|validate|sealed|encodedConstants|decodedStrings|programConstantData|currentLine|currentScriptLine|formatError)\b/;

/**
 * The driver's observable statements, in order.
 *
 * `originalEnvironment[k] = v` is an environment write; `originalEnvironment[k](…)`
 * is an environment call. Both are what an environment logger exists to record.
 */
function rewriteDriver(body, constants) {
  const byIndex = new Map(constants.map((constant) => [constant.index, constant]));
  const bindings = constantBindings(body);
  const aliases = aliasBindings(body, bindings);
  const unresolved = [];
  const shell = [];
  const statements = [];

  const indexOf = (expression) => {
    const text = expression.trim();
    const direct = /^getConstant\s*\(\s*(\d+)\s*\)$/.exec(text);
    if (direct) return Number(direct[1]);
    const call = /^([A-Za-z_]\w*)\s*\(\s*\)$/.exec(text);
    if (call && bindings.has(call[1])) return bindings.get(call[1]);
    if (aliases.has(text)) return aliases.get(text);
    return null;
  };
  const valueFor = (expression) => {
    const index = indexOf(expression);
    return index === null ? null : byIndex.get(index) || null;
  };
  const literalFor = (expression) => {
    const constant = valueFor(expression);
    if (!constant || constant.kind === 'unknown') return null;
    return luaLiteral(constant.value, constant.kind);
  };
  const describe = (expression) => {
    const constant = valueFor(expression);
    if (constant) return { expression, constant };
    return { expression, constant: null };
  };
  const splitArguments = (text) => {
    const parts = [];
    let depth = 0;
    let current = '';
    for (const char of text) {
      if (char === '(' || char === '{' || char === '[') depth += 1;
      else if (char === ')' || char === '}' || char === ']') depth -= 1;
      if (char === ',' && depth === 0) { parts.push(current.trim()); current = ''; continue; }
      current += char;
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
  };

  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('--')) continue;
    // Ends of blocks and loop scaffolding carry no observable behaviour once the
    // constants are inlined; they are dropped from the listing, not hidden from the
    // report, which prints the whole recovered driver as source as well.
    if (/^(?:end|else|elseif\b.*|repeat|until\b.*|break|return\b.*)$/.test(line)) continue;
    if (/^local\s+get[A-Za-z_]*\s*=\s*getConstant\s*\(\s*\d+\s*\)$/.test(line)) continue;
    if (/^local\s+function\s+getConstant\b/.test(line)) continue;
    if (/^local\s+[A-Za-z_\w, ]+\s*=\s*[A-Za-z_]\w*\s*\(\s*\)$/.test(line) && indexOf(line.split('=')[1]) !== null) continue;

    const write = /^originalEnvironment\s*\[(.+)\]\s*=\s*(.+)$/.exec(line);
    if (write) {
      const key = literalFor(write[1]);
      const value = literalFor(write[2]);
      if (key !== null && value !== null) {
        statements.push({ kind: 'env-write', key: describe(write[1]), value: describe(write[2]), lua: `__env_write(${key}, ${value})` });
        continue;
      }
      unresolved.push({ line, reason: 'environment write with an unresolved key or value' });
      continue;
    }

    const call = /^originalEnvironment\s*\[(.+)\]\s*\((.*)\)$/.exec(line);
    if (call) {
      const target = literalFor(call[1]);
      const args = splitArguments(call[2]).map((argument) => {
        const literal = literalFor(argument);
        return literal === null ? null : literal;
      });
      if (target !== null && args.every((argument) => argument !== null)) {
        statements.push({
          kind: 'env-call',
          target: describe(call[1]),
          arguments: splitArguments(call[2]).map((argument) => describe(argument)),
          lua: `__env_call(${target}${args.length ? `, ${args.join(', ')}` : ''})`,
        });
        continue;
      }
      unresolved.push({ line, reason: 'environment call with an unresolved target or argument' });
      continue;
    }

    // The decoder and the anti-tamper gate run in the shell, not in the payload:
    // they are recorded as plumbing so the report can list them, and dropped from
    // the replay because replaying them would only re-run the decoder.
    if (SHELL_ONLY.test(line)) {
      shell.push(line);
      continue;
    }

    // Anything else keeps its text with the constants inlined where they resolve.
    let inlined = line;
    let complete = true;
    inlined = inlined.replace(/\b([A-Za-z_]\w*)\s*\(\s*\)/g, (whole, name) => {
      if (!bindings.has(name)) return whole;
      const literal = literalFor(whole);
      if (literal === null) { complete = false; return whole; }
      return literal;
    });
    inlined = inlined.replace(/getConstant\s*\(\s*(\d+)\s*\)/g, (whole, index) => {
      const literal = literalFor(whole);
      if (literal === null) { complete = false; return whole; }
      return literal;
    });
    if (complete) statements.push({ kind: 'statement', line, lua: inlined });
    else unresolved.push({ line, reason: 'expression still refers to an undecoded constant' });
  }

  return { statements, unresolved, shell, bindings: Object.fromEntries(bindings), aliases: Object.fromEntries(aliases) };
}

const PREAMBLE = `-- GoofyScrator Anti-Tamper v14 — recovered driver.
-- Every constant below was decrypted from the packed program graph; the driver
-- text is the file's own. Run it only inside a sandbox: it is what the payload
-- asked the environment to do, not a claim that the original is safe.
local __env = (getfenv and getfenv()) or _ENV or _G
local __log = function(kind, text)
  print("[goofy-v14:" .. kind .. "] " .. text)
end
function __env_write(key, value)
  __log("env-write", tostring(key) .. " = " .. tostring(value))
  __env[key] = value
  return value
end
function __env_call(name, ...)
  local target = __env[name]
  if type(target) ~= "function" then
    __log("env-call-missing", tostring(name))
    return nil
  end
  __log("env-call", tostring(name))
  return target(...)
end
`;

/** The recovered Lua script: preamble, statements, and the leftovers as comments. */
function recoveredScript({ statements, unresolved }, meta = {}) {
  const lines = [PREAMBLE, ''];
  if (meta.label) lines.push(`-- source: ${meta.label}`);
  if (meta.instructions !== undefined) lines.push(`-- instructions: ${meta.instructions}`);
  lines.push(`-- constants: ${meta.constants ?? 0}`);
  lines.push('');
  for (const statement of statements) lines.push(`${statement.lua}`);
  if (meta.shell && meta.shell.length) {
    lines.push('', '-- Shell plumbing, not payload behaviour (not replayed):');
    for (const line of meta.shell) lines.push(`--   ${line}`);
  }
  if (unresolved.length) {
    lines.push('', '-- Not recovered. These statements stayed opaque; they are listed, not run.');
    for (const item of unresolved) lines.push(`-- unsupported: ${item.line}  -- ${item.reason}`);
  }
  return `${lines.join('\n')}\n`;
}

module.exports = { luaLiteral, extractDriver, constantBindings, aliasBindings, rewriteDriver, recoveredScript, PREAMBLE, SHELL_ONLY };
