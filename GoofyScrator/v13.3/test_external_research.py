"""Opt-in static experiment on the user's external sample.

The selected VM slots/parameters are experimental sample observations, not a
production recognizer. No source/decoded strings are printed or written. A
passing experiment does not prove runtime behavior or recover Lua source.
"""
import contextlib
import io
import os
from pathlib import Path
import sys
import unittest
from collections import Counter

from codec_research import (decode_bootstrap_stream, decode_constant_bytes, decode_descriptor,
                            decode_lazy_bytes, decode_stage_transport, derive_contexts)
from inspect_v13 import (DataReader, Unsupported, decode_bootstrap_constants,
                         decode_descriptor as bootstrap_descriptor, decode_layer, inspect, inspect_vm_graph)
from bootstrap_entry import find_return_candidates
from cfg_structurer import build_graph, structure_acyclic
from stream_recognizer import recognize_stream
from vm_cache import resolve_caches
from vm_model import ExpressionModel
from vm_statements import StatementModel


@unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'external sample not provided')
class ExternalStaticExperiment(unittest.TestCase):
    def test_vm_structures_constants_and_ir_in_memory_only(self):
        text = Path(os.environ['GOOFY_V13_SAMPLE']).read_text(encoding='ascii')
        # This validates the recognized external decoder/compiler AST first.
        info = inspect(text)
        self.assertEqual(info['status'], 'inspection_only_not_deobfuscated')
        sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
        from lua_parse import parse
        from luaparser import ast, astnodes as N
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            tree = parse(text)
        nodes = list(ast.walk(tree))
        wrappers = [x for x in nodes if isinstance(x, N.Invoke) and getattr(x.func, 'id', None) == 'gsub'
                    and len(x.args) == 2 and isinstance(x.args[1], N.AnonymousFunction)]
        self.assertEqual(len(wrappers), 1)
        body = wrappers[0].args[1].body.body

        def literal(node):
            if isinstance(node, N.Concat):
                return literal(node.left) + literal(node.right)
            if not isinstance(node, N.String):
                self.fail('unsupported experimental literal')
            return node.s.decode('utf-8').encode('latin1')

        encoded, byte_map, alphabet = [literal(body[i].values[0]) for i in (1, 13, 18)]
        first_prefix = literal(next(x for x in ast.walk(body[211]) if isinstance(x, N.String)))
        seed, length, start = [x.n for x in body[166].values[0].args]
        first = DataReader(decode_layer(encoded, alphabet, byte_map, seed, length, start)).read()
        slots, strings = [], {}
        for item in first[b'B']:
            if isinstance(item, list):
                slots.extend(item)
            elif isinstance(item, bytes):
                slots.append(11882)
                strings[len(slots)] = item
            else:
                slots.append(item)

        def bootstrap_constant(slot):
            item = strings[slot]
            self.assertIn(item[0], (1, 2))
            seed, length, start = bootstrap_descriptor(item[1:], slot, byte_map, first_prefix)
            return decode_layer(encoded, alphabet, byte_map, seed, length, start)

        # The compiler signature is checked by inspect above. These are still
        # conditional candidate relationships, not proof of runtime behavior.
        opcodes = {s.targets[0].id: s.values[0].n for s in body[108:165]
                   if isinstance(s, N.LocalAssign) and len(s.targets) == 1 and len(s.values) == 1
                   and isinstance(s.targets[0], N.Name) and isinstance(s.values[0], N.Number)}
        _, first_constants = decode_bootstrap_constants(first, encoded, alphabet, byte_map, first_prefix)
        first_model = ExpressionModel(slots, first[b'M'], first[b'w'], opcodes, first_constants)
        candidates = find_return_candidates(first, first_model, verified_fused=True)
        self.assertEqual(candidates, (None, 2436, 13336, 2267))
        # A prior unknown call invalidates the first candidate; its ID is an
        # independently observed hypothesis, not proven by the entry scan.
        # Conditional only: the analyzed compiler separates ordinary registers
        # from cells, but debug/environment effects have not been ruled out.
        # This hypothesis is NOT used by the deobfuscation command.
        conditional = find_return_candidates(first, first_model, verified_fused=True,
                                             isolated_registers=True)
        self.assertEqual(conditional, (13147, 2436, 13336, 2267))
        transform = recognize_stream(first, 13147, first_model, verified_fused=True)
        self.assertEqual((transform.seed, transform.multiplier, transform.increment,
                          transform.period, transform.offset, transform.modulus,
                          transform.byte_modulus, transform.floor_divisor, transform.chunk_size),
                         (6774, 331, 212, 251, 22, 65521, 256, 256, 512))
        # These slots/parameters are observations for this external sample;
        # they are not accepted as generic VM detection in the production tool.
        prefix2, alphabet2 = bootstrap_constant(1532), bootstrap_constant(1363)
        calls = [x for x in ast.walk(body[215]) if isinstance(x, N.Call) and getattr(x.func, 'id', None) == 'W']
        self.assertEqual(len(calls), 1)
        stage_start, stage_length = [arg.n for arg in calls[0].args]
        from inspect_v13 import decode_transport
        transport = decode_transport(encoded, alphabet, stage_length, stage_start)
        stream, final_state = decode_bootstrap_stream(transport, byte_map, transform.seed)
        roots = DataReader(stream).read()
        self.assertEqual(len(roots), 2)
        self.assertEqual(inspect_vm_graph(roots[0])['prototypes'], 85)
        self.assertEqual(inspect_vm_graph(roots[1])['prototypes'], 3)
        self.assertEqual(transform.state_coefficients, ((45, 19123), (117, 5557), (235, 35001), (226, 3491)))
        words = [(final_state * mul + add) % transform.modulus for mul, add in transform.state_coefficients]
        root = roots[0]
        vm_slots, encoded_constants = [], {}
        for item in root[b'B']:
            if isinstance(item, list):
                vm_slots.extend(item)
            elif isinstance(item, bytes):
                vm_slots.append(11882)
                encoded_constants[len(vm_slots)] = item
            else:
                vm_slots.append(item)
        contexts = derive_contexts(vm_slots, root[b'M'], {11882, 7410, 5700})
        constants, kinds = {}, Counter()
        for slot, item in encoded_constants.items():
            self.assertIn(item[0], (1, 2))
            descriptor = decode_descriptor(item[1:], slot, contexts[slot], words, byte_map, prefix2)
            value = decode_stage_transport(encoded, alphabet2, descriptor['start'], descriptor['length'])
            if descriptor['mode'] == 0:
                plain = decode_constant_bytes(value, byte_map, descriptor['seed'], descriptor['codec'])
                self.assertTrue(bool(plain))
                kind = {69: 'string', 119: 'number', 133: 'boolean'}.get(plain[-1], 'nil')
                constants[slot] = (kind, plain[:-1] if kind != 'nil' else None)
                kinds[kind] += 1
            elif descriptor['mode'] == 1:
                plain = decode_lazy_bytes(value, byte_map, descriptor['seed'], [59010, 38580, 46771, 7734])
                constants[slot] = ('lazy-bytes', plain)
                kinds['lazy-bytes'] += 1
            else:
                self.fail('unsupported experimental descriptor mode')
        self.assertEqual(sum(kinds.values()), 436)
        self.assertEqual(kinds['lazy-bytes'], 1)
        model = ExpressionModel(vm_slots, root[b'M'], root[b'w'], opcodes, constants)
        statements = StatementModel(model, verified_fused=True)
        block_kinds = Counter()
        for prototype in root[b's'].values():
            for block in prototype[b'G'].values():
                block_kinds[statements.statement(block[0]).kind] += 1
        self.assertEqual(sum(block_kinds.values()), 340)
        self.assertEqual(block_kinds['fused'], 21)
        structured = 0
        graph_count = 0
        for prototype_id in root[b's']:
            try:
                build_graph(root, prototype_id, model, verified_compiler=True)
                graph_count += 1
            except Unsupported:
                pass
            try:
                structure_acyclic(root, prototype_id, model, verified_compiler=True)
                structured += 1
            except Unsupported:
                pass
        # A structural pass is not a guarantee of source-level equivalence.
        self.assertGreater(structured, 0)
        self.assertGreaterEqual(graph_count, structured)
        # Graph shape alone proves neither runtime execution nor Lua semantics.
        self.assertGreater(graph_count, structured)
        # Exercise the restricted dispatcher on individual prototypes only.
        # These flags deliberately encode unproven experiment assumptions;
        # this is NOT a linked program, a successful sample deobfuscation,
        # nor proof the proposed constants or runtime semantics are correct.
        from lua_subset import lower_subset
        lowered = 0
        for prototype_id in root[b's']:
            try:
                source = lower_subset(root, prototype_id, model,
                                      verified_compiler=True, verified_literals=True,
                                      verified_runtime=True, control_flow='dispatcher',
                                      _factory=True, _closure_ids=set())
            except Unsupported:
                continue
            lowered += 1
            with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
                ast.parse(source)
        self.assertGreater(lowered, 0)
        # Even with research-only assumptions about compiler, constants,
        # runtime, cache, and a caller-supplied environment, the complete
        # linked sample is still rejected. No program is written or run.
        from lua_program import lower_program
        with self.assertRaises(Unsupported):
            lower_program(root, model, verified_compiler=True, verified_literals=True,
                          verified_runtime=True, verified_cache=True,
                          external_environment=True, control_flow='dispatcher')
        resolved, unresolved = resolve_caches(root, model, verified_fused=True)
        self.assertEqual(len(resolved), 2)
        self.assertFalse(unresolved)


if __name__ == '__main__':
    unittest.main()
