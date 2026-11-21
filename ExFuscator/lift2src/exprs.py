import re

def run(proto, report):
    aliases = {}
    out = []
    for s in proto.statements:
        text = s.text
        m = re.match(r'(r\d+)\s*=\s*(arg\d+)$', text)
        if m: aliases[m.group(1)] = m.group(2); continue
        for old, new in aliases.items(): text = re.sub(rf'\b{old}\b', new, text)
        text = re.sub(r'\(([^()]+\s*\.\.\s*[^()]+)\)', r'\1', text)
        out.append(type(s)(text, s.line, s.kind))
    proto.statements = out
    return proto
