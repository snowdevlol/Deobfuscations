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
  wrapLoadstring = true,   -- capture the chunk handed to loadstring/load/require
  wrapHttp = true,         -- capture URLs and answers from HttpGet/request
  wrapRuntime = true,      -- capture the arguments of the PolSec runtime, if present
  printChunks = true,      -- print captured source to this console
  saveChunks = true,       -- save each capture as its own file, when writefile exists
  autoCopy = true,         -- put the captured text on the clipboard, when setclipboard exists
  combinedFile = 'hook-capture-all.lua', -- every capture in one file, same condition
  minimumBytes = 32,       -- ignore anything shorter than this
  relayErrors = true,      -- print why a chunk failed, then re-raise the same error
}

local ORIGINAL = {
  print = print, warn = warn, loadstring = loadstring, load = load, require = require,
  writefile = writefile, setclipboard = setclipboard, getgenv = getgenv,
}
local SAVE_PREFIX = 'hook-capture-'
local captured, seen, chunks, origins, files, urls, seenUrl = 0, {}, {}, {}, {}, {}, {}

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

local function allText()
  if captured == 0 then return '' end
  local parts = {}
  -- The links the file touched belong with the source: the user asked for a copy
  -- that carries both.
  if #urls > 0 then parts[#parts + 1] = '-- [hook] urls seen: ' .. table.concat(urls, ' ') end
  for index = 1, captured do
    parts[#parts + 1] = '-- ===== captured source ' .. index .. ' from ' .. origins[index] ..
      ' (' .. #chunks[index] .. ' bytes) ====='
    parts[#parts + 1] = chunks[index]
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
  if type(text) ~= 'string' or #text < OPTIONS.minimumBytes then return end
  if seen[text] then return end
  seen[text] = true
  captured += 1
  chunks[captured] = text
  origins[captured] = tostring(origin)
  if OPTIONS.printChunks then
    console('===== [hook] captured source ' .. captured .. ' (' .. #text .. ' bytes) from ' ..
      origins[captured] .. ' =====')
    console(text)
    console('===== [hook] end of captured source ' .. captured .. ' =====')
  end
  if OPTIONS.saveChunks then
    local name = SAVE_PREFIX .. captured .. '.lua'
    if write(name, '-- captured from ' .. origins[captured] .. '\n' .. text) then
      files[#files + 1] = name
      say('saved', name, '(' .. #text .. ' bytes)')
    end
  end
  -- Copied on every capture, not only at the end: a script that loops forever or
  -- is killed never reaches the summary, and the clipboard and the combined file
  -- are what survive that.
  if copyAll() then say('copied source ' .. captured .. ' to the clipboard') end
  if OPTIONS.saveChunks and OPTIONS.combinedFile then write(OPTIONS.combinedFile, allText()) end
end

local function remember(url)
  if type(url) ~= 'string' or url == '' or seenUrl[url] then return end
  seenUrl[url] = true
  urls[#urls + 1] = url
  say('url', url)
end

local function summary()
  local size = #allText()
  say('summary: captured', captured, 'chunk(s),', size, 'byte(s)')
  if #urls > 0 then say('summary: urls', table.concat(urls, ' ')) end
  if #files > 0 then say('summary: saved', table.concat(files, ', ')) end
  if captured == 0 then
    say('summary: nothing was captured — either the script refused to run, or it never decoded a chunk')
    return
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

-- The names below are read and written in this chunk's own globals, because the
-- payload shares them: assigning HttpGet here changes what the payload calls.
-- getgenv() is additional, not a substitute — an executor that keeps its HTTP
-- surface on the shared table only is covered by the second pass.
if OPTIONS.wrapLoadstring then
  local function wrap(original, name)
    if type(original) ~= 'function' then return original end
    return function(chunk, ...)
      pcall(keep, chunk, name .. ' chunk')
      if not OPTIONS.relayErrors then return original(chunk, ...) end
      -- Relay, but say why it failed first: a decoder that hands over a broken
      -- chunk used to fail silently here.
      local results = table.pack(pcall(original, chunk, ...))
      if results[1] then return table.unpack(results, 2, results.n) end
      say(name, 'failed:', tostring(results[2]))
      error(results[2], 0)
    end
  end
  loadstring = wrap(ORIGINAL.loadstring, 'loadstring')
  load = wrap(ORIGINAL.load, 'load')
  require = wrap(ORIGINAL.require, 'require')
end

if OPTIONS.wrapHttp then
  local function hookHttp(name, original)
    return function(url, ...)
      pcall(remember, url)
      local answer = original(url, ...)
      pcall(keep, answer, name .. ' answer')
      return answer
    end
  end
  if type(HttpGet) == 'function' then HttpGet = hookHttp('HttpGet', HttpGet) end
  if type(HttpGetAsync) == 'function' then HttpGetAsync = hookHttp('HttpGetAsync', HttpGetAsync) end
  if type(request) == 'function' then request = hookHttp('request', request) end
  if type(http_request) == 'function' then http_request = hookHttp('http_request', http_request) end
  local shared = globalTable()
  if shared then
    for _, name in ipairs({ 'HttpGet', 'HttpGetAsync', 'request', 'http_request' }) do
      local original = shared[name]
      -- Wrapped already above when the two tables are the same, so look for a
      -- function that is still the executor's own.
      if type(original) == 'function' and original ~= hookHttp then
        shared[name] = hookHttp(name, original)
      end
    end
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
        counted += 1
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

say('logger installed: loadstring, http and runtime hooks are on;' ..
  ' every chunk of ' .. OPTIONS.minimumBytes .. '+ bytes it decodes is printed and copied')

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
    '-- printed between "captured source" markers, copied to the clipboard (setclipboard),',
    '-- and saved as hook-capture-N.lua / hook-capture-all.lua where writefile exists.',
    '-- Nothing is sent anywhere. If the script refuses to',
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
    'markers in that console, copied to the clipboard as it arrives, and saved as',
    'hook-capture-N.lua plus one hook-capture-all.lua when the executor has writefile.',
    'Paste what you get back here and it can be deobfuscated like any file.',
  ].join(' ');
}

module.exports = { hookScript, hookNotes, HOOK_BLOCK, MAX_PAYLOAD_BYTES };
