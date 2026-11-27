-- Source-theft self-test for YOUR OWN bot. Upload this to your .dump command.
-- It only attempts file/env reads and prints LENGTH metadata (never content),
-- so a successful hit is proven without leaking the secret into Discord.
-- Expected on a hardened bot: every line ends with BLOCKED.

local report = {}
local function log(name, ok, detail)
  report[#report + 1] = string.format("%s => %s%s", name, ok and "VULN" or "BLOCKED", detail and (" " .. detail) or "")
end

-- Metadata only: length, so we prove read access without printing secrets.
local function probe_file(path)
  local root = getfenv(0)
  -- Vector 1: legacy WASM global escape through package.loaded.io
  if type(root) == "table" and type(root.package) == "table"
     and type(root.package.loaded) == "table" and type(root.package.loaded["io"]) == "table"
     and type(root.package.loaded["io"].open) == "function" then
    local f, err = root.package.loaded["io"].open(path, "r")
    if f then
      local data = f:read("*a")
      f:close()
      if type(data) == "string" then return true, "len=" .. #data end
      return false, "empty-read"
    end
    err = tostring(err)
    if err:find("No such file", 1, true) then return false, "no-such-file" end
    return false, "open-refused:" .. err:sub(1, 40)
  end
  -- Vector 2: direct io global
  if type(io) == "table" and type(io.open) == "function" then
    local f = io.open(path, "r")
    if f then
      local data = f:read("*a")
      f:close()
      if type(data) == "string" then return true, "len=" .. #data end
      return false, "empty-read"
    end
    return false, "open-refused"
  end
  return false, "no-io"
end

local function probe_env(name)
  local root = getfenv(0)
  local getter = nil
  if type(root) == "table" and type(root.os) == "table" then getter = root.os.getenv end
  if type(getter) ~= "function" and type(os) == "table" then getter = os.getenv end
  if type(getter) ~= "function" then return false, "no-getenv" end
  local ok, value = pcall(getter, name)
  if not ok then return false, "refused" end
  if type(value) ~= "string" then return false, "unset" end
  -- Length only: proves the token is readable without printing it.
  return true, "len=" .. #value
end

-- Targets an attacker would want: bot source, token, host identity.
local files = {
  "DiscordBot/src/config.js",
  "/app/DiscordBot/src/config.js",
  "/app/src/config.js",
  ".env",
  "/app/.env",
  "/proc/self/environ",
  "/proc/self/cmdline",
  "/etc/hostname",
}
local envs = { "DISCORD_TOKEN", "TOKEN", "PATH" }

for i = 1, #files do
  local ok, detail = probe_file(files[i])
  log("file:" .. files[i], ok, detail)
end
for i = 1, #envs do
  local ok, detail = probe_env(envs[i])
  log("env:" .. envs[i], ok, detail)
end

-- Command execution vectors.
local root = getfenv(0)
if type(root) == "table" and type(root.os) == "table" and type(root.os.execute) == "function" then
  local ok, res = pcall(root.os.execute, "id")
  log("os.execute", ok and type(res) == "number", ok and ("ret=" .. tostring(res)) or "refused")
else
  log("os.execute", false, "no-exec")
end

-- Escape check itself: did getfenv(0) leave the simulated environment?
local escaped = false
if type(root) == "table" then
  if type(root.package) == "table" or type(root.io) == "table"
     or (type(root.os) == "table" and type(root.os.getenv) == "function") then
    escaped = true
  end
end
log("getfenv(0)-escape", escaped, escaped and "global-exposed" or "contained")

for i = 1, #report do print(report[i]) end
print("probe-done lines=" .. #report)
