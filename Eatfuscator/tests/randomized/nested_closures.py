# SPDX-License-Identifier: AGPL-3.0-only
"""Synthetic nested-closure cases; protected artifacts are never executed."""
import branches
import mutable_cells

branches.SOURCES = [
    'local function outer(x) return function(y) return x end end; local f=outer(3); print(f(4))',
    'local function outer(x) return function() return x end end; local f=outer("hello"); print(f())',
    'local function outer(x) return function() return x end end; local f=outer(nil); print(f())',
    'local function outer(x) return function() return x end end; local f=outer(false); print(f())',
    'local x=7; local function outer() return function() return x end end; local f=outer(); print(f())',
    'local x=7; local function outer() return function() x=x+1; return x end end; local f=outer(); print(f(),f())',
    'local function outer(x) return function() x=x+1; return x end end; local f=outer(7); print(f(),f())',
    'local function outer(x) return function() return x end end; local a=outer(3); local b=outer(9); print(a(),b())',
    'local function outer(x) return function(y) return y end end; local f=outer(3); print(f(5))',
    'local x=7; local function outer() return function() return x end end; local f=outer(); x=9; print(f())',
    'local function outer(x) return function() return function() return x end end end; local f=outer(11); local g=f(); print(g())',
    'local function outer(x) return function(y) return x+y end end; local f=outer(5); print(f(4))',
]
branches.interpret = mutable_cells.interpret

if __name__ == '__main__':
    branches.main()
