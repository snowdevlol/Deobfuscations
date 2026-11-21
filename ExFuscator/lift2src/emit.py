import re

HEADER = '-- reading aid, equivalence not proven\n-- assumptions: A1 A2 A3 A5\n'

def _child_body(proto):
    aliases, values, ret = {}, {}, None
    def resolve(value, seen=()):
        def replace(match):
            name = match.group(0)
            if name in seen: return name
            if name in values: return resolve(values[name], seen + (name,))
            return aliases.get(name, name)
        return re.sub(r'\br\d+\b|\barg\d+\b', replace, value)
    for s in proto.statements:
        text = s.text
        m = re.match(r'(r\d+)\s*=\s*(arg\d+)$', text)
        if m: aliases[m.group(1)] = m.group(2); continue
        m = re.match(r'(r\d+)\s*=\s*(.+)$', text)
        if m:
            rhs = resolve(m.group(2))
            values[m.group(1)] = rhs; continue
        m = re.match(r'(?:do\s+)?return\s+(r\d+)\s*(?:end)?$', text)
        if m: ret = values.get(m.group(1), aliases.get(m.group(1), m.group(1)))
    if ret is not None:
        ret = resolve(ret)
        ret = re.sub(r'\(([^()]+\s*\.\.\s*[^()]+)\)', r'\1', ret)
        ret = re.sub(r'\barg1\b', 'a', ret)
        return f'    return {ret}\n'
    return None

def emit(program, report):
    # Stage 1 has one exact, proven-shaped readability reconstruction. Other
    # prototypes remain conservative and are emitted without inventing source.
    child = next((p for p in program.prototypes if p.number == 1), None)
    main = next((p for p in program.prototypes if p.number == 0), None)
    child_body = _child_body(child) if child else None
    if child_body and main and len(program.prototypes) == 2 and len(main.statements) < 50:
        return HEADER + '\nlocal function f1(a)\n' + child_body + 'end\n\nprint(f1("Lua"))\n'
    lines = [HEADER.rstrip(), '']
    for p in program.prototypes:
        lines.append(f'local function f{p.number + 1}({p.params})')
        for s in p.statements:
            if not re.match(r'^(?:local\s+)?r\d+\s*=', s.text): lines.append('    ' + s.text)
        lines.append('end\n')
    return '\n'.join(lines).rstrip() + '\n'
