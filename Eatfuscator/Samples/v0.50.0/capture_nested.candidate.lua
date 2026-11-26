local value_1 = 7
local capture_2 = value_1
local closure_3 = function()
  local v1 = capture_2
  local v2 = function()
    return v1
  end
  return v2
end
local global_4 = print
local result_5 = closure_3()
global_4(result_5())
