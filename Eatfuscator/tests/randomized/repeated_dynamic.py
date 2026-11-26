# SPDX-License-Identifier: AGPL-3.0-only
"""Restricted tests for repeated dynamic-result pairs; never run artifacts."""
import branches
import mutable_cells

branches.SOURCES = [
    'local x=7; local function f() return x end; print(f()); x=9; print(f())',
    'local x=7; local function f() x=x+1; return x end; print(f()); print(f())',
    'local x=7; local function f() x=x+1; return x end; print(f()); print(f()); print(f())',
    'local x=7; local function f() x=x+1; return x end; print("a",f()); print("b",f())',
    'local x=nil; local function f() return x end; print(f()); x=false; print(f())',
    'local x=7; local function f(a) x=a; return x end; print(f(3)); print(f(5))',
    'local x=3; local function f() x=x*2; return x end; print(f()); x=5; print(f())',
    'local x=7; local function f() x=x+1; return x end; local function g() return x end; print(f()); print(g())',
    'local x=7; local function f() return x end; print(f()); x=9; print(x,f())',
    'local function f(a) return a end; print(f("hi")); print(f(nil))',
    'local function f(a) return a end; print(f()); print(f(false))',
    'local x=7; local function f() return x end; print(1,f()); x=10; print(2,f())',
]
branches.interpret = mutable_cells.interpret

if __name__ == '__main__':
    branches.main()
