# SPDX-License-Identifier: AGPL-3.0-only
"""Restricted fixed-result child-call tests; never execute protected artifacts."""
import branches
import mutable_cells

branches.SOURCES = [
    'local function apply(f,x) local y=f(x); return y end; local function id(x) return x end; print(apply(id,7))',
    'local function apply(f,x) local y=f(x); return y end; local function inc(x) return x+1 end; print(apply(inc,7))',
    'local function apply(f,x) f(x); return x end; print(apply(print,7))',
    'local p=print; local function f(x) p(x); return x end; print(f(9))',
    'local function apply(f,x) f(x); local y=f(x); return y end; local function inc(x) return x+1 end; print(apply(inc,4))',
    'local function apply(f) local y=f(); return y end; local function f() return nil end; print(apply(f))',
    'local function apply(f,x) local y=f(x); return y end; local function f(x) return x end; print(apply(f,false))',
    'local function apply(f,x) local y=f(x); return y end; local function f(x) return x end; print(apply(f,nil))',
    'local function apply(f,x,y) local z=f(x,y); return z end; local function f(x,y) return y end; print(apply(f,2,8))',
    'local function apply(f,x) local y=f(x); return y end; local function f(x) return x*2 end; print(apply(f,5))',
    'local p=print; local function f(x) p(x); p(x); return x end; print(f("ok"))',
    'local function apply(f,x) local y=f(x); return y end; local function f(x) return x-2 end; print(apply(f,7))',
]
branches.interpret = mutable_cells.interpret

if __name__ == '__main__':
    branches.main()
