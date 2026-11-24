local function producer() print('producer'); return 1,nil,3 end
local function sink(...) print('sink', select('#', ...), ...); return 'ok' end
return sink(producer())
