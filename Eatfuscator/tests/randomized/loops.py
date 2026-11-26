# SPDX-License-Identifier: AGPL-3.0-only
"""Numeric loop fixtures using the synthetic branch-test AST oracle."""
import branches

branches.SOURCES = [
    'for i=1,4 do print(i) end',
    'for i=4,1,-1 do print(i) end',
    'for i=1,5,2 do print(i) end',
    'for i=5,1,-2 do print(i) end',
    'for i=1,1 do print(i) end',
    'for i=3,1 do print(i) end',
    'for i=1,3,-1 do print(i) end',
    'for i=-2,2 do print(i) end',
    'for i=0,0 do print(i) end',
    'for i=1,3 do print(i) print(i) end',
    'for i=1,2 do for j=2,3 do print(i,j) end end',
    'print("before") for i=1,2 do print(i) end print("after")',
]

if __name__ == '__main__':
    branches.main()
