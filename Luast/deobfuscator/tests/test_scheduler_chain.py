"""Independent graph and synthetic numeric tests; never run input scripts."""
import random
import sys
import unittest
from dataclasses import replace
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from luastdeob.level2 import Level2Layout, StateRecord, VmInstruction, extract_level2_constants
from luastdeob.parser import parse
from luastdeob.scheduler_chain import (count_initialization_hints, dependency_chain,
                                       derive_shuffle_permutation, find_shuffle_literal_hint)

try:
    import lupa
except ImportError:
    lupa = None

ROOT = Path(__file__).resolve().parent
REFERENCE = r'''
local H = 0xffff
local function decode(a, b, word)
  local k, t = {a & H}, {(a >> 16) & H, b & H, (b >> 16) & H}
  for i = 0,20 do
    t[i+4] = (((((t[i+1] >> 7) ~ (t[i+1] << 9)) & H) + k[i+1]) & H) ~ i
    k[i+2] = (((k[i+1] << 2) ~ (k[i+1] >> 14)) & H) ~ t[i+4]
  end
  local x,y = (word >> 16) & H, word & H
  for i = 1,22 do
    x = (((((x >> 7) ~ (x << 9)) & H) + y) & H) ~ k[i]
    y = (((y << 2) ~ (y >> 14)) & H) ~ x
  end
  return (x << 16) ~ y
end
return function(left, right, words, indexes)
  local n = #words + 1
  local out = {}
  for i=1,n do out[i]=i end
  for i=1,#indexes do
    local k = indexes[i]
    local tail = n-k+1
    local swap = 1 + decode(left,right,words[k]) % tail
    out[tail],out[swap] = out[swap],out[tail]
  end
  return out
end
'''


def synthetic_layout(chain, values):
    n = len(chain)
    next_node = {chain[i]: chain[i + 1] for i in range(n - 1)}
    operations = {node: VmInstruction(2, 1, value) for node, value in zip(chain[:-1], values)}
    operations[chain[-1]] = VmInstruction(3, 1, 0)
    records, links = [], []
    for index in range(1, n + 1):
        dep = int(index in next_node)
        records.append(StateRecord(index-1, len(links), dep, 0, 0, 0, 1))
        if dep:
            links.append(next_node[index])
    return Level2Layout(tuple(records), tuple(operations[i] for i in range(1,n+1)), tuple(links), chain[-1]-1)


class SchedulerTests(unittest.TestCase):
    def test_known_fixture_chain_is_structural_not_a_source(self):
        fixture = ROOT / "fixtures" / "luast_v113_level2.obf.lua"
        dump = extract_level2_constants(parse(fixture.read_text()))
        self.assertIsNotNone(dump)
        chain = dependency_chain(dump.layout)
        self.assertEqual((len(chain), chain[0], chain[-1]), (408, 319, 205))
        self.assertEqual(len(set(chain)), 408)
        self.assertEqual([r.operation_count for r in dump.layout.records], [1] * 408)
        self.assertEqual(dump.layout.records[0].operation_start, 0)
        self.assertEqual(dump.layout.records[0].dependency_count, 1)
        self.assertEqual(count_initialization_hints(parse(fixture.read_text()), 408, 319), 1)
        self.assertEqual(count_initialization_hints(parse(fixture.read_text()), 408, 318), 0)
        hint = find_shuffle_literal_hint(parse(fixture.read_text()), 408)
        self.assertIsNotNone(hint)
        self.assertEqual((len(hint[0]), len(hint[1])), (408, 407))
        self.assertEqual((hint[0][0], hint[0][-1]), (14640, 15047))

    def test_shuffle_literal_hints_fail_closed(self):
        source = "local vals = {{9, 10, 11}}; local words = {{7, 8}}"
        self.assertEqual(find_shuffle_literal_hint(parse(source), 3), ((9,10,11), (7,8)))
        self.assertIsNone(find_shuffle_literal_hint(parse(source + '; ' + source), 3))
        self.assertIsNone(find_shuffle_literal_hint(parse(source.replace('7, 8', '7, x')), 3))
        self.assertIsNone(find_shuffle_literal_hint(parse(source), 4))
        self.assertIsNone(find_shuffle_literal_hint(parse(source), 1))

    def test_initialization_hint_does_not_prove_runtime(self):
        tree = parse("local t = table.create(4, 1); t[3] = 0; local q = {3}")
        self.assertEqual(count_initialization_hints(tree, 4, 3), 1)
        self.assertEqual(count_initialization_hints(tree, 4, 2), 0)
        tree = parse("local t = table.create(4, 1); t[3] = 0; local q = {2}")
        self.assertEqual(count_initialization_hints(tree, 4, 3), 0)

    def test_linear_graph_and_invalid_graphs(self):
        chain = (3, 1, 4, 2, 5)
        layout = synthetic_layout(chain, (1, 2, 3, 4))
        self.assertEqual(dependency_chain(layout), chain)
        self.assertIsNone(dependency_chain(replace(layout, dependency_links=(4, 4, 1, 2))))
        self.assertIsNone(dependency_chain(replace(layout, dependency_links=(4, 5, 1, 4))))
        self.assertIsNone(dependency_chain(replace(layout, dependency_links=(4, 5, 1, 6))))
        self.assertIsNone(dependency_chain(replace(layout, dependency_links=(2, 5, 1, 4))))
        rows = list(layout.records)
        rows[0] = replace(rows[0], operation_count=0)
        self.assertIsNone(dependency_chain(replace(layout, records=tuple(rows))))
        rows = list(layout.records)
        rows[2] = replace(rows[2], instruction_start=500)
        self.assertIsNone(dependency_chain(replace(layout, records=tuple(rows))))

    @unittest.skipIf(lupa is None, "lupa required for independent synthetic Lua reference")
    def test_known_key_shuffle_against_synthetic_reference(self):
        lua = lupa.LuaRuntime()
        ref = lua.execute(REFERENCE)
        rand = random.Random(98372)
        for n in (2, 3, 7, 20, 80):
            for _ in range(10):
                chain = list(range(1,n+1)); rand.shuffle(chain)
                values = list(range(1,n)); rand.shuffle(values)
                layout = synthetic_layout(chain, values)
                words = tuple(rand.getrandbits(32) for _ in range(n-1))
                left, right = rand.getrandbits(32), rand.getrandbits(32)
                expected = ref(left, right, lua.table_from(words), lua.table_from(values))
                got = derive_shuffle_permutation(layout, words, left, right)
                self.assertEqual(got, tuple(expected[i] for i in range(1,n+1)))
                self.assertEqual(set(got), set(range(1,n+1)))

    def test_known_key_shuffle_fails_closed(self):
        layout = synthetic_layout((3, 1, 4, 2, 5), (1, 2, 3, 4))
        words = (11, 12, 13, 14)
        for bad_layout, bad_words, left, right in (
            (layout, words[:-1], 1, 2), (layout, words, None, 2),
            (layout, words, 1, -1), (layout, (11,12,13,True), 1, 2),
            (replace(layout, instructions=tuple(replace(op, operand=0) for op in layout.instructions)), words, 1, 2),
            (replace(layout, terminal_instruction=0), words, 1, 2),
            (replace(layout, instructions=tuple(replace(op, value=True) for op in layout.instructions)), words, 1, 2),
            (synthetic_layout((3,1,4,2,5), (1,1,3,4)), words, 1, 2),
        ):
            with self.subTest(bad_layout=bad_layout, bad_words=bad_words), self.assertRaises(ValueError):
                derive_shuffle_permutation(bad_layout, bad_words, left, right)


if __name__ == "__main__":
    unittest.main()
