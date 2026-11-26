import unittest
from unittest.mock import patch

from luauvmp.analyse import _const_dispatch_byte_chain


class Linear:
    state = 's'
    def __init__(self):
        self.blocks = {
            1: ['tag=read("B",data,pos);s=2'],
            2: ['decoded,s=xor(tag,42),3 continue'],
            3: ['tag=decoded', 'if tag==0 then', '  s=4 continue', 'else', '  s=5 continue', 'end'],
            4: ['s=9'],
            5: ['s=9'],
        }
    def text(self, state):
        return '\n'.join(self.blocks.get(state, []))


class ReaderDispatchTests(unittest.TestCase):
    def test_finds_proven_byte_chain(self):
        with patch('luauvmp.analyse._classify_consts', return_value={0: 'string', 1: 'nil'}):
            self.assertEqual(_const_dispatch_byte_chain(Linear(), 42), ('tag', 3))

    def test_rejects_wrong_key_or_unclassified_string(self):
        with patch('luauvmp.analyse._classify_consts', return_value={0: 'string', 1: 'nil'}):
            self.assertEqual(_const_dispatch_byte_chain(Linear(), 43), (None, None))
        with patch('luauvmp.analyse._classify_consts', return_value={0: 'nil'}):
            self.assertEqual(_const_dispatch_byte_chain(Linear(), 42), (None, None))

    def test_rejects_ambiguous_predecessor(self):
        lin = Linear()
        lin.blocks[6] = ['s=3']
        with patch('luauvmp.analyse._classify_consts', return_value={0: 'string', 1: 'nil'}):
            self.assertEqual(_const_dispatch_byte_chain(lin, 42), (None, None))

    def test_rejects_extra_predecessor_successor(self):
        lin = Linear()
        lin.blocks[2] = ['if flag then', 's=3 continue', 'else', 's=4 continue', 'end', 'decoded=xor(tag,42)']
        with patch('luauvmp.analyse._classify_consts', return_value={0: 'string', 1: 'nil'}):
            self.assertEqual(_const_dispatch_byte_chain(lin, 42), (None, None))


if __name__ == '__main__':
    unittest.main()
