local __clyde_vm_type, __clyde_vm_pcall, __clyde_vm_getmetatable, __clyde_vm_rawget, __clyde_vm_floor = type, pcall, getmetatable, rawget, math.floor
local function __clyde_vm_getmm(obj, name)
  local ok, mt = __clyde_vm_pcall(__clyde_vm_getmetatable, obj)
  if ok and mt and __clyde_vm_type(mt) == "table" then return __clyde_vm_rawget(mt, name) end
  return nil
end
local function __clyde_vm_op74(a, b)
  local leftType = __clyde_vm_type(a)
  if (leftType == "string" or leftType == "number") and (__clyde_vm_type(b) == "string" or __clyde_vm_type(b) == "number") then return a .. b end
  local mm = __clyde_vm_getmm(a, "__concat") or __clyde_vm_getmm(b, "__concat")
  if mm then return mm(a, b) end
  return a .. b
end
local v14
local function v12(p0, p1, ...)
  local v0, index, limit, v4
  v0 = {}
  index = 1
  limit = p1
  while index <= limit do
    v4 = index
    local t5 = table.insert
    local t6 = v0
    local t7 = p0
    local t8 = v4
    local t9 = __clyde_vm_op74(" #", t8)
    local t10 = __clyde_vm_op74(t7, t9)
    local t11 = __clyde_vm_op74("Hello, ", t10)
    t5(t6, t11)
    index = index + 1
  end
  return table.concat(v0, " ")
end
local t13 = { vm = "register", opcodes = 57, beta = true }
v14 = t13
print(v12("world", 3))
warn(v14.vm)
return
