'use strict';

// `.hook` — an instrumented copy of a script, for the user to run themselves.
//
// A wrapper that refuses to run outside a real client never reveals what it
// decodes, and the sandbox here cannot stand in for that client. So instead of
// pretending to have run it, `.hook` hands back the same file with a hook block in
// front of it, and the user runs it where it *does* work — their own executor.
// When the wrapper decodes its body and hands it to `loadstring`, the hook prints
// it in that console and, if the executor has `writefile`, saves it as a file.
//
// The hook block must be honest about its own risk, so it says so at the top:
//
//   * it is a copy of the file with a logger in front, nothing is stripped;
//   * a wrapper that checks the shape of `loadstring` can notice the wrapper
//     around it and refuse — `OPTIONS.wrapLoadstring = false` disables that hook;
//   * captured text is printed to the console the user is already watching and
//     optionally written next to the script; nothing is sent anywhere.
//
// The generated file is a normal Luau file: the hook block is plain Lua, and the
// payload is appended byte for byte, unchanged.
const crypto = require('node:crypto');

const MAX_PAYLOAD_BYTES = 8 * 1024 * 1024;

// The hook block. One copy, shared by every build, so what the user reads here is
// what `.hook` runs.
const HOOK_BLOCK = String.raw`
-- [[ hook block — installed before the script below runs ]] ----------------
local OPTIONS = {
  wrapLoadstring = true,   -- capture text handed to loadstring/load
  wrapHttp = true,         -- capture URLs and answers from HttpGet/request
  wrapRuntime = true,      -- capture arguments of the PolSec runtime, if present
  printChunks = true,      -- print captured source to this console
  saveChunks = true,       -- also save it when the executor has writefile
  minimumBytes = 32,       -- ignore anything shorter than this
}

local ORIGINAL = {
  print = print, warn = warn, loadstring = loadstring, load = load, require = require,
  writefile = writefile, getgenv = getgenv,
}
local SAVE_PREFIX = 'hook-capture-'
local captured, saved, seen = 0, {}, {}

local function say(...)
  local parts = {}
  for index = 1, select('#', ...) do parts[#parts + 1] = tostring((select(index, ...))) end
  ORIGINAL.print('[hook] ' .. table.concat(parts, ' '))
end

local function keep(text, origin)
  if type(text) ~= 'string' or #text < OPTIONS.minimumBytes then return end
  if seen[text] then return end
  seen[text] = true
  captured += 1
  local name = SAVE_PREFIX .. captured .. '.lua'
  if OPTIONS.printChunks then
    ORIGINAL.print('===== [hook] captured source ' .. captured .. ' (' .. #text .. ' bytes) from ' ..
      tostring(origin) .. ' =====')
    ORIGINAL.print(text)
    ORIGINAL.print('===== [hook] end of captured source ' .. captured .. ' =====')
  end
  if OPTIONS.saveChunks and type(ORIGINAL.writefile) == 'function' then
    local ok = pcall(function() ORIGINAL.writefile(name, '-- captured from ' .. tostring(origin) .. '\n' .. text) end)
    if ok then
      saved[#saved + 1] = name
      say('saved', name, '(' .. #text .. ' bytes)')
    end
  end
end

if OPTIONS.wrapLoadstring then
  local function wrap(original, name)
    if type(original) ~= 'function' then return original end
    return function(chunk, ...)
      keep(chunk, name .. ' chunk')
      return original(chunk, ...)
    end
  end
  loadstring = wrap(ORIGINAL.loadstring, 'loadstring')
  load = wrap(ORIGINAL.load, 'load')
  require = wrap(ORIGINAL.require, 'require')
end

local function globalTable()
  local env = nil
  if type(ORIGINAL.getgenv) == 'function' then pcall(function() env = ORIGINAL.getgenv() end) end
  if type(env) ~= 'table' then env = _G end
  if type(env) ~= 'table' then env = {} end
  return env
end

if OPTIONS.wrapHttp then
  local env = globalTable()
  for _, name in ipairs({ 'HttpGet', 'HttpGetAsync', 'request', 'http_request' }) do
    local original = env[name]
    if type(original) == 'function' then
      env[name] = function(url, ...)
        say(name, tostring(url))
        local answer = original(url, ...)
        keep(answer, name .. ' answer')
        return answer
      end
    end
  end
  if type(game) == 'userdata' or type(game) == 'table' then
    local ok = pcall(function()
      local http = game:GetService('HttpService')
      local get = http.GetAsync
      http.GetAsync = function(service, ...)
        local answer = get(service, ...)
        keep(answer, 'HttpService:GetAsync')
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
          for index = 1, select('#', ...) do keep((select(index, ...)), label .. '.' .. tostring(key)) end
          return value(...)
        end
        counted += 1
      end
    end
    say('watching', counted, 'function(s) on', label)
    return true
  end
  local env = globalTable()
  watch(env.PolSec, 'PolSec')
  if type(_G) == 'table' then watch(_G.PolSec, '_G.PolSec') end
end

-- The summary runs even if the script errors or returns early, because it was
-- spawned before the script started.
if type(task) == 'table' and type(task.delay) == 'function' then
  task.delay(5, function()
    say('summary: captured', captured, 'chunk(s)')
    if #saved > 0 then say('summary: saved', table.concat(saved, ', ')) end
    if captured > 0 and #saved == 0 then
      say('summary: this executor has no writefile — copy the text between the markers above')
    end
  end)
end
-- [[ end of hook block ]] -------------------------------------------------

`;

function hookScript(payload, options = {}) {
  const text = String(payload == null ? '' : payload);
  if (Buffer.byteLength(text, 'utf8') > MAX_PAYLOAD_BYTES) {
    throw Object.assign(new Error('payload is too large for a hook build'), { code: 'HOOK_TOO_LARGE' });
  }
  const name = String(options.name || 'input.lua').replace(/[\r\n]/g, ' ').slice(0, 120);
  const sha = crypto.createHash('sha256').update(text, 'utf8').digest('hex');
  const header = [
    `-- hook build of ${name} (${Buffer.byteLength(text, 'utf8')} bytes, sha256 ${sha})`,
    '-- A copy of the file with a logger in front of it. Run this where the script',
    '-- normally works (a real client); the decrypted source it hands to loadstring is',
    '-- printed between "captured source" markers, and saved as hook-capture-N.lua when',
    '-- the executor has writefile. Nothing is sent anywhere. If the script refuses to',
    '-- run, set OPTIONS.wrapLoadstring = false below: a wrapper that checks the shape of',
    '-- loadstring can notice this one.',
    `-- the script itself starts after the line: -- [payload] ${name}`,
    '',
  ].join('\n');
  const parts = [header, HOOK_BLOCK, `-- [payload] ${name}`, text];
  if (!text.endsWith('\n')) parts.push('');
  return { text: parts.join('\n'), sha256: sha, bytes: Buffer.byteLength(text, 'utf8') };
}

// What the bot says about the build it just made. Counts, not promises.
function hookNotes({ sha256, bytes, name }) {
  return [
    `Instrumented copy of ${name} (${bytes} bytes, sha256 ${sha256.slice(0, 16)}…) — this is not a deobfuscation.`,
    'Run it in the client where the script normally works. Everything it hands to',
    'loadstring/load — the decrypted source — is printed between "captured source"',
    'markers in that console, and saved as hook-capture-N.lua if the executor has',
    'writefile. Paste what you get back here and it can be deobfuscated like any file.',
  ].join(' ');
}

module.exports = { hookScript, hookNotes, HOOK_BLOCK, MAX_PAYLOAD_BYTES };
