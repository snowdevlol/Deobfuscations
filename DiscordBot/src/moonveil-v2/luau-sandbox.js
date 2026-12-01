'use strict';

/**
 * What a chunk run under the `luau` route may not reach.
 *
 * The 2.x route exists because reading one of these chunks means *running* its
 * decoder, and the chunk is the thing under inspection: it arrived from a
 * member, it is not trusted, and it runs as an ordinary Luau program in this
 * process's child. Nothing in that program needs `require` (a module loader),
 * `debug` (setupvalue, sethook, setmetatable on a live type — each one a way to
 * rewrite what this run is about to say about the chunk), `loadstring` (a chunk
 * it loads runs against the real globals, which is the whole way around
 * everything below), `io`/`os.execute`/`dofile`/`loadfile` (the file system and
 * the process).
 *
 * Shadowed, not cleared: Luau makes the global table read-only, so `_G.debug =
 * nil` is an error, not a guarantee. Locals declared at the top of the same
 * chunk are the one mechanism that needs no write — every later reference to
 * `debug` in that chunk resolves to the local — and `_G` and `os` get filtered
 * copies so the same chunk cannot go around them by name.
 *
 * `getfenv` and `setfenv` are not removed but replaced: 2.x chunks call
 * `getfenv()` (an anti-tamper check against `_G`), so a nil there would refuse a
 * chunk that is doing nothing wrong. The replacements return the filtered table,
 * which keeps that check true and keeps the way out closed.
 *
 * What is kept is kept on purpose: `os.clock`/`time`/`date` and the
 * `string`/`table`/`coroutine` libraries, because a decoder can legitimately use
 * them. The point is a narrowed environment, not a broken interpreter.
 */
const DENIED_GLOBALS = [
  // modules and the search path that finds them
  'require',
  'package',
  // the file system and the process
  'io',
  'dofile',
  'loadfile',
  // a chunk it loads runs against the real globals
  'loadstring',
];

const DENIED_OS = ['execute', 'exit', 'remove', 'rename', 'tmpname', 'getenv', 'setlocale'];

/**
 * `debug` is kept, filtered to the two members a chunk legitimately reads.
 *
 * Luau's `debug` holds `info` and `traceback` and nothing else: no `sethook`, no
 * `setupvalue`, nothing that rewrites what a run says about the chunk. Denying
 * the whole library was stricter than the risk, and it changed what a chunk
 * does: the 2.0.12 sample reads `debug` at startup, and with `debug` nil its own
 * error path failed inside the probe with `attempt to index nil with
 * 'traceback'`. An environment that diverges from the real one is not a safer
 * sandbox, it is a different program.
 */
const KEPT_DEBUG_MEMBERS = ['info', 'traceback'];

/**
 * Names that are answered instead of removed, as the Luau source of the answer.
 * Both are introspection, not a way out: the environment they speak about is the
 * filtered one, which is the only environment this chunk has.
 */
const REPLACED_GLOBALS = {
  getfenv: 'function() return _env end',
  setfenv: 'function(fn) return fn end',
};

/** The generated Luau preamble: two copies, one list of names, no dependencies. */
function preamble() {
  const lines = [
    '-- generated: the chunk below is read, not trusted. Every name shadowed here',
    '-- is a way out of this process; a decoder needs none of them.',
    'local function _copy(source)',
    '  local out = {}',
    '  for key, value in pairs(source) do out[key] = value end',
    '  return out',
    'end',
    'local _env = _copy(_G)',
    'local _os = _copy(os)',
    `local _denied = { ${DENIED_GLOBALS.map(name => `"${name}"`).join(', ')} }`,
    'for _i = 1, #_denied do _env[_denied[_i]] = nil end',
    `${DENIED_OS.map(name => `_os.${name}`).join(', ')} = ${DENIED_OS.map(() => 'nil').join(', ')}`,
    '_env.os = _os',
    'local _G = _env',
    'local os = _os',
    // The real library is read before the name is shadowed, then narrowed.
    'local _debug_real = debug',
    `_env.debug = _debug_real and { ${KEPT_DEBUG_MEMBERS.map(name => `${name} = _debug_real.${name}`).join(', ')} } or nil`,
    'local debug = _env.debug',
    // The shadowing declaration: every name the copies dropped, as a local.
    `local ${DENIED_GLOBALS.join(', ')}`,
    // One line per replaced name, in its own `local` so it can name `_env`.
    ...Object.entries(REPLACED_GLOBALS).map(([name, body]) => `local ${name} = ${body}`),
    // The copies get the same answers, so `_G.getfenv` is not the real one.
    ...Object.keys(REPLACED_GLOBALS).map(name => `_env.${name} = ${name}`),
    '',
  ];
  return lines.join('\n');
}

/** `text` with the preamble in front of it, ready to be written to disk. */
function wrap(text) {
  return preamble() + String(text);
}

module.exports = { DENIED_GLOBALS, DENIED_OS, REPLACED_GLOBALS, preamble, wrap };
