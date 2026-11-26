# SPDX-License-Identifier: AGPL-3.0-only
"""Synthetic capture-free single-return closure smoke tests, no Lua execution."""
import branches

branches.SOURCES = [
    'local function f(x) return x end; print(f(3))',
    'local function f(x) return x end; print(f("hello"))',
    'local function f(x) return x end; print(f(false))',
    'local function f(x) return x end; print(f(nil))',
    'local function f(x) return x end; print(f())',
    'local function f(x) return x end; print(f(1,2,3))',
    'local function f(x,y) return y end; print(f(1,2))',
    'local function f(x,y) return y end; print(f(1))',
    'local function f() return 42 end; print(f())',
    'local function f() return "hello" end; print(f())',
    'local function f() return false end; print(f())',
    'local function f() return nil end; print(f())',
]

if __name__ == '__main__':
    branches.main()
