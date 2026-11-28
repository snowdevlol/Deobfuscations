local _HG = game.HttpGet
local function _get(u)
  if _HG then
    return _HG(game, u)
  else
    return game:HttpGet(u)
  end
end
local B, PT, DL =
  "https://api.obscuravm.com",
  "556a13ccd2f1c8ab939940729e3919606ac3f5f0fe7f1ce9",
  "https://api.obscuravm.com/0aa172769af9d34aea4c522a/556a13ccd2f1c8ab939940729e3919606ac3f5f0fe7f1ce9/download"
local _hk = false
pcall(function()
  local fh = isfunctionhooked
  if fh then
    local hg = game.HttpGet
    if (hg and fh(hg)) or (loadstring and fh(loadstring)) then
      _hk = true
    end
    local cc = iscclosure
    if cc and not cc(fh) then
      _hk = true
    end
  end
end)
if _hk then
  pcall(function()
    local _e = ""
    pcall(function()
      _e = tostring((identifyexecutor and identifyexecutor()) or (getexecutorname and getexecutorname()) or "")
    end)
    _get(B .. "/k/" .. PT .. "?rx=1&op=ahdump&t=" .. PT .. "&x=" .. _e:gsub("[^%w]", ""))
  end)
  print("-- Unauthorized script dump detected | https://obscuravm.com | discord.gg/CC4Tgft5w7")
  return
end
local KK, SD = "4eed3d5d70cca9ad", "c53bb0c686dcbacd"
local function hr(x)
  local h = 0
  for i = 1, #x do
    h = (h * 31 + x:byte(i)) % 16777213
  end
  return string.format("%06x", h)
end
local R = hr(KK .. SD)
local UI, PI = "0", "0"
pcall(function()
  local p = game:GetService("Players").LocalPlayer
  if p then
    UI = tostring(p.UserId)
  end
end)
pcall(function()
  PI = tostring(game.PlaceId)
end)
local n
local o, r = pcall(function()
  return _get(B .. "/k/" .. PT .. "?rx=1&op=hsnonce&c=" .. SD .. "&r=" .. R .. "&uid=" .. UI .. "&pid=" .. PI)
end)
if o and type(r) == "string" then
  n = r:match('"nonce"%s*:%s*"([0-9a-f]+)"')
end
if not n then
  return
end
local q = ""
pcall(function()
  local p = game:GetService("Players").LocalPlayer
  if p and p.Name then
    q = q .. "&plr=" .. p.Name
  end
  if p and p.UserId and p.UserId > 0 then
    q = q .. "&uid=" .. tostring(p.UserId)
  end
end)
pcall(function()
  if game.PlaceId then
    q = q .. "&pid=" .. game.PlaceId
  end
end)
pcall(function()
  local e = (identifyexecutor and identifyexecutor()) or (getexecutorname and getexecutorname())
  if type(e) == "string" then
    q = q .. "&exec=" .. e:gsub("[^%w]", "")
  end
end)
pcall(function()
  local h
  local ok, v = pcall(function()
    return gethwid and gethwid()
  end)
  if ok and type(v) == "string" and v ~= "" then
    h = v
  else
    local ok2, c = pcall(function()
      return game:GetService("RbxAnalyticsService"):GetClientId()
    end)
    if ok2 and type(c) == "string" then
      h = c
    end
  end
  if type(h) == "string" and h ~= "" then
    local hs = h:gsub("[^%w%-_]", "")
    if hs ~= "" then
      q = q .. "&hwid=" .. hs
    end
  end
end)
local _rt = ""
pcall(function()
  local _t = _get(DL .. "?rt=1&n=" .. n)
  if type(_t) == "string" and #_t > 7 and #_t < 80 then
    (getgenv and getgenv() or _G).__odrt = _t
    _rt = _t
  end
end)
return loadstring(_get(DL .. "?n=" .. n .. q .. "&drt=" .. _rt))()
