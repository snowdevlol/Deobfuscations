import re

def run(proto, report):
    reads = set()
    for s in proto.statements:
        reads.update(re.findall(r'\br\d+\b', s.text.split('=', 1)[-1]))
        if re.match(r'^(?:do\s+)?return\b', s.text):
            reads.update(re.findall(r'\br\d+\b', s.text))
    kept = []
    for s in proto.statements:
        m = re.match(r'(r\d+)\s*=\s*(.+)$', s.text)
        if m and m.group(1) not in reads and not re.search(r'\b(?:UNRESOLVED|function|table)\b|[.(\[]', m.group(2)):
            report['dead_register_stores'] = report.get('dead_register_stores', 0) + 1; continue
        kept.append(s)
    proto.statements = kept
    return proto
