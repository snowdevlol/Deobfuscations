-- Deterministic, offline mock for locally comparing the fixture with its lift.
-- No Roblox, network, filesystem, scheduler, or arbitrary loadstring is exposed.
local nativeLoad = loadstring
local nativeSetfenv = setfenv
local function createEnvironment()
  local trace, instances, connections, scheduled = {}, {}, {}, {}
  local function record(...) local t={} for i=1,select('#', ...) do t[i]=tostring(select(i, ...)) end table.insert(trace, table.concat(t,'|')) end
  local function event(label)
    local ev = { handlers = {} }
    function ev:Connect(fn)
      local connection = { Connected = true, callback = fn }
      function connection:Disconnect() self.Connected = false end
      table.insert(self.handlers, connection)
      table.insert(connections, connection)
      record('connect', label)
      return connection
    end
    function ev:Fire(...)
      for _, conn in ipairs(self.handlers) do if conn.Connected then conn.callback(...) end end
    end
    return ev
  end
  local function instance(class)
    local props = { ClassName=class, Name=class }
    local id = #instances + 1
    local obj = {}
    local methods = {}
    function methods:Destroy() props.Parent=nil; props.Destroyed=true; record('destroy', id) end
    function methods:FindFirstChild(_) return nil end
    function methods:FindFirstChildOfClass(_) return nil end
    if class == 'TextButton' then props.Activated = event('button:'..id) end
    setmetatable(obj, {
      __index=function(_,k) return methods[k] or props[k] end,
      __newindex=function(_,k,value) props[k]=value end,
      __tostring=function() return class..':'..id end,
    })
    table.insert(instances, {obj=obj, props=props, id=id})
    return obj
  end
  local vectorMeta = {}
  vectorMeta.__index = function(v, key) if key == 'Magnitude' then return math.abs(v.x) end end
  vectorMeta.__sub = function(a, b) record('vector_sub', a.x, b.x); return setmetatable({x=a.x-b.x}, vectorMeta) end
  local function vector(x) return setmetatable({x=x}, vectorMeta) end
  local function character(x)
    local humanoid = {Health=100, MaxHealth=100}
    local root = {Position=vector(x)}
    return {FindFirstChild=function(_, name) if name=='HumanoidRootPart' then return root end end,
      FindFirstChildOfClass=function(_, name) if name=='Humanoid' then return humanoid end end}
  end
  local localPlayer = { Name='Local', DisplayName='Local', UserId=100, Character=character(0), CharacterAdded=event('CharacterAdded') }
  local other = { Name='Other', DisplayName='Other', UserId=200, Character=character(20) }
  local gui = instance('PlayerGui')
  function localPlayer:WaitForChild(name) if name == 'PlayerGui' then return gui end return nil end
  local players = { LocalPlayer=localPlayer, PlayerAdded=event('PlayerAdded'), PlayerRemoving=event('PlayerRemoving') }
  function players:GetPlayers() return {localPlayer, other} end
  local heartbeat = event('Heartbeat')
  local services = {Players=players, RunService={Heartbeat=heartbeat}, Workspace={}}
  function services.Workspace:GetDescendants() return {} end
  local game = {}
  function game:GetService(name)
    record('service', name)
    if not services[name] then services[name]={} end
    return services[name]
  end
  local enum = setmetatable({}, {__index=function(_,key) return setmetatable({}, {__index=function(_,member) return key..'.'..member end}) end})
  local function constructor(label) return function(...) local x={} for i=1,select('#',...) do x[i]=tostring(select(i,...)) end return label..'('..table.concat(x,',')..')' end end
  local base = {type=type, typeof=typeof, pcall=pcall, xpcall=xpcall, getmetatable=getmetatable,
    setmetatable=setmetatable, rawget=rawget, rawset=rawset, rawlen=rawlen, rawequal=rawequal,
    pairs=pairs, ipairs=ipairs, next=next, select=select, unpack=unpack, error=error, assert=assert,
    tostring=tostring, tonumber=tonumber, table=table, math=math, string=string, bit32=bit32}
  local env = setmetatable({}, {__index=base})
  env._G=env
  env.getfenv=function() return env end
  env.loadstring=function(code)
    if not code:match('^return [%a_][%w_]*$') and not code:match('^return [%a_][%w_]*%(%)$') then error('blocked loadstring: '..code) end
    local f,err=nativeLoad(code); if f then nativeSetfenv(f,env) end; return f,err
  end
  env.game=game
  env.os={clock=function() return 100 end, time=function() return 123456 end}
  env.Color3={fromRGB=constructor('Color3')}
  env.UDim={new=constructor('UDim')}
  env.UDim2={new=constructor('UDim2'), fromOffset=constructor('Offset')}
  env.Vector3={zero=vector(0)}
  env.Enum=enum
  env.Instance={new=instance}
  env.task={delay=function(seconds, fn) record('delay',seconds); table.insert(scheduled,fn) end}
  env.print=function(...) record('print',...) end
  env.warn=function(...) record('warn',...) end
  local function exercise()
    players.PlayerAdded:Fire(other)
    heartbeat:Fire(0.2)
    players.PlayerRemoving:Fire(other)
    for _, fn in ipairs(scheduled) do fn() end
    -- Fire only the refresh button; do not close the UI before snapshotting.
    for _, value in ipairs(instances) do
      if value.props.ClassName == 'TextButton' and value.props.Text == 'Refresh Statistics' then value.props.Activated:Fire() end
    end
    heartbeat:Fire(0.2)
    for _, value in ipairs(instances) do
      local p=value.props
      if p.ClassName=='TextLabel' or p.ClassName=='TextButton' then record('ui',value.id,p.ClassName,p.Text or '') end
    end
    record('connections',#connections)
  end
  return env, exercise, trace
end
local env, exercise, trace = createEnvironment()
local program, err = nativeLoad(PROGRAM_SOURCE)
assert(program, err)
nativeSetfenv(program, env)
local ok, problem = pcall(program)
if not ok then print('PROGRAM ERROR: '..tostring(problem)); return end
local worked, why = pcall(exercise)
if not worked then print('EXERCISE ERROR: '..tostring(why)); return end
for _, line in ipairs(trace) do print(line) end
