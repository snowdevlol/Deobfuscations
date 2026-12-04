'use strict';

/**
 * GoofyScrator v14.1 — the layer that replaced the v14 packed program graph.
 *
 * v14.1 is not v14 with a new number in the banner: the reader in `decode.js` finds
 * no `packedProgram`, no `decodeProgramGraph` and no constant pool, so it reports
 * "no packed program found" and leaves the file unread. What the shell actually
 * carries, measured on the shipped 122,162-byte sample, is one small static layer
 * and three pieces of theatre:
 *
 *   local c96 = "<91 symbols>"    -- digit alphabet
 *   local w39 = "<30 symbols>"    -- 15 base-91 pairs, one byte each
 *   local k83 = { <40 bytes> }    -- keystream, indexed by position
 *   ...
 *   local b = index(c96, w39[i]) * #c96 + index(c96, w39[i+1])
 *   b = bx(b, k83[(idx-1) % #k83 + 1])     -- bx() is a bitwise xor, 8-bit
 *   b = bx(b, (idx * 19 + 7) % 256)        -- idx starts at 1
 *   _src = _src .. string.char(b)
 *   local _fn = assert((loadstring or load)(_src))
 *
 * The theatre is what makes the file 122 KB: a 106 KB string (`r`) that nothing
 * reads again, a 130-arm `elseif B==n` dispatch that is defined and never called,
 * and a 70-node control-flow chain whose functions only return numbers. None of it
 * touches the payload, and none of it can hide one — the shell builds exactly one
 * string and hands it to `loadstring`.
 *
 * So the reader decodes the arithmetic layer, reports the theatre as structure, and
 * never executes the file. If the payload turns out to be a v14 pack, `logger.js`
 * hands it to the v14 reader; if it is plain Lua, the payload *is* the recovery.
 */

const BANNER = /--\s*Protected by\s+goofyscator\s+v14\.1\b/i;
const LOAD_CALL = /\(\s*loadstring\s+or\s+load\s*\)\s*\(\s*_src\s*\)/;

// The shell's own keystream constants. They are literals in every v14.1 file, not a
// choice this reader makes, so they live here with the reason they are here.
const KEYSTREAM_MULTIPLIER = 19;
const KEYSTREAM_OFFSET = 7;

/**
 * Read one double-quoted Lua string literal starting at `at` (which must point at
 * the opening quote). Escapes are decoded byte for byte; a long string is the
 * shell's other style, so `[[…]]`/`[=[…]=]` is read too.
 */
