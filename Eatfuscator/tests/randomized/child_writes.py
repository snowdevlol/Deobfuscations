# SPDX-License-Identifier: AGPL-3.0-only
"""Small child-written cell tests; never execute protected artifacts."""
import branches
import mutable_cells

branches.SOURCES = [
    'local x=7; local function f() x=x+1; return x end; print(f())',
    'local x=7; local function f() x=x+1; return x end; print(f(),f(),f())',
    'local x=7; local function f() x=x-2; return x end; print(f(),f())',
    'local x=3; local function f() x=x*2; return x end; print(f(),f())',
    'local x=7; local function f(a) x=a; return x end; print(f(9),f(5))',
    'local x=7; local function f(a) x=a; return x end; print(f(nil),f(false))',
    'local x=7; local function f() local old=x; x=9; return old end; print(f(),f())',
    'local x=7; local function f() x=x+1; return x end; local function g() return x end; print(f(),g())',
    'local x=7; local function f() x=x+1; return x end; x=20; print(f())',
    'local x=7; local function f() x=9; x=11; return x end; print(f())',
    'local x=7; local function f(a) x=x+a; return x end; print(f(2),f(3))',
    'local x=7; local function f() x=nil; return x end; print(f())',
]
branches.interpret = mutable_cells.interpret

if __name__ == '__main__':
    branches.main()
