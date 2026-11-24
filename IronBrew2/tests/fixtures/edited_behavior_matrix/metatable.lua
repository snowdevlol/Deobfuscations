local t=setmetatable({}, {__index=function(_,k) return "key:"..k end}); print("meta",t.missing)
