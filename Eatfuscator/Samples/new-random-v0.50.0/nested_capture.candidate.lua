local closure_1 = function(arg1)
  local v1 = {[1] = arg1}
  local v2 = v1
  local v3 = function()
    local v1_1 = v2
    local v1_2 = function()
      local v2_1 = v1_1[1]
      return v2_1
    end
    return v1_2
  end
  return v3
end
local result_2 = closure_1("arena")
local result_3 = result_2()
local global_4 = print
global_4(result_3())
