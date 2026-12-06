'use strict';

// `.hook` — an instrumented copy of a script, for the user to run themselves.
//
// A wrapper that refuses to run outside a real client never reveals what it decodes,
// and the sandbox here cannot stand in for that client. So instead of pretending to
// have run it, `.hook` hands back the same file with a hook block in front of it, and
// the user runs it where it *does* work — their own executor.
//
// The block captures **every layer**, not just the first: `loadstring`, `load` (with an
// environment, as Lua 5.4 and Luau call it), a refilled `setfenv`, and the executor's
// shared table are all wrapped, so a wrapper that hands its next layer a fresh
// environment still reaches the same logger. Each capture is labelled with its layer,
// its nesting depth and its kind — `source`, `encoded`, `bytecode` or `binary` — so the
// last layer can be read for what it is. When the last layer is source, that is the text
// to paste back; when it is bytecode, the note says so instead of calling it source.
//
// The block itself is generated per build (see `obfuscateHook`): a shuffled alphabet, a
// substitution table, additive multi-key streams, randomised names and a small random
// dispatcher over per-build opcodes. That raises the cost of copying the hook out of
// someone else's file. It is not cryptography and it is not claimed to be — `--plain`
// gives the readable block back.
const crypto = require('node:crypto');

const MAX_PAYLOAD_BYTES = 8 * 1024 * 1024;

