"""Static regressions for readable IR; no samples or emitted Lua are executed."""
import re
import unittest

from deobf import Unsupported
from lua_parse import parse
from readable import Compiler, Model, Table, Symbol, LocalClosure, Frame, finish_models, parse_block
from readable_cleanup import cleanup
from flow import may_write_registers


class StubOracle:
    base = {b'getfenv': None}
    native_by_code = {'pairs': lambda *args: None, 'error': lambda *args: None}

    def abstract_environment(self):
        return Table({}, environment=True)


def compile_loop(body, tail='do return r[5] end', prelude='r[5]=0'):
    instructions = {
        1: parse_block(prelude + ';local f,s,c=pairs(data);r[0]=f;r[1]=s;r[2]=c'),
        2: parse_block('local v=pack_values(r[0](r[1],r[2]));r[3]=v[1];r[4]=v[2];if v[1]==nil then pc=5 else r[2]=v[1] end'),
        3: parse_block(body),
        4: parse_block('pc=2'),
        5: parse_block(tail),
    }
    models = finish_models({1: Model(1, 0, instructions)})
    return cleanup(Compiler(models, StubOracle(), (1, 2, 3, 4)).compile())


class LoopTests(unittest.TestCase):
    def test_count_is_carried_through_iterator_and_zero_iterations(self):
        for body in ('r[5]=r[5]+1', 'write_register(r,open,5,r[5]+1)',
                     'if r[4] then r[5]=r[5]+1 end'):
            with self.subTest(body=body):
                output = compile_loop(body)
                parse(output)  # syntax only; never load or execute emitted source
                name = re.search(r'local (loop_value_\d+) = 0', output).group(1)
                self.assertRegex(output, rf'{name} = \({name} \+ 1\)')
                self.assertIn('return ' + name, output)
                self.assertIn(' in pairs(data) do', output)
                self.assertNotIn('return 0', output)

    def test_later_overwrite_keeps_loop_evaluation(self):
        output = compile_loop('r[5]=r[5]+1', 'r[5]=7;do return r[5] end')
        self.assertIn('return 7', output)
        self.assertIn('loop_value', output)

    def test_writes_under_conditional_are_may_writes(self):
        block = parse_block('if x then write_register(r,open,5,1) else r[6]=2 end')
        self.assertEqual(may_write_registers(block), {5, 6})

    def test_multiple_carried_values_and_nested_capture(self):
        output = compile_loop('r[5]=r[5]+r[4];r[6]=r[6]+1',
                              'do return r[5],r[6] end', prelude='r[5]=0;r[6]=0')
        self.assertEqual(len(re.findall(r'local loop_value_\d+ = 0', output)), 2)
        self.assertRegex(output, r'return loop_value_\d+, loop_value_\d+')
        with self.assertRaisesRegex(Unsupported, 'captured register'):
            compile_loop('local cell=capture_register(r,open,5);write_register(r,open,5,r[5]+1)')

    def test_iterator_register_needed_after_exit_is_rejected(self):
        with self.assertRaisesRegex(Unsupported, 'Iterator values used after loop'):
            compile_loop('r[5]=r[5]+1', tail='do return r[3] end')

    def test_iterator_header_effects_are_rejected(self):
        model=finish_models({1:Model(1,0,{
            1:parse_block('local f,s,c=pairs(data);r[0]=f;r[1]=s;r[2]=c'),
            2:parse_block('log();local v=pack_values(r[0](r[1],r[2]));r[3]=v[1];if v[1]==nil then pc=4 else r[2]=v[1] end'),
            3:parse_block('pc=2'),4:parse_block('do return nil end')})})
        with self.assertRaisesRegex(Unsupported, 'preceding effects'):
            Compiler(model,StubOracle(),(1,2,3,4)).compile()

    def test_captured_loop_mutations_are_rejected_not_lost(self):
        with self.assertRaisesRegex(Unsupported, 'captured register'):
            compile_loop('write_register(r,open,5,r[5]+1)',
                         prelude='r[5]=0;local captured=capture_register(r,open,5)')