function readStringLiteral(source, at) {
  const long = /^\[(=*)\[/.exec(source.slice(at, at + 64));
  if (long) {
    const open = `]${long[1]}]`;
    const end = source.indexOf(open, at + long[0].length);
    if (end < 0) return null;
    return { value: source.slice(at + long[0].length, end), start: at, end: end + open.length, long: true };
  }
  if (source[at] !== '"' && source[at] !== "'") return null;
  const quote = source[at];
  const bytes = [];
  let index = at + 1;
  while (index < source.length) {
    const char = source[index];
    if (char === quote) return { value: Buffer.from(bytes).toString('utf8'), start: at, end: index + 1, long: false };
    if (char !== '\\') { bytes.push(...Buffer.from(char, 'utf8')); index += 1; continue; }
    const next = source[index + 1];
    const simple = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '\\': 92, '"': 34, "'": 39, '\n': 10 };
    if (Object.prototype.hasOwnProperty.call(simple, next)) { bytes.push(simple[next]); index += 2; continue; }
    if (next === 'x') { bytes.push(parseInt(source.slice(index + 2, index + 4), 16) & 0xff); index += 4; continue; }
    if (next === 'z') { index += 2; while (/\s/.test(source[index] || '')) index += 1; continue; }
    const decimal = /^\d{1,3}/.exec(source.slice(index + 1, index + 4));
    if (decimal) { bytes.push(Number(decimal[0]) & 0xff); index += 1 + decimal[0].length; continue; }
    bytes.push(...Buffer.from(next || '', 'utf8')); index += 2;
  }
  return null;
}

/** `local <name> = "…"` — the binding the decoder later reads. */
function bindingLiteral(source, name) {
  const pattern = new RegExp(`\\blocal\\s+${name}\\s*=\\s*(?=["'[])`, 'g');
  let match;
  while ((match = pattern.exec(source))) {
    const literal = readStringLiteral(source, match.index + match[0].length);
    if (literal) return literal;
  }
  return null;
}

/** `local <name> = { 1, 2, 3 }` — a flat number table. */
function numberTable(source, name) {
  const match = new RegExp(`\\blocal\\s+${name}\\s*=\\s*\\{([^{}]*)\\}`).exec(source);
  if (!match) return null;
  const values = match[1].split(',').map((entry) => entry.trim()).filter(Boolean).map(Number);
  if (!values.length || values.some((value) => !Number.isInteger(value))) return null;
  return values;
}

/**
 * The counter-intuitive part of the shell: `bx()` masks both arguments to eight
 * bits, so `hi * #alphabet + lo` cannot exceed a byte either. Mirroring the mask is
 * what makes the decode agree with the file instead of with a tidier reimplementation.
 */
function decodePayload(alphabet, digits, key) {
  if (digits.length % 2) throw new Error(`odd digit count (${digits.length})`);
  const bytes = [];
  for (let pair = 0; pair < digits.length; pair += 2) {
    const high = alphabet.indexOf(digits[pair]);
    const low = alphabet.indexOf(digits[pair + 1]);
    if (high < 0 || low < 0) throw new Error(`pair ${pair / 2} uses a symbol outside the alphabet`);
    let value = (high * alphabet.length + low) & 0xff;
    value ^= key[pair / 2 % key.length] & 0xff;
    value ^= (((pair / 2) + 1) * KEYSTREAM_MULTIPLIER + KEYSTREAM_OFFSET) & 0xff;
    bytes.push(value);
  }
  return Buffer.from(bytes).toString('utf8');
}

/** The `[key]={x, function() return next,y end}` chain the shell walks once. */
function readChain(source) {
  const nodes = new Map();
  for (const match of source.matchAll(/\[(\d+)\]\s*=\s*\{\s*\d+\s*,\s*function\s*\(\s*\)\s*return\s+(\d+)\s*,\s*\d+\s*;?\s*end\s*\}/g)) {
    nodes.set(Number(match[1]), Number(match[2]));
  }
  const header = /local\s+E\s*,\s*h\s*=\s*(\d+)\s*,\s*\d+\s*;\s*while\s+E\s*~=\s*(\d+)\s*do/.exec(source);
  if (!nodes.size || !header) return null;
  const start = Number(header[1]);
  const end = Number(header[2]);
  const visited = new Set();
  let current = start;
  while (current !== end && nodes.has(current) && !visited.has(current)) {
    visited.add(current);
    current = nodes.get(current);
  }
  return {
    nodes: nodes.size,
    start,
    end,
    steps: visited.size,
    reachedEnd: current === end,
    // A chain every node of which is walked once, and which computes nothing the
    // payload sees, is a delay for a reader that follows it by hand.
    decoy: current === end && visited.size === nodes.size - 1,
  };
}

/** The `_check_std()` gate: what it verifies, and what it throws when it fails. */
function readGuard(source) {
  const names = /local\s+nfs\s*=\s*\{([^}]*)\}/.exec(source);
  return {
    present: /local\s+function\s+_check_std\s*\(/.test(source),
    singleRun: /\b_slc\b/.test(source),
    checks: names ? names[1].split(',').map((entry) => entry.trim()).filter(Boolean) : [],
    errors: [...new Set([...source.matchAll(/runtime\s+error-(\d+)/g)].map((match) => match[1]))].sort(),
  };
}

/** `s77` is the 130-arm byte dispatch: defined once, called never. */
function readDispatch(source) {
  const arms = (source.match(/elseif\s+B\s*==/g) || []).length;
  const references = (source.match(/\bs77\s*\(/g) || []).length;
  return { arms, references, dead: arms > 0 && references <= 1 };
}

/**
 * Decode one file's v14.1 layer.
 *
 * @param {string} source
 * @returns {{detected:boolean, banner:boolean, error:string|null, decoded:null|object}}
 */
function decodeV141Shell(source) {
  const text = typeof source === 'string' ? source : '';
  const banner = BANNER.test(text);
  const structural = LOAD_CALL.test(text) && /\blocal\s+function\s+s77\s*\(/.test(text) && /\btable\.concat\s*\(\s*m48\s*\)/.test(text);
  if (!banner && !structural) return { detected: false, banner, error: null, decoded: null };

  const alphabet = bindingLiteral(text, 'c96');
  const digits = bindingLiteral(text, 'w39');
  const key = numberTable(text, 'k83');
  const junk = bindingLiteral(text, 'r');
  const takeover = /local\s+_fn\s*=\s*assert\s*\(\s*\(\s*loadstring\s+or\s+load\s*\)\s*\(\s*_src\s*\)\s*\)/.exec(text);

  if (!alphabet) return { detected: true, banner, error: 'no digit alphabet (c96) found', decoded: null };
  if (!digits) return { detected: true, banner, error: 'no encoded digits (w39) found', decoded: null };
  if (!key) return { detected: true, banner, error: 'no keystream (k83) found', decoded: null };

  let payload;
  try {
    payload = decodePayload(alphabet.value, digits.value, key);
  } catch (error) {
    return { detected: true, banner, error: `payload: ${error.message}`, decoded: null };
  }

  const chain = readChain(text);
  const guard = readGuard(text);
  const dispatch = readDispatch(text);
  // The junk string is 105,000 characters of nothing *if* nothing indexes it. Cut the
  // literal out by span (its escapes mean its text differs from its value) and look
  // for the only shapes a read would take: concatenation, a method, or an index.
  const withoutJunk = junk ? `${text.slice(0, junk.start)}${text.slice(junk.end)}` : text;
  const junkUsed = junk ? /\br\s*(?:\.\.|[.:[])/.test(withoutJunk) : false;

  const format = {
    alphabet: alphabet.value.length,
    digits: digits.value.length,
    keystream: key.length,
    bytes: Buffer.byteLength(payload, 'utf8'),
    junkChars: junk ? junk.value.length : 0,
    junkUsed,
    payload,
    banner,
    loadCall: takeover ? 'loadstring(_src)' : null,
    guard,
    dispatch,
    chain,
    keystream: { multiplier: KEYSTREAM_MULTIPLIER, offset: KEYSTREAM_OFFSET, keyBytes: key.length },
  };

  const structureLines = [
    `local c96 = <${alphabet.value.length} symbols> -- digit alphabet`,
    `local w39 = <${digits.value.length} symbols> -- ${digits.value.length / 2} base-${alphabet.value.length} pairs`,
    `local k83 = { <${key.length} bytes> } -- keystream, xor per byte`,
    'for idx = 1, #w39/2 do _src = _src .. string.char(xor(c96:index(w39[2i-1]) * #c96 + c96:index(w39[2i]), k83, idx * 19 + 7)) end',
    guard.present
      ? `_check_std(): ${guard.checks.join(', ')} -- errors ${guard.errors.map((code) => `runtime error-${code}`).join(', ')}`
      : '_check_std(): absent',
    dispatch.arms ? `s77(): ${dispatch.arms} arms, ${dispatch.references - 1} calls -- dead dispatch` : 's77(): absent',
    chain ? `chain: ${chain.nodes} nodes, ${chain.start} -> ${chain.end} in ${chain.steps} steps -- ${chain.decoy ? 'pure delay' : 'does not terminate cleanly'}` : 'chain: absent',
    junk ? `local r = <${junk.value.length} chars> -- ${junkUsed ? 'referenced elsewhere' : 'never read again'}` : 'local r: absent',
  ];

  return {
    detected: true,
    banner,
    error: null,
    decoded: { payload, format, structureLines },
  };
}

module.exports = { decodeV141Shell, decodePayload, BANNER };
