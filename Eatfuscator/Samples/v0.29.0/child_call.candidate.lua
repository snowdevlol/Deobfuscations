local closure_1 = function(arg1, arg2)
  local v1 = (arg1)(arg2)
  return v1
end
local closure_2 = function(arg1)
  return arg1
end
local value_3 = 7
local global_4 = print
global_4(closure_1(closure_2, value_3))
