"""Unit tests for the decompiler overhaul: input detection, output validation,
and numeric-for loop recovery.

Run from the rbx.lol directory:
    python3 -m unittest test_overhaul -v
"""

import unittest

from detect import classify_input
from validate import validate_output
from lift import Func, Printer, Ctx, pass_fornum, pass_declare
from structure import Var


def _counter_loop(v, guard, inc_expr, body=()):
    """Build the canonical lifted while form for a counter-driven loop."""
    stmts = list(body)
    stmts.append(('s', ('asg', [('var', v)], inc_expr)))
    return ('while', guard, stmts)


class DetectTests(unittest.TestCase):
    def test_empty_input_is_fatal(self):
        r = classify_input('')
        self.assertEqual(r['kind'], 'empty')
        self.assertTrue(r['fatal'])
        self.assertTrue(r['evidence'])

    def test_whitespace_input_is_fatal(self):
        r = classify_input('   \n\t  ')
        self.assertEqual(r['kind'], 'empty')
        self.assertTrue(r['fatal'])

    def test_binary_input_is_fatal(self):
        r = classify_input('abc\x00def\x01\x02')
        self.assertEqual(r['kind'], 'binary')
        self.assertTrue(r['fatal'])
        self.assertTrue(any('NUL' in e for e in r['evidence']))

    def test_lua_source_detected_as_hint(self):
        src = 'local x = 1\nfunction f() end\nif x then return nil end\n'
        r = classify_input(src)
        self.assertEqual(r['kind'], 'lua_source')
        self.assertFalse(r['fatal'])
        self.assertGreater(r['confidence'], 0.5)

    def test_unknown_input_is_not_fatal(self):
        r = classify_input('zzz qqq')
        self.assertEqual(r['kind'], 'unknown')
        self.assertFalse(r['fatal'])


class ValidateTests(unittest.TestCase):
    def test_valid_output_has_no_issues(self):
        self.assertEqual(validate_output('local x = 1\nprint(x)\n'), [])

    def test_syntax_error_reported(self):
        issues = validate_output('local x = \nprint(x)\n')
        self.assertTrue(any('not valid Lua/Luau syntax' in i for i in issues))

    def test_unresolved_variable_marker(self):
        issues = validate_output('print(?v)\n')
        self.assertTrue(any('?v' in i for i in issues))

    def test_unresolved_upvalue_marker(self):
        issues = validate_output('print(up0)\n')
        self.assertTrue(any('upvalue' in i for i in issues))

    def test_identifiers_containing_markers_not_flagged(self):
        self.assertEqual(validate_output('local support0 = 1\nprint(support0)\n'), [])


