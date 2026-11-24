local t={x=8}; function t:add(n) self.x=self.x+n; return self.x end; print("method",t:add(4),t:add(-2))
