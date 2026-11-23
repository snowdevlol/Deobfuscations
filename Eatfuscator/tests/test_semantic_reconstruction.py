# SPDX-License-Identifier: AGPL-3.0-only
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import semantic_reconstruction as opt


class SemanticReconstructionTests(unittest.TestCase):
    def optimized(self, source):
        out, reason = opt.optimize(source)
        self.assertIsNone(reason, (source, reason))
        return out

    def test_string_method_and_local_receiver(self):
        source = (
            'local value = acquire()\nlocal method = value["upper"]\n'
            "local result = method(value)\nprint(result)\n"
        )
        out = self.optimized(source)
        self.assertEqual(
            out,
            "local value = acquire()\nlocal result = value:upper()\nprint(result)\n",
        )
        # Global lookup can change during __index; this case must not become a method.
        source = 'local method = value["upper"]\nlocal result = method(value)\nprint(result)\n'
        self.assertNotIn(":upper()", self.optimized(source))

    def test_method_is_not_fused_across_barriers_or_different_receiver(self):
        for source in (
            'local x = acquire()\nlocal y = acquire()\nlocal m = x["upper"]\nlocal r = m(y)\nprint(r)\n',
            'local x = acquire()\nlocal m = x["upper"]\nbarrier()\nlocal r = m(x)\nprint(r)\n',
            'local x = acquire()\nlocal m = x["upper"]\nlocal r = m(x)\nprint(m, r)\n',
            'local x = acquire()\nlocal m = x["end"]\nlocal r = m(x)\nprint(r)\n',
        ):
            with self.subTest(source=source):
                out = self.optimized(source)
                self.assertNotIn(":upper()", out)
                self.assertNotIn(":end()", out)

    def test_constant_propagation_and_folding_byte_strings(self):
        out = self.optimized('local x = "a\\0009"\nlocal y = "b"\nprint(#x, x .. y)\n')
        self.assertEqual(out, 'print(3, "a\\0009b")\n')

    def test_integer_folding_and_unknown_arithmetic_preserves_metamethods(self):
        out = self.optimized(
            "local x = 3\nprint((x + 2) * 4, object + 0, 1073741823 + 1)\n"
        )
        self.assertEqual(out, "print(20, (object + 0), (1073741823 + 1))\n")
        self.assertEqual(
            self.optimized("local x = 1 - 2\nprint(-x)\n"), "print((-(-1)))\n"
        )

    def test_expression_simplification_preserves_call_parentheses(self):
        out = self.optimized('print(not false, (("x")), (get()))\n')
        self.assertEqual(out, 'print(true, "x", (get()))\n')

    def test_dead_code_removes_only_inert_values(self):
        out = self.optimized(
            'local unused = "x"\nlocal side = get()\nlocal indexed = x["a"]\nreturn\n'
        )
        self.assertNotIn("unused", out)
        self.assertIn("local side = get()", out)
        self.assertIn("local indexed = x.a", out)
        self.assertNotIn("return", out)

    def test_temporary_renaming_avoids_all_existing_names(self):
        out = self.optimized("local value_9 = make()\nprint(tmp_1, value_9)\n")
        self.assertEqual(out, "local tmp_2 = make()\nprint(tmp_1, tmp_2)\n")
        self.assertIn(
            "local meaning = make()",
            self.optimized("local meaning = make()\nprint(meaning)\n"),
        )

    def test_call_reconstruction_preserves_one_result_and_global_order(self):
        out = self.optimized("local f = print\nlocal result = get()\nf(result)\n")
        self.assertEqual(out, "local f = print\nf((get()))\n")
        out = self.optimized("local result = get()\nprint(result)\n")
        self.assertEqual(out, "local result = get()\nprint(result)\n")

    def test_table_access_valid_identifiers_only(self):
        out = self.optimized(
            'print(obj["field"], obj["end"], obj["has space"], obj["goto"])\n'
        )
        self.assertEqual(
            out, 'print(obj.field, obj["end"], obj["has space"], obj["goto"])\n'
        )

    def test_parenthesized_statement_cannot_chain_to_previous_call(self):
        source = 'record("before")\nlocal method = ("abc")["upper"]\nmethod("abc")\nrecord("after")\n'
        self.assertEqual(
            self.optimized(source),
            'record("before");\n("abc"):upper()\nrecord("after")\n',
        )

    def test_return_cleanup_only_empty_trailing_return(self):
        self.assertEqual(self.optimized("f()\nreturn\n"), "f()\n")
        self.assertEqual(self.optimized("return f()\n"), "return f()\n")
        self.assertEqual(self.optimized("return (f())\n"), "return (f())\n")

    def test_unsupported_code_and_comments_are_preserved_exactly(self):
        for source in (
            "if x then print(x) end\n",
            'local x: string = "a"\nprint(x)\n',
            "local x = 1 / 2\nprint(x)\n",
            'local x="z" -- comment\nprint(x)\n',
            "local x=1\nlocal x=2\nprint(x)\n",
            "local x = ...\nprint(x)\n",
            'local x="\\x61"\nprint(x)\n',
            'local x="\\300"\nprint(x)\n',
            "local x=[=[long string]=]\nprint(x)\n",
            "print(not 0x10)\n",
        ):
            with self.subTest(source=source):
                out, reason = opt.optimize(source)
                self.assertIsNotNone(reason)
                self.assertEqual(out, source)

    def test_cli_integration_and_opt_in(self):
        base = [
            sys.executable,
            str(ROOT / "inner_image.py"),
            str(ROOT / "samples/sample_escapes.lua"),
            "--seed",
            "2363405184",
            "--layout",
            "1,2,3,0",
        ]
        p = subprocess.run(
            base + ["--source", "--optimize"],
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertIn('print(4, "abcd")', p.stdout)
        self.assertIn('("inner"):upper()', p.stdout)
        self.assertEqual(
            p.stdout,
            (
                ROOT / "samples/analysis/sample_escapes.optimized.source-candidate.txt"
            ).read_text(),
        )
        self.assertIn("not the original or proven equivalent", p.stderr)
        p = subprocess.run(base + ["--optimize"], capture_output=True, text=True)
        self.assertNotEqual(p.returncode, 0)
        self.assertIn("--optimize requires --source", p.stderr)
        self.assertEqual(p.stdout, "")

    @unittest.skipUnless(
        any(os.environ.get(key) for key in ("LUA51", "LUA54", "LUAU")),
        "set LUA51, LUA54 or LUAU to a trusted interpreter",
    )
    def test_only_fixed_synthetic_programs_have_same_observations(self):
        # Controlled handwritten fixtures only: never run a supplied artifact,
        # extracted loader, or other untrusted Lua.
        prelude = """
local finish = print
local log = {}
function record(...) local v = { ... }; log[#log+1] = select('#', ...) .. ':' .. tostring(v[1]) end
function acquire() return setmetatable({}, {__index = function(t,k)
 log[#log+1] = 'lookup:' .. k
 return function(self) log[#log+1] = 'call'; print = function(x) log[#log+1] = 'new:' .. x end; return 'ok', 'extra' end
end}) end
print = function(x) log[#log+1] = 'old:' .. x end
function none() end
arith = setmetatable({}, {__add = function(a, b) log[#log+1] = 'add'; return 7 end})
local later = {label = 'later'}
value = setmetatable({label = 'first'}, {__index = function(t, k)
    value = later
    log[#log+1] = 'global-lookup:' .. k
    return function(self) return self.label end
end})
"""
        cases = [
            'local value = acquire()\nlocal method = value["upper"]\nlocal result = method(value)\nprint(result)\n',
            'local f = record\nlocal method = ("abc")["byte"]\nlocal result = method("abc", 1, 3)\nf(result)\n',
            'local unused = "irrelevant"\nlocal value_4 = "a\\0009"\nrecord(#value_4, value_4 .. "b")\n',
            'local v = acquire()\nlocal index = v["upper"]\nrecord("done")\n',
            'local method = value["upper"]\nlocal result = method(value)\nrecord(result)\n',
            "local f = record\nlocal result = none()\nf(result)\n",
            "local x = 3\nrecord((x + 2) * 4)\nrecord(arith + 0)\n",
            "local x = 1 - 2\nrecord(-x)\n",
            'record("before")\nlocal method = ("abc")["upper"]\nmethod("abc")\nrecord("after")\n',
        ]
        for version in ("LUA51", "LUA54", "LUAU"):
            if not os.environ.get(version):
                continue
            for source in cases:
                with self.subTest(version=version, source=source):
                    out = self.optimized(source)

                    def run(text):
                        with tempfile.TemporaryDirectory() as tmp:
                            path = Path(tmp) / "synthetic.lua"
                            path.write_text(
                                prelude + text + '\nfinish(table.concat(log, "|"))\n'
                            )
                            p = subprocess.run(
                                [os.environ[version], str(path)],
                                text=True,
                                capture_output=True,
                                check=True,
                                timeout=10,
                            )
                            return p.stdout

                    self.assertEqual(run(source), run(out))


if __name__ == "__main__":
    unittest.main()
