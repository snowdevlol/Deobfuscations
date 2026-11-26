local cell_1 = {[1] = 7}
local capture_2 = cell_1
local closure_3 = function()
  local v1 = capture_2[1]
  local v2 = (v1 + 1)
  capture_2[1] = v2
  local v3 = capture_2[1]
  return v3
end
local global_4 = print
global_4(closure_3())