// The readable hook block. One copy, shared by every build, so what the user reads here
// is what `.hook` runs when it is not obfuscated.
const HOOK_SOURCE = String.raw`
-- [[ hook block — installed before the script below runs ]] ----------------
-- Everything here is a logger. It never decrypts anything itself: it stands between
-- the file below and the functions it calls, keeps what is handed to them, and prints
-- it in this console. Every capture is numbered, so a wrapper that decodes in steps
-- reads as layer 1, layer 2, … and the last layer is the one to look at.
local OPTIONS = {
  wrapLoadstring = true,   -- capture what is handed to loadstring/load, at any depth
  wrapEnv = true,          -- keep the same hooks when a layer runs in its own environment
  wrapHttp = true,         -- capture URLs and answers from HttpGet/request
  wrapRuntime = true,      -- capture the arguments of the PolSec runtime, if present
  printChunks = true,      -- print captured text to this console
  saveChunks = true,       -- save each capture as its own file, when writefile exists
  autoCopy = true,         -- put the captured text on the clipboard, when setclipboard exists
  combinedFile = 'hook-capture-all.lua', -- every capture in one file, same condition
  minimumBytes = 32,       -- ignore anything shorter than this
  relayErrors = true,      -- print why a chunk failed, then re-raise the same error
  maxLayers = 32,          -- stop keeping layers after this many
  maxTotalBytes = 16 * 1024 * 1024, -- and after this many bytes in total
}

local ORIGINAL = {
  print = print, loadstring = loadstring, load = load,
  setfenv = setfenv, getfenv = getfenv, getgenv = getgenv,
  writefile = writefile, setclipboard = setclipboard,
}
local unpack = table.unpack or unpack
local function pack(...) return { n = select('#', ...), ... } end

local SAVE_PREFIX = 'hook-capture-'
local captured, totalBytes, depth = 0, 0, 0
local seen, chunks, origins, depths, kinds = {}, {}, {}, {}, {}
local files, urls, seenUrl = {}, {}, {}
local httpFailures = {}
local overLimit = false

-- Every helper below is allowed to fail. A logger that breaks the script it is
-- attached to is worse than no logger, so each step is pcall'd and its result
-- checked instead of being trusted.
local function say(...)
  local parts = {}
  for index = 1, select('#', ...) do parts[#parts + 1] = tostring((select(index, ...))) end
  pcall(ORIGINAL.print, '[hook] ' .. table.concat(parts, ' '))
end

local function console(...)
  pcall(ORIGINAL.print, ...)
end

local function hex(text, limit)
  local parts = {}
  local size = #text
  if size > limit then size = limit end
  for index = 1, size do parts[#parts + 1] = string.format('%02x', string.byte(text, index)) end
  return table.concat(parts, ' ')
end

-- What a captured chunk is, as far as its bytes can say. This is a label, not a
-- verdict: it decides what is printed and what the summary claims.
local function kindOf(text)
  if type(text) ~= 'string' or #text == 0 then return 'none' end
  if string.sub(text, 1, 1) == '\27' then return 'bytecode' end
  local printable = 0
  for index = 1, #text do
    local byte = string.byte(text, index)
    if byte == 9 or byte == 10 or byte == 13 or (byte >= 32 and byte < 127) then
      printable = printable + 1
    end
  end
  if printable / #text > 0.95 then
    -- An encoded layer is printable too, and base64 ends in "=" — which is also a Lua
    -- token — so the alphabet is tested before anything looks for code shapes.
    local trimmed = string.gsub(text, '[\r\n\t ]', '')
    if #trimmed >= 40 and (string.match(trimmed, '^[A-Za-z0-9+/=]+$') or
        string.match(trimmed, '^[0-9a-fA-F]+$')) then
      return 'encoded'
    end
    -- Printability alone is not source: a JSON answer is printable too. These are the
    -- small shapes that only appear in code, and the label is only a hint for the reader.
    if string.find(text, 'loadstring') or string.find(text, 'function') or
       string.find(text, 'local ') or string.find(text, 'print%s*%(') or
       string.find(text, 'return') or string.find(text, '%f[%w]end%f[%W]') or
       string.find(text, '=') then
      return 'source'
    end
    return 'text'
  end
  return 'binary'
end

local function allText()
  if captured == 0 then return '' end
  local parts = {}
  -- The links the file touched belong with the source: the user asked for a copy
  -- that carries both.
  if #urls > 0 then parts[#parts + 1] = '-- [hook] urls seen: ' .. string.gsub(table.concat(urls, ' '), '[%c]', ' ') end
  for index = 1, captured do
    parts[#parts + 1] = '-- ===== captured source ' .. index .. ' from ' .. origins[index] ..
      ' (' .. #chunks[index] .. ' bytes, layer ' .. index .. ', depth ' .. depths[index] ..
      ', kind ' .. kinds[index] .. ') ====='
    if kinds[index] == 'bytecode' or kinds[index] == 'binary' then
      parts[#parts + 1] = '-- [hook] ' .. kinds[index] .. ' layer, not printed as text: ' ..
        hex(chunks[index], 64)
    else
      parts[#parts + 1] = chunks[index]
    end
  end
  return table.concat(parts, '\n')
end

local function write(name, text)
  if type(ORIGINAL.writefile) ~= 'function' then return false end
  return (pcall(ORIGINAL.writefile, name, text))
end

local function copyAll()
  if not OPTIONS.autoCopy or type(ORIGINAL.setclipboard) ~= 'function' then return false end
  if captured == 0 then return false end
  return (pcall(ORIGINAL.setclipboard, allText()))
end

local function keep(text, origin)
  if type(text) ~= 'string' then return end
  if #text < OPTIONS.minimumBytes then return end
  if seen[text] then return end
  if captured >= OPTIONS.maxLayers then
    if not overLimit then
      overLimit = true
      say('layer limit reached (' .. OPTIONS.maxLayers .. '): later layers are not kept')
    end
    return
  end
  if totalBytes + #text > OPTIONS.maxTotalBytes then
    if not overLimit then
      overLimit = true
      say('byte limit reached (' .. OPTIONS.maxTotalBytes .. '): later layers are not kept')
    end
    return
  end
  seen[text] = true
  totalBytes = totalBytes + #text
  captured = captured + 1
  local kind = kindOf(text)
  chunks[captured] = text
  origins[captured] = tostring(origin)
  depths[captured] = depth
  kinds[captured] = kind
  if OPTIONS.printChunks then
    console('===== [hook] captured source ' .. captured .. ' (' .. #text .. ' bytes, layer ' ..
      captured .. ', depth ' .. depth .. ', kind ' .. kind .. ') from ' .. origins[captured] .. ' =====')
    if kind == 'bytecode' or kind == 'binary' then
      console('-- [hook] ' .. kind .. ', first bytes: ' .. hex(text, 64))
    else
      console(text)
    end
    console('===== [hook] end of captured source ' .. captured .. ' (kind ' .. kind .. ') =====')
  end
  if OPTIONS.saveChunks then
    local name = SAVE_PREFIX .. captured .. (kind == 'bytecode' and '.luac' or '.lua')
    local header = ''
    if kind ~= 'bytecode' and kind ~= 'binary' then
      header = '-- captured from ' .. origins[captured] .. '\n'
    end
    if write(name, header .. text) then
      files[#files + 1] = name
      say('saved', name, '(' .. #text .. ' bytes, kind ' .. kind .. ')')
    end
  end
  -- Copied on every capture, not only at the end: a script that loops forever or
  -- is killed never reaches the summary, and the clipboard and the combined file
  -- are what survive that.
  if copyAll() then say('copied source ' .. captured .. ' to the clipboard') end
  if OPTIONS.saveChunks and OPTIONS.combinedFile then write(OPTIONS.combinedFile, allText()) end
end

local function remember(url)
  if type(url) ~= 'string' or url == '' or #url > 2048 or #urls >= 128 or seenUrl[url] then return end
  seenUrl[url] = true
  urls[#urls + 1] = url
  say('url', url)
end

local function summary()
  local size = #allText()
  say('summary: captured', captured, 'layer(s),', size, 'byte(s), deepest depth', depth)
  for index = 1, captured do
    say('  layer ' .. index .. ': depth ' .. depths[index] .. ', kind ' .. kinds[index] ..
      ', ' .. #chunks[index] .. ' bytes, from ' .. origins[index])
  end
  if #urls > 0 then say('summary: urls', table.concat(urls, ' ')) end
  if #files > 0 then say('summary: saved', table.concat(files, ', ')) end
  if #httpFailures > 0 then
    say('summary: http failed —', table.concat(httpFailures, ' | '))
  end
  if captured == 0 then
    say('summary: nothing was captured — either the script refused to run, or it never decoded a chunk')
    if #urls > 0 then
      say('summary: this file asked for', table.concat(urls, ' '))
    end
    if #httpFailures > 0 then
      say('summary: those requests failed above, so the layer this file loads from them was never handed over.' ..
        ' Fetch that URL (paste it back to the bot) and hook the answer instead.')
    end
    return
  end
  local last = kinds[captured]
  if last == 'source' then
    say('summary: the last layer is source — that is the text to paste back here')
  elseif last == 'bytecode' then
    say('summary: the last layer is bytecode, not source — paste it back for .luac/.lbc')
  elseif last == 'encoded' then
    say('summary: the last layer is still encoded — a layer above it never ran here')
  else
    say('summary: the last layer is ' .. last .. ' — see ' .. SAVE_PREFIX .. captured .. '.lua')
  end
  if copyAll() then say('summary: the captured text is on the clipboard (' .. size .. ' bytes)') end
  if OPTIONS.combinedFile and write(OPTIONS.combinedFile, allText()) then
    say('summary: wrote', OPTIONS.combinedFile, '(' .. size .. ' bytes)')
  end
end

local function globalTable()
  local env = nil
  if type(ORIGINAL.getgenv) == 'function' then pcall(function() env = ORIGINAL.getgenv() end) end
  if type(env) ~= 'table' then env = _G end
  if type(env) == 'table' then return env end
  return nil
end

-- ---------- carrying the hooks into every layer ---------------------------
--
-- The first layer is easy: the file below calls the global loadstring and finds the
-- wrapper. The second layer is where a real wrapper hides: it builds a table, fills it
-- with its own print, loadstring and friends, and runs the next layer there — so the
-- global hooks are out of sight. wrapEnv puts them back: an environment handed to
-- setfenv or to load is passed on as a proxy that answers the five loader names with
-- this block's functions and everything else from the real table.
local hooked = {}
local proxyCache = setmetatable({}, { __mode = 'k' })

local function wrappedEnv(env)
  if not OPTIONS.wrapEnv then return env end
  if type(env) ~= 'table' then return env end
  if env == _G then return env end
  local cached = proxyCache[env]
  if cached then return cached end
  local proxy = setmetatable({}, {
    __index = function(_, key)
      local replaced = hooked[key]
      if replaced ~= nil then return replaced end
      return env[key]
    end,
    __newindex = function(_, key, value) env[key] = value end,
    __metatable = 'hook block',
  })
  proxyCache[env] = proxy
  return proxy
end

local function wrapLoader(original, name)
  if type(original) ~= 'function' then return nil end
  return function(...)
    local argc = select('#', ...)
    depth = depth + 1
    pcall(keep, (select(1, ...)), name .. ' chunk')
    -- The arguments are passed on exactly as many as they arrived: in Lua 5.4 an
    -- explicit nil environment is not the same as no environment, and passing one
    -- would strip _ENV from the chunk. Only the environment slot is replaced, and
    -- only when it is a table: load(chunk, name, mode, env) for 5.2+/Luau, and the
    -- (chunk, name, env) spelling some ports accept.
    local args = pack(...)
    if name == 'load' then
      if argc >= 4 then args[4] = wrappedEnv(args[4])
      elseif argc == 3 and type(args[3]) == 'table' then args[3] = wrappedEnv(args[3]) end
    end
    local results = pack(pcall(original, unpack(args, 1, argc)))
    depth = depth - 1
    if not results[1] then
      if OPTIONS.relayErrors then say(name, 'failed:', tostring(results[2])) end
      error(results[2], 0)
    end
    return unpack(results, 2, results.n)
  end
end

local function wrapSetfenv(original)
  if type(original) ~= 'function' then return nil end
  return function(target, env)
    return original(target, wrappedEnv(env))
  end
end

if OPTIONS.wrapLoadstring then
  hooked.loadstring = wrapLoader(ORIGINAL.loadstring, 'loadstring')
  hooked.load = wrapLoader(ORIGINAL.load, 'load')
  -- The names below are read and written in this chunk's own globals, because the
  -- payload shares them: assigning loadstring here changes what the payload calls.
  if hooked.loadstring then loadstring = hooked.loadstring end
  if hooked.load then load = hooked.load end
end

local wrappedSetfenv = wrapSetfenv(ORIGINAL.setfenv)
if wrappedSetfenv then
  hooked.setfenv = wrappedSetfenv
  setfenv = wrappedSetfenv
end

-- getgenv() is additional, not a substitute: an executor that keeps its loader on the
-- shared table only is covered by this second pass.
if OPTIONS.wrapLoadstring then
  local shared = globalTable()
  -- _G is this chunk's own table: it was already written above, name by name. Writing
  -- through _G a second time fails on a read-only global table, which is how some
  -- runtimes hand their globals over, so only a genuinely different table is touched.
  if shared and shared ~= _G then
    local ok = pcall(function()
      if hooked.loadstring then shared.loadstring = hooked.loadstring end
      if hooked.load then shared.load = hooked.load end
      if wrappedSetfenv and type(shared.setfenv) == 'function' then shared.setfenv = wrappedSetfenv end
    end)
    if not ok then say('the shared table refused the loader hooks; the global ones are still on') end
  end
end

if OPTIONS.wrapHttp then
  -- A loader that keeps its body at a URL is the normal case, and when that request
  -- fails there is nothing to capture — which used to read as "the logger is broken".
  -- Both outcomes are named: the error the request raised, and a 4xx/5xx status a
  -- request table carried without raising.
  local function reportHttp(name, url, ok, value)
    if not ok then
      httpFailures[#httpFailures + 1] = tostring(url) .. ' (' .. tostring(value) .. ')'
      say('http', name, 'failed for', tostring(url) .. ':', tostring(value))
      return
    end
    local status = nil
    if type(value) == 'table' then
      status = value.StatusCode or value.status or value.code or value.Status
    elseif type(value) == 'string' then
      local code = string.match(value, 'HTTP%s+(%d%d%d)')
      if code then status = tonumber(code) end
    end
    if type(status) == 'number' and status >= 400 then
      httpFailures[#httpFailures + 1] = tostring(url) .. ' (HTTP ' .. status .. ')'
      say('http', name, 'answered', status, 'for', tostring(url) .. ' — the body this file wanted is not here')
    end
  end
  local function hookHttp(name, original)
    return function(url, ...)
      -- request takes a table, not a string: the URL is one of its fields, and that is
      -- what has to be named when the answer is a 404.
      local target = url
      if type(target) == 'table' then
        target = target.Url or target.url or target.URL or target[1] or target
      end
      pcall(remember, target)
      local results = pack(pcall(original, url, ...))
      if not results[1] then
        pcall(reportHttp, name, target, false, results[2])
        error(results[2], 0)
      end
      local answer = results[2]
      if type(answer) == 'table' then
        pcall(keep, answer.Body or answer.body, name .. ' response body')
      else
        pcall(keep, answer, name .. ' answer')
      end
      pcall(reportHttp, name, target, true, answer)
      return unpack(results, 2, results.n)
    end
  end
  if type(HttpGet) == 'function' then pcall(function() HttpGet = hookHttp('HttpGet', HttpGet) end) end
  if type(HttpGetAsync) == 'function' then pcall(function() HttpGetAsync = hookHttp('HttpGetAsync', HttpGetAsync) end) end
  if type(request) == 'function' then pcall(function() request = hookHttp('request', request) end) end
  if type(http_request) == 'function' then pcall(function() http_request = hookHttp('http_request', http_request) end) end
  local shared = globalTable()
  if shared and shared ~= _G then
    pcall(function()
      for _, name in ipairs({ 'HttpGet', 'HttpGetAsync', 'request', 'http_request' }) do
        local original = shared[name]
        if type(original) == 'function' then shared[name] = hookHttp(name, original) end
      end
    end)
  end
  if type(game) == 'userdata' or type(game) == 'table' then
    local ok = pcall(function()
      local http = game:GetService('HttpService')
      local get = http.GetAsync
      http.GetAsync = function(service, url, ...)
        pcall(remember, url)
        local answer = get(service, url, ...)
        pcall(keep, answer, 'HttpService:GetAsync')
        return answer
      end
    end)
    if not ok then say('HttpService could not be wrapped') end
  end
end

if OPTIONS.wrapRuntime then
  local function watch(table, label)
    if type(table) ~= 'table' then return false end
    local counted = 0
    for key, value in pairs(table) do
      if type(value) == 'function' then
        table[key] = function(...)
          for index = 1, select('#', ...) do
            pcall(keep, (select(index, ...)), label .. '.' .. tostring(key))
          end
          return value(...)
        end
        counted = counted + 1
      end
    end
    say('watching', counted, 'function(s) on', label)
    return true
  end
  watch(type(PolSec) == 'table' and PolSec or nil, 'PolSec')
  local shared = globalTable()
  if shared and type(shared.PolSec) == 'table' and shared.PolSec ~= PolSec then
    watch(shared.PolSec, 'shared PolSec')
  end
end

say('===== logger installed ===== loadstring, load, setfenv, http and runtime hooks are on;' ..
  ' every layer of ' .. OPTIONS.minimumBytes .. '+ bytes is printed, numbered and copied.')

-- The summary runs even if the script errors or returns early, because it was
-- spawned before the script started.
local scheduled = false
if type(task) == 'table' then
  if type(task.delay) == 'function' then
    scheduled = (pcall(task.delay, 5, summary))
  end
  if not scheduled and type(task.spawn) == 'function' then
    scheduled = (pcall(task.spawn, summary))
  end
end
if not scheduled then
  say('no task scheduler here: only the captures printed above will be seen')
end
-- [[ end of hook block ]] -------------------------------------------------

`;

