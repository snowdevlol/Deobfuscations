'use strict';
// Record what a MoonVeil program actually does.
//
// The virtual machine builds its own environment, so `print` and friends are
// reached through `getfenv()`, never called by name in the chunk (the chunk has
// no literal `print` in it at all). Replacing `getfenv` with a proxy that logs
// which names the program asks for — and wrapping the functions it gets back —
// yields the program's own calls, in order, with the arguments it passed.
//
// For 2.0.5-beta that log is:
//
//   print(1) … print(10)
//   print(1, "h") … print(5, "o")
//   print("hello world!")
//
// which is what `MoonVeil/samples/2.0.5-beta-d08ee75a.source.lua` is built from.
//
// Usage: node moonveil-vmspy.js <deobfuscated.lua> [--luau=<path>]

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const sandbox = require('./luau-sandbox');

/** Every instruction fetch records the pc, so each call can be attributed. */
const PC_MARK = 'n, o, p, q = c[1][3], "B", c[2][3], c[3][3]';

const PROBE = `
__PC = 0
local _print = print
local function show(value)
  if type(value) == "string" then return string.format("%q", value) end
  if type(value) == "table" then return "{table}" end
  return tostring(value)
end
local _getfenv = getfenv
getfenv = function(f)
  -- Level 1 would be this probe itself, whose environment holds none of the
  -- names the chunk asks for; the chunk's own environment is one frame up.
  local real = _getfenv(f or 2)
  return setmetatable({}, {__index = function(_, name)
    local value = real[name]
    if type(value) ~= "function" then
      _print("READ\\t" .. __PC .. "\\t" .. tostring(name))
      return value
    end
    return function(...)
      local count = select("#", ...)
      local args = {}
      for i = 1, count do args[i] = show(select(i, ...)) end
      _print("CALL\\t" .. __PC .. "\\t" .. tostring(name) .. "(" .. table.concat(args, ", ") .. ")")
      return value(...)
    end
  end})
end
`;

/**
 * Instrument the chunk so every dispatched instruction records its index.
 *
 * 2.0.5-beta marks a literal line; 2.0.12-beta computes its state, so the mark
 * has to be placed by the reader that already knows where the fetch is. `marker`
 * carries that: the exact text to insert after, and the expression that names
 * the instruction. Without one, the 2.0.5 line is used, because that is the
 * build this spy was written against.
 */
function instrument(source, marker = null) {
  if (marker) {
    if (!source.includes(marker.after)) throw new Error('could not find the instruction fetch to mark');
    const at = source.indexOf(marker.after) + marker.after.length;
    return PROBE + `${source.slice(0, at)}\n  ${marker.pc}\n${source.slice(at)}`;
  }
  const line = `      elseif b == 53427 then\n        ${PC_MARK}`;
  const marked = source.includes(line)
    ? source.replace(line, `      elseif b == 53427 then\n        __PC = c[3][3]\n        ${PC_MARK}`)
    : null;
  const body = marked ?? source.replace(PC_MARK, `__PC = c[3][3]\n        ${PC_MARK}`);
  if (body === source) throw new Error('could not find the instruction fetch to mark');
  return PROBE + body;
}

function spy(file, options = {}) {
  const source = fs.readFileSync(file, 'utf8');
  const probe = path.join(os.tmpdir(), `moonveil-vmspy-${process.pid}.lua`);
  // The chunk is the member's: it runs behind `luau-sandbox`.
  fs.writeFileSync(probe, sandbox.wrap(instrument(source, options.marker)), { mode: 0o600 });
  try {
    const binary = options.luau || process.env.LUAU_BIN || 'luau';
    const run = spawnSync(binary, [probe], { encoding: 'utf8', timeout: options.timeoutMs || 180000, maxBuffer: 64 * 1024 * 1024 });
    if (run.error) throw new Error(`could not run ${binary}: ${run.error.message}`);
    const calls = [];
    const reads = [];
    for (const line of (run.stdout || '').split('\n')) {
      const parts = line.split('\t');
      if (parts[0] === 'CALL') calls.push({ pc: Number(parts[1]), text: parts[2] });
      else if (parts[0] === 'READ') reads.push({ pc: Number(parts[1]), name: parts[2] });
    }
    return { calls, reads, stderr: run.stderr || '', status: run.status };
  } finally {
    fs.rmSync(probe, { force: true });
  }
}

if (require.main === module) {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node moonveil-vmspy.js <deobfuscated.lua> [--luau=<path>]');
    process.exit(2);
  }
  const luau = (process.argv.find(arg => arg.startsWith('--luau=')) || '').slice(7) || undefined;
  const { calls, reads } = spy(file, { luau });
  for (const read of reads) console.log(`read  ${String(read.pc).padStart(5)}  ${read.name}`);
  for (const call of calls) console.log(`call  ${String(call.pc).padStart(5)}  ${call.text}`);
}

module.exports = { spy, instrument, PROBE };
