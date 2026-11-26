local closure_1 = function(argument_1, argument_2) local child_value_1 = (argument_1)(argument_2); return child_value_1 end
local closure_2 = function(argument_1) return argument_1 end
local value_3 = 7
local global_4 = print
global_4(closure_1(closure_2, value_3))
return