// ---------- the generated form -------------------------------------------
//
// A build is randomised from a seed, so the same file gives the same build and a
// different file gives a different one. What is emitted:
//
//   * a shuffled 36-character alphabet (`CustomBase`): every encoded byte is two digits
//     in it, so a plain base64 decoder on the blob reads noise;
//   * three key streams (`MultiKeys`): an additive key per position, a second per block
//     of positions, and one rotation constant, applied before a 256-entry substitution
//     table undoes into the plain digit string;
//   * a small dispatcher over per-build opcode numbers (`RandomVM`): the parts are not
//     in order, and the program that places them is a list of triples executed by a
//     `while` loop, with decoy decodes that are thrown away;
//   * randomised identifiers, so two builds share no names.
//
// This is obfuscation, not encryption: the point is that a hook copied out of someone's
// file is not a readable hook. `--plain` hands back the readable block instead.

function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest().readUInt32BE(0);
}

function shuffled(list, random) {
  const out = list.slice();
  for (let index = out.length - 1; index > 0; index -= 1) {
    const at = Math.floor(random() * (index + 1));
    [out[index], out[at]] = [out[at], out[index]];
  }
  return out;
}

const ALPHABET_POOL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const BASE_DIGITS = 36;

function luaString(text) {
  return `'${String(text).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n')}'`;
}

