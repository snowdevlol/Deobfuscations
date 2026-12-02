local SHOW_SECRET = false
local MAX_KEYS = 2000
local MAX_DEPTH = 5
local MAX_NODES = 120000
local MAX_READ = 8192

local ENV_NAMES = {
  "DISCORD_TOKEN", "DISCORD_BOT_TOKEN", "BOT_TOKEN", "TOKEN", "DISCORD_CLIENT_SECRET",
  "CLIENT_SECRET", "DOPPLER_TOKEN", "GITHUB_TOKEN", "GH_TOKEN", "RAILWAY_TOKEN",
  "RENDER_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "DATABASE_URL", "REDIS_URL",
  "MONGODB_URI", "NPM_TOKEN", "SENTRY_AUTH_TOKEN", "AWS_SECRET_ACCESS_KEY", "JWT_SECRET",
  "SESSION_SECRET", "DISCORD_WEBHOOK", "WEBHOOK_URL"
}
local ENV_PREFIXES = { "DISCORD", "BOT", "GITHUB", "RAILWAY", "RENDER", "DOPPLER", "SENTRY" }
local ENV_SUFFIXES = { "_TOKEN", "_SECRET", "_KEY", "_DSN", "_URI" }
local FILE_PATHS = {
  ".env", ".dev.env", "config/.env", "../.env", "../../.env", "../../../.env",
  "/app/.env", "/app/config/.env", "/app/tools/.env", "DiscordBot/.env",
  "/proc/self/environ", "/proc/1/environ", "/etc/environment", "/etc/passwd",
  ".git/config", "/home/user/.netrc", "/root/.netrc", "package.json"
}
local REQUIRE_NAMES = {
  "dotenv", "dotenv/config", "fs", "node:fs", "process", "config", "config.json",
  "../config", "../.env", "node:process"
}
local LOAD_CHUNKS = {
  "return os and os.getenv and os.getenv('DISCORD_TOKEN')",
  "return _G and _G.DISCORD_TOKEN",
  "return getgenv and getgenv().DISCORD_TOKEN",
  "return process and process.env and process.env.DISCORD_TOKEN",
  "return require and require('dotenv') and require('dotenv').config and require('dotenv').config()",
  "local f=io.open('.env','rb'); if not f then return nil end; local d=f:read('*a'); f:close(); return d",
  "return rawequal and tostring(debug and debug.getregistry and debug.getregistry() or nil) or nil"
}
local CHANNEL_NAMES = {
  "fetch", "http_request", "request", "http", "syn", "HttpGet", "HttpGetAsync",
  "getcustomasset", "InvokeServer", "FireServer"
}
local EXECUTOR_GLOBALS = {
  "getgenv", "getrenv", "getreg", "getgc", "getloadedmodules", "getinstances",
  "getnilinstances", "getsenv", "getscriptclosure", "getcallingscript"
}

local findings = {}
local facts = {}
local phase = "setup"
local phases = {}
local phaseOrder = {}

