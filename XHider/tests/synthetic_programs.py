"""Build tiny test images for an observed XHider VM; not an obfuscator.

Uses the public AGPL fixture's wrapper and a deliberately small, manually
specified instruction subset. Does not run the wrapper or generated Lua.
The original source of the wrapper is unknown; this only supplies an oracle
for the synthetic payload, not a full source for the surrounding wrapper.
"""
import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / 'tests/fixtures/direct_basic_b1.lua'
PAYLOAD = re.compile(rb'\[(=*)\[XHD:(.*?)\]\1\]', re.S)


def uint(value, size):
    if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value < 1 << (size * 8):
        raise ValueError('integer out of range')
    return value.to_bytes(size, 'little')


def make_program(statements, template=None):
    """Return wrapper bytes and expected Lua for print(string) or print(a+b).

    This is an independently encoded VM test payload, not official XHider
    encryption. Inputs are deliberately limited to printable ASCII and u32.
    """
    if not 1 <= len(statements) <= 100:
        raise ValueError('one to 100 statements required')
    constants = []
    instructions = []
    expected = []

    def constant(value):
        if isinstance(value, str):
            raw = value.encode('ascii')
            if len(raw) > 256 or any(byte < 32 or byte > 126 for byte in raw):
                raise ValueError('only short printable ASCII strings are supported')
            data = b'\0' + uint(len(raw), 4) + raw
        else:
            data = b'\1' + uint(value, 4)
        constants.append(data)
        return len(constants)

    def instruction(opcode, operand=0):
        instructions.append(bytes((opcode,)) + uint(operand, 3))

    print_constant = constant('print')
    for statement in statements:
        instruction(0xf3, print_constant)  # push global print
        instruction(0x48)  # argument frame
        if len(statement) == 2 and statement[0] == 'text':
            value = statement[1]
            index = constant(value)
            instruction(0xb7, index)
            # Expected literal uses the same escaping semantics, not VM code.
            escaped = value.replace('\\', '\\\\').replace('"', '\\"')
            expected.append(f'print("{escaped}")')
        elif len(statement) == 3 and statement[0] == 'sum':
            a, b = statement[1:]
            instruction(0xb7, constant(a))
            instruction(0xb7, constant(b))
            instruction(0xb4)  # add
            expected.append(f'print(({a}) + ({b}))')
        else:
            raise ValueError('unsupported statement')
        for opcode in (0x7f, 0x36, 0x73, 0x95):
            instruction(opcode)  # package arguments, restore frame, call, reset
    instruction(0xa7)  # return

    offsets = []
    offset = 0
    for item in constants:
        offsets.append(offset)
        offset += len(item)
    image = (uint(1, 3) + uint(1, 3) + uint(len(constants), 3) +
             b''.join(uint(i, 4) for i in offsets) + uint(len(instructions), 3) +
             b''.join(instructions) + b''.join(constants))
    template = TEMPLATE.read_bytes() if template is None else template
    matches = list(PAYLOAD.finditer(template))
    if len(matches) != 1:
        raise ValueError('expected exactly one template payload')
    match = matches[0]
    encoded = base64.a85encode(image)
    if b']' + match.group(1) + b']' in encoded:
        raise ValueError('ASCII85 payload conflicts with Lua long-string delimiter')
    wrapper = template[:match.start(2)] + encoded + template[match.end(2):]
    return wrapper, '\n'.join(expected) + '\n'


CASES = {
    'greeting': [('text', 'Hello from synthetic XHider test!')],
    'arithmetic': [('sum', 17, 25), ('text', 'second statement')],
    'strings': [('text', 'Quotes: "hello" and path: C:\\test'), ('sum', 0, 4294967295)],
    'link': [('text', 'https://example.invalid/library.lua?version=2&mode=test')],
}


def write_samples(directory):
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    for name, statements in CASES.items():
        protected, source = make_program(statements)
        (directory / (name + '.synthetic.lua')).write_bytes(protected)
        (directory / (name + '.expected.lua')).write_text(source, encoding='utf-8')


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', help='output directory for synthetic samples')
    write_samples(parser.parse_args().directory)
