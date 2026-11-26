local value_1 = 7
local capture_2 = value_1
local closure_3 = function() return capture_2 end
local global_4 = print
global_4(closure_3())
return