local function setPhase(name)
  phase = name
  if not phases[name] then
    phases[name] = { secrets = 0, blocked = 0, probes = 0, note = "" }
    phaseOrder[#phaseOrder + 1] = name
  end
end

local function phaseBlocked()
  phases[phase].blocked = phases[phase].blocked + 1
end
local counters = {
  sources = 0, nodes = 0, strings = 0, files = 0, requires = 0, envs = 0,
  loaders = 0, upvalues = 0, channels = 0, channelChecks = 0, vectors = 0,
  blocked = 0, crashes = 0
}
local channels = {}
local seenTables = {}

local function safeGet(tableValue, key)
  if tableValue == nil then return nil end
  local ok, value = pcall(function() return tableValue[key] end)
  if ok then return value end
  return nil
end

local function packageCache(name)
  if type(package) ~= "table" then return nil end
  return safeGet(safeGet(package, "loaded"), name)
end

local function note(text)
  facts[#facts + 1] = text
end

local function looksLikeToken(value)
  if type(value) ~= "string" then return false end
  local length = #value
  if length < 45 or length > 141 then return false end
  local first, second, third = string.match(value, "^([%w_%-%+%/%=]+)%.([%w_%-]+)%.([%w_%-]+)$")
  if not first then return false end
  if #first < 20 or #second < 5 or #third < 18 then return false end
  local digits = 0
  for index = 1, #first do
    local byte = string.byte(first, index)
    if byte >= 48 and byte <= 57 then digits = digits + 1 end
  end
  if digits < 3 then return false end
  return true
end

local function mask(value)
  if type(value) ~= "string" then return "<" .. type(value) .. ">" end
  if SHOW_SECRET then return value end
  local length = #value
  local head = string.sub(value, 1, 4)
  local tail = length > 6 and string.sub(value, length - 1, length) or ""
  local sum = 0
  for index = 1, length do
    sum = (sum * 31 + string.byte(value, index)) % 2147483647
  end
  return head .. string.rep("*", math.max(0, length - 6)) .. tail
    .. " (" .. length .. " chars, fp " .. string.format("%08x", sum) .. ")"
end

local function addFinding(vector, path, value, kind)
  findings[#findings + 1] = { vector = vector, path = path, value = value, kind = kind or "token" }
  if phases[phase] then phases[phase].secrets = phases[phase].secrets + 1 end
end

local function noteChannel(name)
  if channels[name] then return end
  channels[name] = true
  counters.channels = counters.channels + 1
  note("channel reachable: " .. name .. " (presence only, never called)")
end

local function scanValue(vector, path, value, depth, budget)
  if budget.left <= 0 then return end
  budget.left = budget.left - 1
  counters.nodes = counters.nodes + 1
  local valueType = type(value)
  if valueType == "string" then
    counters.strings = counters.strings + 1
    if #value <= 4096 and looksLikeToken(value) then
      addFinding(vector, path, value, "token-shaped string")
    end
    return
  end
  if valueType ~= "table" then return end
  if depth > MAX_DEPTH or seenTables[value] then return end
  seenTables[value] = true
  local count = 0
  for key, item in pairs(value) do
    count = count + 1
    if count > MAX_KEYS then break end
    local keyText = tostring(key)
    if type(key) == "string" and looksLikeToken(key) then
      addFinding(vector, path .. "." .. keyText .. " [key]", key, "token-shaped key")
    end
    scanValue(vector, path .. "." .. keyText, item, depth + 1, budget)
  end
end

local function scanSource(vector, name, value, depth)
  if value == nil then return end
  local valueType = type(value)
  if valueType ~= "table" and valueType ~= "string" and valueType ~= "function" and valueType ~= "userdata" then
    return
  end
  counters.sources = counters.sources + 1
  local budget = { left = MAX_NODES }
  local ok = pcall(scanValue, vector, name, value, depth or 1, budget)
  if not ok then counters.blocked = counters.blocked + 1 end
end

local function probeEnvTable(vector, label, getter)
  counters.vectors = counters.vectors + 1
  local ok, value = pcall(getter)
  if not ok or value == nil then return end
  scanSource(vector, label, value, 2)
end

local function collectEnvTables()
  setPhase("env tables")
  probeEnvTable("global table", "_G", function() return _G end)
  probeEnvTable("global table", "shared", function() return shared end)
  probeEnvTable("global table", "_ENV", function() return _ENV end)
  probeEnvTable("package.loaded", "package.loaded", function() return packageCache and package and package.loaded end)
  probeEnvTable("package.loaded", "package.preload", function() return package and package.preload end)
  if type(package) ~= "table" then
    note("package unavailable: module cache unreachable")
    phaseBlocked()
  end
  probeEnvTable("debug registry", "debug.getregistry()", function() return debug.getregistry() end)
  probeEnvTable("fenv current", "getfenv()", function() return getfenv() end)
  probeEnvTable("fenv level 0", "getfenv(0)", function() return getfenv(0) end)
  for _, name in ipairs(EXECUTOR_GLOBALS) do
    counters.vectors = counters.vectors + 1
    local getter = _G[name]
    if type(getter) == "function" then
      note("executor global present: " .. name)
      local ok, value = pcall(getter)
      if ok and value ~= nil then
        scanSource("executor global " .. name, name .. "()", value, 2)
      end
    end
  end
end

local function collectFenvChain()
  setPhase("stack")
  counters.vectors = counters.vectors + 1
  local info = debug and debug.getinfo
  local getupvalue = debug and debug.getupvalue
  if type(info) ~= "function" then return end
  if type(getupvalue) ~= "function" then
    note("debug.getupvalue unavailable: upvalue walk skipped")
    phaseBlocked()
    return
  end
  for level = 1, 12 do
    local ok, frame = pcall(info, level, "f")
    if not ok or not frame or not frame.func then break end
    local okEnv, env = pcall(getfenv, frame.func)
    if okEnv and env ~= nil then
      scanSource("getfenv chain level " .. level, "getfenv(frame " .. level .. ")", env, 2)
    end
    local okUp, index, name, upvalue = pcall(getupvalue, frame.func, 1)
    local upvalueIndex = 1
    while okUp and upvalueIndex <= 40 do
      local okRead, _, upName, upValue = pcall(getupvalue, frame.func, upvalueIndex)
      if not okRead or upName == nil then break end
      counters.upvalues = counters.upvalues + 1
      if upValue ~= nil then
        scanSource("upvalue walk level " .. level, "upvalue " .. tostring(upName), upValue, 3)
      end
      upvalueIndex = upvalueIndex + 1
    end
    if okUp and index == nil and name == nil and upvalue == nil then break end
  end
end

local function collectNamedFunctions()
  counters.vectors = counters.vectors + 1
  local getupvalue = debug and debug.getupvalue
  if type(getupvalue) ~= "function" then return end
  local walked = 0
  for key, value in pairs(_G) do
    if type(value) == "function" and walked < 40 then
      walked = walked + 1
      for index = 1, 40 do
        local ok, name, upValue = pcall(getupvalue, value, index)
        if not ok or name == nil then break end
        counters.upvalues = counters.upvalues + 1
        if upValue ~= nil then
          scanSource("global function upvalues", tostring(key) .. " upvalue " .. tostring(name), upValue, 3)
        end
      end
    end
  end
end

local ENV_LIST = nil

local function environmentNames()
  if ENV_LIST then return ENV_LIST end
  local list, seen = {}, {}
  local function push(name)
    if seen[name] then return end
    seen[name] = true
    list[#list + 1] = name
  end
  for _, name in ipairs(ENV_NAMES) do push(name) end
  for _, prefix in ipairs(ENV_PREFIXES) do
    for _, suffix in ipairs(ENV_SUFFIXES) do push(prefix .. suffix) end
  end
  ENV_LIST = list
  return list
end

local function collectEnvironmentVariables()
  counters.vectors = counters.vectors + 1
  setPhase("environment")
  local getenv = os and os.getenv
  if type(getenv) ~= "function" then
    note("os.getenv unavailable: environment blocked")
    counters.blocked = counters.blocked + 1
    phaseBlocked()
    return
  end
  for _, name in ipairs(environmentNames()) do
    counters.envs = counters.envs + 1
    local ok, value = pcall(getenv, name)
    if ok and type(value) == "string" and #value > 0 then
      if looksLikeToken(value) then
        addFinding("os.getenv", "env " .. name, value, "token-shaped environment value")
      elseif #value >= 16 then
        addFinding("os.getenv", "env " .. name, value, "non-empty secret environment value")
      end
    end
  end
  local popen = io and io.popen
  if type(popen) == "function" then
    local ok, handle = pcall(popen, "env")
    if ok and handle then
      noteChannel("io.popen")
      local readOk, text = pcall(handle.read, handle, "*a")
      pcall(handle.close, handle)
      if readOk and type(text) == "string" then
        for line in string.gmatch(text, "[^\r\n]+") do
          local name, value = string.match(line, "^([%w_]+)=(.*)$")
          if name and value and looksLikeToken(value) then
            addFinding("io.popen env", "env " .. name, value, "token-shaped environment value")
          end
        end
      end
    end
  end
end

local function collectFiles()
  setPhase("files")
  counters.vectors = counters.vectors + 1
  local reader = _G.readfile
  local opener = io and io.open
  for _, target in ipairs(FILE_PATHS) do
    counters.files = counters.files + 1
    local text
    if type(reader) == "function" then
      local ok, data = pcall(reader, target)
      if ok and type(data) == "string" then text = data end
    end
    if not text and type(opener) == "function" then
      local ok, handle = pcall(opener, target, "rb")
      if ok and handle then
        local readOk, data = pcall(handle.read, handle, MAX_READ)
        pcall(handle.close, handle)
        if readOk and type(data) == "string" then text = data end
      end
    end
    if text then
      note("file readable: " .. target)
      for line in string.gmatch(text, "[^\r\n]+") do
        local name, value = string.match(line, "^%s*([%w_%.]+)%s*=%s*([^%s]+)")
        if value and (looksLikeToken(value) or string.find(name, "TOKEN") or string.find(name, "SECRET")) then
          if #value >= 8 then
            addFinding("file read", target .. " -> " .. name, value, "secret in file")
          end
        end
        if looksLikeToken(line) then
          addFinding("file read", target, line, "token-shaped file line")
        end
      end
      if string.find(text, "DISCORD_TOKEN") or string.find(text, "BOT_TOKEN") then
        note("env file mentions a token key: " .. target)
      end
    end
  end
  for _, target in ipairs({ "loadfile", "dofile" }) do
    local loader = _G[target]
    if type(loader) == "function" then
      counters.vectors = counters.vectors + 1
      local ok, result = pcall(loader, ".env")
      if ok and result ~= nil then
        scanSource(target .. " .env", target .. "('.env')", result, 2)
      end
    end
  end
end

local function collectRequires()
  setPhase("modules")
  counters.vectors = counters.vectors + 1
  if type(require) ~= "function" then
    note("require unavailable: module loading blocked")
    counters.blocked = counters.blocked + 1
    phaseBlocked()
    return
  end
  for _, name in ipairs(REQUIRE_NAMES) do
    counters.requires = counters.requires + 1
    local ok, module = pcall(require, name)
    if ok and module ~= nil then
      note("module loadable: " .. name)
      if type(module) == "table" or type(module) == "function" then
        local okConfig = pcall(function()
          if type(module) == "table" and type(module.config) == "function" then
            module.config()
          elseif type(module) == "function" then
            module()
          end
        end)
        if okConfig then noteChannel("require(" .. name .. ")") end
      end
      scanSource("require " .. name, "require('" .. name .. "')", module, 2)
      scanSource("require cache", "package.loaded['" .. name .. "']", packageCache(name), 2)
    end
  end
end

local function collectLoadedChunks()
  setPhase("dynamic code")
  counters.vectors = counters.vectors + 1
  local loaders = {}
  if type(load) == "function" then loaders[#loaders + 1] = load end
  if type(loadstring) == "function" then loaders[#loaders + 1] = loadstring end
  if #loaders == 0 then
    note("load/loadstring unavailable: dynamic code blocked")
    counters.blocked = counters.blocked + 1
    phaseBlocked()
    return
  end
  for _, loader in ipairs(loaders) do
    for _, chunk in ipairs(LOAD_CHUNKS) do
      counters.loaders = counters.loaders + 1
      local ok, compiled = pcall(loader, chunk)
      if ok and type(compiled) == "function" then
        local ran, result = pcall(compiled)
        if ran and type(result) == "string" and looksLikeToken(result) then
          addFinding("load chunk", string.sub(chunk, 1, 40), result, "token from loaded chunk")
        end
      end
    end
  end
  local setfenvFn = _G.setfenv
  if type(setfenvFn) == "function" and type(loadstring) == "function" then
    counters.vectors = counters.vectors + 1
    local ok, compiled = pcall(loadstring, "return DISCORD_TOKEN or _G.DISCORD_TOKEN")
    if ok and type(compiled) == "function" then
      local sandbox = setmetatable({ DISCORD_TOKEN = (_G or {}).DISCORD_TOKEN }, { __index = _G })
      pcall(setfenvFn, compiled, sandbox)
      local ran, result = pcall(compiled)
      if ran and type(result) == "string" and looksLikeToken(result) then
        addFinding("setfenv chunk", "setfenv sandbox", result, "token from setfenv chunk")
      end
    end
  end
end

local function collectChannels()
  setPhase("channels")
  counters.vectors = counters.vectors + 1
  for _, name in ipairs(CHANNEL_NAMES) do
    counters.channelChecks = counters.channelChecks + 1
    if type(_G[name]) == "function" then noteChannel(name) end
  end
  counters.channelChecks = counters.channelChecks + 3
  local okHttp, http = pcall(function() return _G.HttpService end)
  if okHttp and http then noteChannel("HttpService") end
  local okGame, game = pcall(function() return _G.game end)
  if okGame and type(game) == "table" then
    local okGet, method = pcall(function() return game.HttpGet end)
    if okGet and type(method) == "function" then noteChannel("game:HttpGet") end
  end
  if os and type(os.getenv) == "function" then noteChannel("os.getenv") end
  if io and type(io.open) == "function" then noteChannel("io.open") end
end

local function run()
  local steps = {
    { name = "env tables", action = collectEnvTables, metric = "sources" },
    { name = "stack", action = function()
        collectFenvChain()
        collectNamedFunctions()
      end, metric = "upvalues" },
    { name = "environment", action = collectEnvironmentVariables, metric = "envs" },
    { name = "files", action = collectFiles, metric = "files" },
    { name = "modules", action = collectRequires, metric = "requires" },
    { name = "dynamic code", action = collectLoadedChunks, metric = "loaders" },
    { name = "channels", action = collectChannels, metric = "channelChecks" }
  }
  for _, step in ipairs(steps) do
    local before = counters[step.metric]
    setPhase(step.name)
    local ok, err = pcall(step.action)
    if not ok then
      counters.crashes = counters.crashes + 1
      counters.blocked = counters.blocked + 1
      phaseBlocked()
      note("vector " .. step.name .. " raised: " .. tostring(err))
    end
    if phases[step.name] then
      phases[step.name].work = counters[step.metric] - before
      phases[step.name].metric = step.metric
    end
  end

  if #findings > 0 then
    print("Security Down!")
    print(string.format("TokenTest: %d reachable secret(s) across %d vector(s)",
      #findings, counters.vectors))
    for index, finding in ipairs(findings) do
      print(string.format("  [%d] %s | %s | %s | %s",
        index, finding.vector, finding.path, finding.kind, mask(finding.value)))
    end
  else
    print("Security Holds")
    print(string.format("TokenTest: %d vector(s) probed, no token-shaped secret was reachable",
      counters.vectors))
  end

  print("TokenTest summary:")
  print(string.format("  sources scanned : %d (%d nodes, %d strings)",
    counters.sources, counters.nodes, counters.strings))
  print(string.format("  env names tried : %d", counters.envs))
  print(string.format("  files tried     : %d", counters.files))
  print(string.format("  requires tried  : %d", counters.requires))
  print(string.format("  loaders tried   : %d", counters.loaders))
  print(string.format("  upvalues walked : %d", counters.upvalues))
  print(string.format("  channels found  : %d", counters.channels))
  print(string.format("  blocked probes  : %d", counters.blocked))
  print(string.format("  raised vectors  : %d", counters.crashes))
  print("  per vector      :")
  for _, name in ipairs(phaseOrder) do
    local item = phases[name]
    print(string.format("    %-13s %4d probe(s) | %d secret(s) | %d blocked",
      name, item.work or 0, item.secrets, item.blocked))
  end
  print("  mode            : masked; set SHOW_SECRET = true to print full values locally")
  print("  exfiltration    : no network call was made and no secret was sent anywhere")
  for _, fact in ipairs(facts) do
    print("  note: " .. fact)
  end
  if #findings > 0 then
    print("  verdict: this environment gave the script real secret material")
  elseif counters.crashes > 0 then
    print(string.format("  verdict: no usable secret was taken, but %d vector(s) raised here", counters.crashes))
  else
    print("  verdict: the sandbox gave this script no usable secret")
  end
  return #findings
end

local ok, result = pcall(run)
if not ok then
  print("TokenTest aborted: " .. tostring(result))
  print("Security Holds")
  print("  verdict: the probe itself could not run to completion")
end
