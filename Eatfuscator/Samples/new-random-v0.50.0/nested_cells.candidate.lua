local closure_1 = function(arg1)
  local v1 = {[1] = arg1}
  local v2 = v1
  local v3 = function()
    local v1_1 = v2[1]
    local v1_2 = (v1_1 + 1)
    v2[1] = v1_2
    local v1_3 = v2[1]
    return v1_3
  end
  return v3
end
local result_2 = closure_1(10)
local result_3 = closure_1(20)
local global_4 = print
local result_5 = result_2()
local result_6 = result_3()
global_4(result_5, result_6, result_2())