function luaNumbers(numbers) {
  const parts = [];
  for (let index = 0; index < numbers.length; index += 24) {
    parts.push(numbers.slice(index, index + 24).join(','));
  }
  return `{${parts.join(',\n  ')}}`;
}

/**
 * Build the harness around the plain hook block.
 *
 * @param {string} source the readable hook block
 * @param {{seed?:string, random?:Function}} [options]
 */
function obfuscateHook(source, options = {}) {
  const random = typeof options.random === 'function'
    ? options.random
    : mulberry32(seedOf(`${options.seed || ''}\u0000${source}`));
  const alphabet = shuffled(ALPHABET_POOL.split(''), random).slice(0, BASE_DIGITS).join('');
  const keyOne = Array.from({ length: 7 + Math.floor(random() * 9) }, () => 1 + Math.floor(random() * 255));
  const keyTwo = Array.from({ length: 3 + Math.floor(random() * 5) }, () => 1 + Math.floor(random() * 255));
  const rotation = 1 + Math.floor(random() * 250);
  const substitute = shuffled(Array.from({ length: 256 }, (_, index) => index), random);
  const inverse = new Array(256);
  substitute.forEach((value, at) => { inverse[value] = at; });

  const bytes = Buffer.from(source, 'utf8');
  // Parts are cut at random sizes; each is encoded on its own but keeps its absolute
  // position, so the key streams line up once the dispatcher puts them back together.
  const cuts = [0];
  while (cuts[cuts.length - 1] < bytes.length) {
    const remaining = bytes.length - cuts[cuts.length - 1];
    const size = Math.max(1, Math.min(remaining, 400 + Math.floor(random() * 900)));
    cuts.push(cuts[cuts.length - 1] + size);
  }
  const parts = [];
  for (let at = 0; at < cuts.length - 1; at += 1) {
    const from = cuts[at];
    const to = cuts[at + 1];
    let digits = '';
    for (let index = from; index < to; index += 1) {
      const one = keyOne[index % keyOne.length];
      const two = keyTwo[Math.floor(index / keyOne.length) % keyTwo.length];
      const value = (bytes[index] + one + two + rotation) % 256;
      const encoded = substitute[value];
      digits += alphabet[Math.floor(encoded / BASE_DIGITS)] + alphabet[encoded % BASE_DIGITS];
    }
    parts.push({ from, digits });
  }

  // The program: one triple per real part, plus a decoy, in a random order. The
  // opcodes are numbers nobody can read as "decode this part".
  const ops = [
    { code: 1000 + Math.floor(random() * 8000), real: true },
    { code: 1000 + Math.floor(random() * 8000), real: false },
    { code: 1000 + Math.floor(random() * 8000), real: true },
  ];
  const program = shuffled(parts.map((part, index) => ({ op: ops[0].code, slot: index, from: part.from })), random);
  // A decoy moves the slot it names to a value it is not; the loop throws it away.
  program.splice(Math.floor(random() * program.length), 0, {
    op: ops[1].code, slot: Math.floor(random() * parts.length), from: 0,
  });

  const name = prefix => `${prefix}${Math.floor(random() * 0xffff).toString(16).padStart(4, '0')}`;
  const ids = {
    alphabet: name('Q'),
    keyOne: name('K'),
    keyTwo: name('W'),
    rotation: name('R'),
    substitute: name('S'),
    inverse: name('I'),
    decode: name('D'),
    parts: name('P'),
    program: name('M'),
    slots: name('T'),
    text: name('X'),
    loader: name('L'),
    chunk: name('C'),
    error: name('E'),
    loop: name('i'),
    move: name('m'),
    table: name('H'),
  };

  const lines = [];
  lines.push('-- [[ hook block — generated per build; the readable copy is --plain ]]');
  lines.push(`local ${ids.alphabet} = ${luaString(alphabet)}`);
  lines.push(`local ${ids.keyOne} = ${luaNumbers(keyOne)}`);
  lines.push(`local ${ids.keyTwo} = ${luaNumbers(keyTwo)}`);
  lines.push(`local ${ids.rotation} = ${rotation}`);
  lines.push(`local ${ids.substitute} = ${luaNumbers(substitute)}`);
  lines.push(`local ${ids.inverse} = ${luaNumbers(inverse)}`);
  lines.push(`local ${ids.parts} = {`);
  parts.forEach(part => lines.push(`  ${luaString(part.digits)},`));
  lines.push('}');
  lines.push(`local ${ids.program} = {`);
  program.forEach(step => lines.push(`  {${step.op},${step.slot + 1},${step.from}},`));
  lines.push('}');
  lines.push(`local function ${ids.decode}(s, from)`);
  lines.push('  local out = {}');
  lines.push(`  for at = 1, #s, 2 do`);
  lines.push(`    local left = string.find(${ids.alphabet}, string.sub(s, at, at), 1, true)`);
  lines.push(`    local right = string.find(${ids.alphabet}, string.sub(s, at + 1, at + 1), 1, true)`);
  lines.push('    if not left or not right then return nil end');
  lines.push(`    local slot = (left - 1) * ${BASE_DIGITS} + (right - 1)`);
  lines.push(`    local value = ${ids.inverse}[slot + 1]`);
  lines.push(`    local index = from + (at - 1) / 2`);
  lines.push(`    local one = ${ids.keyOne}[index % #${ids.keyOne} + 1]`);
  lines.push(`    local two = ${ids.keyTwo}[math.floor(index / #${ids.keyOne}) % #${ids.keyTwo} + 1]`);
  lines.push(`    out[#out + 1] = string.char((value - one - two - ${ids.rotation}) % 256)`);
  lines.push('  end');
  lines.push('  return table.concat(out)');
  lines.push('end');
  lines.push(`local ${ids.slots} = {}`);
  lines.push(`local ${ids.loop} = 1`);
  lines.push(`while ${ids.loop} <= #${ids.program} do`);
  lines.push(`  local ${ids.move} = ${ids.program}[${ids.loop}]`);
  lines.push(`  if ${ids.move}[1] == ${ops[0].code} then`);
  lines.push(`    ${ids.slots}[${ids.move}[2]] = ${ids.decode}(${ids.parts}[${ids.move}[2]], ${ids.move}[3])`);
  lines.push(`  elseif ${ids.move}[1] == ${ops[2].code} then`);
  lines.push(`    ${ids.slots}[${ids.move}[2]] = ${ids.slots}[${ids.move}[2]] or ${ids.decode}(${ids.parts}[${ids.move}[2]], ${ids.move}[3])`);
  lines.push(`  else`);
  lines.push(`    ${ids.decode}(${ids.parts}[${ids.move}[2]], 0)`);
  lines.push('  end');
  lines.push(`  ${ids.loop} = ${ids.loop} + 1`);
  lines.push('end');
  lines.push(`local ${ids.text} = table.concat(${ids.slots})`);
  // `load` first: it is the one name that exists everywhere (5.1 through Luau), and
  // some executors shadow loadstring with a stub that never compiles anything.
  lines.push(`local ${ids.loader} = load or loadstring`);
  lines.push(`local ${ids.chunk}, ${ids.error} = ${ids.loader}(${ids.text})`);
  lines.push(`if not ${ids.chunk} then error('hook block: ' .. tostring(${ids.error}), 0) end`);
  lines.push(`${ids.chunk}()`);
  lines.push('-- [[ end of hook block ]]');
  return lines.join('\n');
}

