local cell_1 = {[1] = 7}
local capture_2 = cell_1
local closure_3 = function() local child_value_1 = capture_2[1]; local child_value_2 = (child_value_1 + 1); capture_2[1] = child_value_2; local child_value_3 = capture_2[1]; return child_value_3 end
local global_4 = print
global_4(closure_3())
return