class ControlFlowTests(unittest.TestCase):
    def test_nil_guard_and_error_are_not_silently_discarded(self):
        models=finish_models({1:Model(1,0,{1:parse_block('if item==nil then error(reason) end'),
                                       2:parse_block('do return item end')})})
        output=Compiler(models,StubOracle(),(1,2,3,4)).compile()
        self.assertIn('error(reason)', output)
        self.assertIn('item', output)

    def test_nil_phi_does_not_drop_alternative_closure(self):
        from luaparser import astnodes as N
        models=finish_models({1:Model(1,0,{1:parse_block('do return end')})})
        compiler=Compiler(models,StubOracle(),(1,2,3,4))
        compiler.frame=Frame(models[1],{})
        # A closure and a symbol are distinct alternatives regardless of shape.
        closure=LocalClosure(N.AnonymousFunction([], parse('return 17').body), {})
        left=Symbol('value'); test=Symbol('(value == nil)', 'boolean', '==', (left,None))
        yes_lines=[];no_lines=[]
        result=compiler.phi(test,closure,left,yes_lines,no_lines)
        self.assertNotEqual(result.code, left.code)
        self.assertTrue(yes_lines and no_lines)
        self.assertIn('function(', yes_lines[0])

    def test_symbolic_short_circuit_calls_remain_conditional(self):
        for expr in ('flag and effect()', 'flag or effect()', 'flag and (value + 1)', 'flag and object.key'):
            models=finish_models({1:Model(1,0,{1:parse_block('do return '+expr+' end')})})
            with self.subTest(expr=expr):
                output=Compiler(models,StubOracle(),(1,2,3,4)).compile()
                parse(output)
                self.assertIn('local short_',output)

    def test_conditional_register_read_is_preserved(self):
        model=finish_models({1:Model(1,0,{1:parse_block('r[3]=value'),
            2:parse_block('r[0]=flag and (r[3]+1)'),3:parse_block('do return r[0] end')})})
        output=Compiler(model,StubOracle(),(1,2,3,4)).compile()
        parse(output)
        self.assertIn('value',output)
        self.assertIn(' and ',output)

    def test_unsafe_short_circuit_stays_unresolved(self):
        for expr in ('flag and write_register(r,open,0,1)', 'flag and effect(inner())'):
            models=finish_models({1:Model(1,0,{1:parse_block('do return '+expr+' end')})})
            with self.subTest(expr=expr), self.assertRaisesRegex(Unsupported, 'short.circuit'):
                Compiler(models,StubOracle(),(1,2,3,4)).compile()


class CleanupTests(unittest.TestCase):
    def test_identifier_fields_only_are_shortened(self):
        source = 'local t={["Name"]=1,["end"]=2,["bad-name"]=3}; t["Name"]=t["end"]; return t'
        output = cleanup(source)
        parse(output)
        self.assertIn('Name = 1', output)
        self.assertIn('t.Name = t["end"]', output)
        self.assertIn('["bad-name"]', output)
        self.assertIn('["end"]', output)

    def test_unused_result_keeps_external_call(self):
        output = cleanup('local value = print("hello"); return 1')
        self.assertIn('print("hello")', output)
        self.assertNotIn('local value', output)

    def test_unused_expressions_preserve_short_circuit_and_index_effects(self):
        source = 'local a = condition and effect(); local b = object.value; local c = 2; return 1'
        output = cleanup(source)
        self.assertIn('condition and effect()', output)
        self.assertIn('object.value', output)
        self.assertNotIn('local c', output)

    def test_pcall_return_and_empty_if_still_evaluate_their_expressions(self):
        source = 'local ok=pcall(function() return object.value end); if object.other then end; return ok'
        output = cleanup(source)
        self.assertIn('return object.value', output)
        self.assertIn('if object.other then', output)

    def test_unread_local_with_assignments_never_becomes_global(self):
        source='local value_56; if flag then value_56=16 else value_56=15 end; return 1'
        output=cleanup(source)
        parse(output)
        self.assertNotIn('value_56', output)
        self.assertIn('flag', output)

    def test_live_or_effectful_phi_assignments_keep_local_scope(self):
        for source in ('local value_56; if flag then value_56=16 end; return value_56',
                       'local value_56; if flag then value_56=effect() end; return 1',
                       'value_56=0; local value_56; if flag then value_56=16 end; return 1',
                       'local value_56; if flag then value_56=16 end; local function f(value_56) return value_56 end; return f'):
            with self.subTest(source=source):
                output=cleanup(source)
                self.assertIn('local value_56', output)

    def test_shadowed_global_assignment_is_not_discarded(self):
        output = cleanup('do local x = 1 end; x = effect(); return x')
        self.assertIn('x = effect()', output)

    def test_complex_method_receiver_is_not_evaluated_fewer_times(self):
        output = cleanup('factory().method(factory())')
        self.assertEqual(output.count('factory()'), 2)
        self.assertNotIn(':method(', output)


if __name__ == '__main__':
    unittest.main()