class FornumTests(unittest.TestCase):
    def setUp(self):
        self.v = Var(('r', 0, 1))

    def _body(self, *stmts):
        return list(stmts)

    def _print_call(self, v):
        return ('s', ('expr', ('call', ('g', 'print'), [('var', v)])))

    def test_basic_recovery(self):
        init = ('local', [self.v], [('k', 1)])
        loop = _counter_loop(self.v, ('cmp', '<=', ('var', self.v), ('k', 10)),
                             ('bin', '+', ('var', self.v), ('k', 1)), self._body(self._print_call(self.v)))
        out = pass_fornum([init, loop])
        self.assertEqual(len(out), 1)
        n = out[0]
        self.assertEqual(n[0], 'fornum')
        self.assertIs(n[1], self.v)
        self.assertEqual(n[2], ('k', 1))
        self.assertEqual(n[3], ('k', 10))
        self.assertEqual(n[4], ('k', 1))
        self.assertEqual(len(n[5]), 1)

    def test_negated_guard_recovery(self):
        init = ('local', [self.v], [('k', 1)])
        guard = ('un', 'not', ('cmp', '>', ('var', self.v), ('k', 10)))
        loop = _counter_loop(self.v, guard, ('bin', '+', ('var', self.v), ('k', 1)), self._body(self._print_call(self.v)))
        out = pass_fornum([init, loop])
        self.assertEqual(out[0][0], 'fornum')
        self.assertEqual(out[0][4], ('k', 1))

    def test_decreasing_loop_recovery(self):
        init = ('local', [self.v], [('k', 10)])
        loop = _counter_loop(self.v, ('cmp', '>=', ('var', self.v), ('k', 1)),
                             ('bin', '-', ('var', self.v), ('k', 2)), self._body(self._print_call(self.v)))
        out = pass_fornum([init, loop])
        self.assertEqual(out[0][0], 'fornum')
        self.assertEqual(out[0][2], ('k', 10))
        self.assertEqual(out[0][4], ('k', -2))

    def test_non_const_step_rejected(self):
        w = Var(('r', 0, 2))
        init = ('local', [self.v], [('k', 1)])
        loop = _counter_loop(self.v, ('cmp', '<=', ('var', self.v), ('k', 10)),
                             ('bin', '+', ('var', self.v), ('var', w)), self._body(self._print_call(self.v)))
        out = pass_fornum([init, loop])
        self.assertEqual([n[0] for n in out], ['local', 'while'])

    def test_assignment_init_rejected(self):
        init = ('s', ('asg', [('var', self.v)], ('k', 1)))
        loop = _counter_loop(self.v, ('cmp', '<=', ('var', self.v), ('k', 10)),
                             ('bin', '+', ('var', self.v), ('k', 1)), self._body(self._print_call(self.v)))
        out = pass_fornum([init, loop])
        self.assertEqual([n[0] for n in out], ['s', 'while'])

    def test_extra_counter_write_rejected(self):
        init = ('local', [self.v], [('k', 1)])
        extra = ('s', ('asg', [('var', self.v)], ('k', 5)))
        loop = _counter_loop(self.v, ('cmp', '<=', ('var', self.v), ('k', 10)),
                             ('bin', '+', ('var', self.v), ('k', 1)), self._body(extra, self._print_call(self.v)))
        out = pass_fornum([init, loop])
        self.assertEqual([n[0] for n in out], ['local', 'while'])

    def test_continue_rejected(self):
        init = ('local', [self.v], [('k', 1)])
        loop = _counter_loop(self.v, ('cmp', '<=', ('var', self.v), ('k', 10)),
                             ('bin', '+', ('var', self.v), ('k', 1)), self._body(self._print_call(self.v), ('continue',)))
        out = pass_fornum([init, loop])
        self.assertEqual([n[0] for n in out], ['local', 'while'])

    def test_closure_capture_rejected(self):
        child = Func(1)
        child.body = [('s', ('expr', ('call', ('var', self.v), [])))]
        init = ('local', [self.v], [('k', 1)])
        capture = ('s', ('local', [Var(('r', 0, 3))], [('func', child, [])]))
        loop = _counter_loop(self.v, ('cmp', '<=', ('var', self.v), ('k', 10)),
                             ('bin', '+', ('var', self.v), ('k', 1)), self._body(capture, self._print_call(self.v)))
        out = pass_fornum([init, loop])
        self.assertEqual([n[0] for n in out], ['local', 'while'])

    def test_use_after_loop_rejected(self):
        init = ('local', [self.v], [('k', 1)])
        loop = _counter_loop(self.v, ('cmp', '<=', ('var', self.v), ('k', 10)),
                             ('bin', '+', ('var', self.v), ('k', 1)), self._body(self._print_call(self.v)))
        after = ('s', ('expr', ('call', ('g', 'print'), [('var', self.v)])))
        out = pass_fornum([init, loop, after])
        self.assertEqual([n[0] for n in out], ['local', 'while', 's'])

    def test_wrong_guard_direction_rejected(self):
        init = ('local', [self.v], [('k', 1)])
        loop = _counter_loop(self.v, ('cmp', '<=', ('var', self.v), ('k', 10)),
                             ('bin', '-', ('var', self.v), ('k', 1)), self._body(self._print_call(self.v)))
        out = pass_fornum([init, loop])
        self.assertEqual([n[0] for n in out], ['local', 'while'])

    def test_printing_default_step(self):
        self.v.name = 'i'
        f = Func(0)
        node = ('fornum', self.v, ('k', 1), ('k', 10), ('k', 1), [self._print_call(self.v)])
        text = Printer().block([node], Ctx(f, 0))
        self.assertIn('for i = 1, 10 do', text)
        self.assertIn('end', text)

    def test_printing_explicit_step(self):
        self.v.name = 'i'
        f = Func(0)
        node = ('fornum', self.v, ('k', 1), ('k', 10), ('k', 2), [self._print_call(self.v)])
        text = Printer().block([node], Ctx(f, 0))
        self.assertIn('for i = 1, 10, 2 do', text)

    def test_pass_declare_does_not_shadow_fornum_var(self):
        self.v.name = None
        f = Func(0)
        f.params = []
        f.upvars = []
        node = ('fornum', self.v, ('k', 1), ('k', 10), ('k', 1), [self._print_call(self.v)])
        f.body = [node]
        pass_declare(f)
        locals_ = [n for n in f.body if n[0] == 'local']
        declared = [v for n in locals_ for v in n[1]]
        self.assertNotIn(self.v, declared)


if __name__ == '__main__':
    unittest.main()
