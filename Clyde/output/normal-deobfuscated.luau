local function __clyde_vm_getmm(obj, name)
  local ok, mt = pcall(getmetatable, obj)
  if ok and mt and type(mt) == "table" then return rawget(mt, name) end
  return nil
end
local function __clyde_vm_op68(a, b)
  if type(a) == "number" and type(b) == "number" then return a + b end
  local mm = __clyde_vm_getmm(a, "__add") or __clyde_vm_getmm(b, "__add")
  if mm then return mm(a, b) end
  return a + b
end
local function __clyde_vm_op74(a, b)
  local leftType = type(a)
  if (leftType == "string" or leftType == "number") and (type(b) == "string" or type(b) == "number") then return a .. b end
  local mm = __clyde_vm_getmm(a, "__concat") or __clyde_vm_getmm(b, "__concat")
  if mm then return mm(a, b) end
  return a .. b
end
local v17
local function v15(p0, p1, ...)
  local v0, v1, v2, v4
  v0 = {}
  v1 = 1
  v2 = p1
  while v1 <= v2 do
    v4 = v1
    local t5 = table.insert
    local t6 = v0
    local t7 = p0
    local t8 = v4
    local t9 = __clyde_vm_op74(" #", t8)
    local t10 = __clyde_vm_op74(t7, t9)
    local t11 = __clyde_vm_op74("Hello, ", t10)
    t5(t6, t11)
    local t12 = v1
    local t13 = 1
    local t14 = __clyde_vm_op68(t12, t13)
    v1 = t14
  end
  return table.concat(v0, " ")
end
local t16 = { vm = "register", opcodes = 57, beta = true }
v17 = t16
print(v15("world", 3))
warn(v17.vm)
return