function hookScript(payload, options = {}) {
  const text = String(payload == null ? '' : payload);
  if (Buffer.byteLength(text, 'utf8') > MAX_PAYLOAD_BYTES) {
    throw Object.assign(new Error('payload is too large for a hook build'), { code: 'HOOK_TOO_LARGE' });
  }
  const name = String(options.name || 'input.lua').replace(/[\r\n]/g, ' ').slice(0, 120);
  const sha = crypto.createHash('sha256').update(text, 'utf8').digest('hex');
  const plain = options.plain === true;
  const block = plain
    ? HOOK_SOURCE
    : obfuscateHook(HOOK_SOURCE, { seed: `${name}:${sha}`, random: options.random });
  const header = [
    `-- hook build of ${name} (${Buffer.byteLength(text, 'utf8')} bytes, sha256 ${sha})`,
    '-- A copy of the file with a logger in front of it. Run this where the script',
    '-- normally works (a real client). Every layer it decodes is numbered and printed —',
    '-- loadstring, load, a refilled setfenv and the executor\'s shared table are all',
    '-- watched — then copied to the clipboard (setclipboard) and saved as',
    '-- hook-capture-N.lua plus hook-capture-all.lua where writefile exists.',
    '-- The logger does not send captures; the original script can still access the network.',
    '-- The logger block above is generated per build',
    '-- (shuffled alphabet, multi-key streams, random dispatcher); `--plain` gives the',
    '-- readable block. A wrapper that checks the shape of loadstring can still notice',
    '-- this one: set OPTIONS.wrapLoadstring = false in a --plain build if it refuses.',
    `-- the script itself starts after the line: -- [payload] ${name}`,
    '',
  ].join('\n');
  const parts = [header, block, `-- [payload] ${name}`, text];
  if (!text.endsWith('\n')) parts.push('');
  return { text: parts.join('\n'), sha256: sha, bytes: Buffer.byteLength(text, 'utf8'), plain };
}

