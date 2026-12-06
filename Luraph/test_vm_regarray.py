"""General regressions for symbolic register-array access."""
import sys
import platform
import subprocess
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / 'archive147' / 'engine'))
from obfuscators.luraph_v15 import devirt as D
from luasym import Bin, Const, Index, Reg, RegFile, Unsupported
from ir import Assign


def lifter():
    # Exercise the symbolic register handler without running a VM or uploaded Lua.
    obj = D.ProtoLifter.__new__(D.ProtoLifter)
    obj.reg_arrays = set()
    obj.packs = {}
    obj.pack_copies = {}
    obj.pack_read = set()
    obj.pack_killed = set()
    obj.jvals = {}
    obj.jump_regs = set()
    obj.stack_base = None
    obj.instruction_facts = {4: ('c', 9), 7: ('c', 11)}
    obj.out = []
    return obj


class RegisterArrays(unittest.TestCase):
    def test_symbolic_store_and_read_share_array_in_both_addition_orders(self):
        for reverse in (False, True):
            with self.subTest(reverse=reverse):
                p = lifter()
                key = Bin('Add', Reg(2), Const(6)) if reverse else Bin('Add', Const(6), Reg(2))
                p.newindex(RegFile(), key, 42, None)
                self.assertEqual(p.instruction_facts, {})
                self.assertEqual(p.reg_arrays, {6})
                self.assertEqual(len(p.out), 1)
                statement = p.out[0]
                self.assertIsInstance(statement, Assign)
                self.assertIsInstance(statement.target, Index)
                self.assertEqual(statement.target.obj, Reg(D.REG_ARRAY + 6))
                self.assertEqual(statement.target.key, Reg(2))
                self.assertEqual(statement.value.v, 42)
                read = p.index(RegFile(), key, None)
                self.assertEqual(read.obj, statement.target.obj)
                self.assertEqual(read.key, statement.target.key)

    @unittest.skipUnless(sys.platform == 'linux' and platform.machine() in ('x86_64', 'amd64') and
                         (Path(__file__).resolve().parent / 'archive147/runtime/luau').is_file(),
                         'bundled Linux Luau required')
    def test_emitted_array_store_read_on_trusted_fixture(self):
        from ir import fmt_expr, fmt_stmt
        p = lifter()
        key = Bin('Add', Const(6), Reg(2))
        p.newindex(RegFile(), key, 42, None)
        read = p.index(RegFile(), key, None)
        code = ('local r1000006 = {}\nlocal r2 = 3\n' + fmt_stmt(p.out[0]) +
                '\nprint(' + fmt_expr(read) + ')\n')
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / 'fixture.luau'
            file.write_text(code)
            result = subprocess.run([str(Path(__file__).resolve().parent / 'archive147/runtime/luau'), str(file)],
                                    capture_output=True, text=True, timeout=5)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), '42')

    def test_unsupported_index_is_not_mistaken_for_a_register_array(self):
        p = lifter()
        with self.assertRaisesRegex(Unsupported, 'symbolic register store'):
            p.newindex(RegFile(), Reg(2), 42, None)
        self.assertEqual(p.instruction_facts, {4: ('c', 9), 7: ('c', 11)})
        self.assertFalse(p.out)
        self.assertFalse(p.reg_arrays)

    def test_concrete_store_invalidates_only_affected_fact(self):
        p = lifter()
        p.newindex(RegFile(), 4, 42, None)
        self.assertEqual(p.instruction_facts, {7: ('c', 11)})
        self.assertEqual(p.out[0].target, Reg(4))

class ConcreteTableKeys(unittest.TestCase):
    def test_infinite_keys_remain_distinct_and_integer_floats_normalize(self):
        from luasym import LTable
        table = LTable()
        table.set(float('inf'), 42)
        table.set(float('-inf'), 7)
        table.set(3.0, 11)
        self.assertEqual(table.get(float('inf')), 42)
        self.assertEqual(table.get(float('-inf')), 7)
        self.assertEqual(table.get(3), 11)

    def test_nan_key_fails_closed_instead_of_raising_python_value_error(self):
        from luasym import LTable
        table = LTable()
        for operation in (lambda:table.get(float('nan')), lambda:table.set(float('nan'), 1)):
            with self.assertRaisesRegex(Unsupported, 'NaN table key'):
                operation()

if __name__ == '__main__':
    unittest.main()
