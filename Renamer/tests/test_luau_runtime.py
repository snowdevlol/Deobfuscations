"""Trusted input/output comparisons with the official Luau CLI, when configured."""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

from renamer.variable_renamer import rename_source


@unittest.skipUnless(os.environ.get('LUAU_EXECUTABLE'), 'official Luau runtime not configured')
class LuauRuntimeTests(unittest.TestCase):
    def test_renamed_luau_preserves_calls_closures_and_values(self):
        source = '''local game = {GetService = function(self, name) return {Name=name} end}
local v1 = game:GetService("Players")
local v2: number = 0
local function f(x: number, ...)
  v2 += 1
  return x, select("#", ...), ...
end
local data = {[v1.Name] = f}
local a,b,c,d,e = data[v1.Name](v2, false, nil, 9)
return v1.Name, a, b, c, d, e, v2
'''
        result = rename_source(source)
        self.assertTrue(result.validated, result.validation_errors)
        self.assertNotEqual(result.source, source)
        script = ('local function before()\n' + source + '\nend\nlocal function after()\n' +
                  result.source + '\nend\nlocal a,b=table.pack(before()),table.pack(after())\n' +
                  'assert(a.n==b.n)\nfor i=1,a.n do assert(a[i]==b[i]) end\n')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'compare.luau'
            path.write_text(script, encoding='utf-8')
            run = subprocess.run([os.environ['LUAU_EXECUTABLE'], str(path)], capture_output=True,
                                 text=True, timeout=15)
            self.assertEqual(run.returncode, 0, run.stderr or run.stdout)


if __name__ == '__main__':
    unittest.main()