// What the bot says about the build it just made. Counts, not promises.
function hookNotes({ sha256, bytes, name, plain = false }) {
  return [
    `Instrumented copy of ${name} (${bytes} bytes, sha256 ${sha256.slice(0, 16)}…) — this is not a deobfuscation.`,
    'Run it in the client where the script normally works. It watches loadstring, load,',
    'setfenv and the executor\'s shared table, so the layers are captured one after another:',
    'each is printed between "captured source" markers with its layer number, depth and kind',
    '(source, encoded, bytecode), copied to the clipboard as it arrives, and saved as',
    'hook-capture-N.lua plus one hook-capture-all.lua when the executor has writefile.',
    'A body kept at a URL is named when the request fails: the console shows "http … failed"',
    'or "answered 404" with that URL, and the summary says the missing layer lives there —',
    'send the URL to the bot (.get) and hook what it answers instead.',
    'The last layer is the one to look at: if it is source, paste it back here; if it is',
    'bytecode, paste that back for .luac/.lbc instead — bytecode is not source.',
    plain ? 'The logger block is the readable copy (--plain).'
      : 'The logger block is generated per build (shuffled alphabet, multi-key streams, random dispatcher): obfuscation against casual copying, not cryptography. Use --plain for the readable block.',
  ].join(' ');
}

module.exports = {
  hookScript, hookNotes, obfuscateHook, HOOK_SOURCE, HOOK_BLOCK: HOOK_SOURCE, MAX_PAYLOAD_BYTES,
};
