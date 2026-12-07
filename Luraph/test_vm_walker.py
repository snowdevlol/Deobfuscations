"""Exercise convergence and bounded-walk correctness on synthetic CFGs."""
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent / 'archive147' / 'engine'))
from obfuscators.luraph_v15 import devirt as D
from luasym import Unsupported
import structure


class State:
    def __init__(self, pc):
        self.mode, self.pc, self.locs = 0, pc, ()
    def key(self, _link):
        return (0, self.pc, 0, (), (), ())


def context(walk_only):
    prog = D.Program.__new__(D.Program)
    prog.walk_seconds = None
    lifter = SimpleNamespace(walk_only=walk_only, stack_base=None, jump_regs=set(),
                             pack_killed=set(), pack_unstable=set())
    vm = SimpleNamespace(kstack_link=None, info={'external_vm':True})
    return prog, lifter, vm


class WalkerTests(unittest.TestCase):
    def test_recovered_node_does_not_count_as_a_current_error(self):
        prog, lf, vm = context(True)
        states = {i: State(i) for i in range(5)}
        calls = []
        class Stepper:
            def initial(self): return states[0]
            def step(self, state, _):
                calls.append(state.pc)
                if state.pc == 1 and calls.count(1) == 1:
                    raise Unsupported('initial unresolved constant')
                if state.pc == 3:
                    raise Unsupported('another unresolved constant')
                return D.Node([])
        def propagate(node, facts, succ, lifter):
            pc = calls[-1]
            if pc==0:
                succ.extend([(states[2], {}), (states[1], {'a':('c',1)})])
            elif pc==2:
                succ.extend([(states[4], {}), (states[1], {'a':('c',2)})])
            elif pc==1 and not getattr(node, 'error', None):
                succ.append((states[3], {}))
            return None
        with patch.object(D, 'propagate', side_effect=propagate), \
             patch.object(D, 'meet', side_effect=lambda _old,new:new), \
             patch.object(D, 'WALK_MAX_ERRORS', 1):
            _, order, restart = prog._walk(vm, lf, Stepper(), 100)
        self.assertFalse(restart)
        self.assertIn(4, calls, 'later useful work must not be stopped by a resolved old error')
        self.assertEqual(calls.count(1), 2)
        by_pc = {key[1]:node for key,node in order}
        self.assertFalse(getattr(by_pc[1], 'error', None))
        self.assertTrue(getattr(by_pc[3], 'error', None))

    def test_respecialization_that_fails_counts_toward_error_limit(self):
        prog, lf, vm = context(True)
        states = {i: State(i) for i in range(5)}
        calls = []
        class Stepper:
            def initial(self): return states[0]
            def step(self, state, _):
                calls.append(state.pc)
                if state.pc == 1 and calls.count(1) == 2:
                    raise Unsupported('newly unspecialized state')
                if state.pc == 3:
                    raise Unsupported('another unresolved constant')
                return D.Node([])
        def propagate(node, facts, succ, lifter):
            pc = calls[-1]
            if pc==0:
                succ.extend([(states[2], {}), (states[1], {'a':('c',1)})])
            elif pc==2:
                succ.extend([(states[4], {}), (states[3], {}), (states[1], {'a':('c',2)})])
            return None
        with patch.object(D, 'propagate', side_effect=propagate), \
             patch.object(D, 'meet', side_effect=lambda _old,new:new), \
             patch.object(D, 'WALK_MAX_ERRORS', 1):
            _, order, restart = prog._walk(vm, lf, Stepper(), 100)
        self.assertFalse(restart)
        self.assertNotIn(4, calls)
        self.assertTrue(lf.walk_incomplete)
        self.assertEqual(sum(bool(getattr(node,'error',None)) for _,node in order), 2)

    def test_step_budget_marks_current_state_even_if_queue_is_empty(self):
        prog, lf, vm = context(False)
        vm.info = {'external_vm':False}
        state = State(1)
        class Stepper:
            def initial(self): return state
            def step(self, state, _): return D.Node([],outcome=D.Next(state))
        tick = [0]
        def propagate(node, facts, succ, lifter):
            tick[0] += 1
            succ.append((state, {'x':('c',tick[0])}))
            return None
        with patch.object(D,'propagate',side_effect=propagate), \
             patch.object(D,'meet',side_effect=lambda _old,new:new):
            entry, order, restart = prog._walk(vm,lf,Stepper(),2)
        self.assertFalse(restart)
        self.assertTrue(lf.walk_incomplete)
        self.assertEqual(len(order),1)
        self.assertIn('budget exhausted',order[0][1].error)
        _, blocks = structure.build_cfg(entry.key(None), order, D, None)
        self.assertEqual(next(iter(blocks.values())).kind,'error')

if __name__ == '__main__': unittest.main()
