local log = {}
local function many(...) log[#log+1] = select('#', ...); return ... end
local function collect(...) return {n=select('#', ...), ...} end
local result=collect(many(1,nil,3,nil))
assert(result.n==4 and result[2]==nil and result[3]==3 and result[4]==nil)
return result.n, result[1], result[2], result[3], result[4], table.concat(log, ',')
