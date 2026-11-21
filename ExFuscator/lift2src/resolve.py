import re

def run(proto, report, assumptions):
    out = []
    for s in proto.statements:
        text = s.text
        text = re.sub(r'\bUNRESOLVED_ENV\.([A-Za-z_][A-Za-z0-9_]*)', r'\1', text)
        if text != s.text: report['environment_resolved'] = report.get('environment_resolved', 0) + 1
        # A packed call is simplified only for the explicit single-argument
        # closure pattern handled by exprs; unknown arity remains untouched.
        out.append(type(s)(text, s.line, s.kind))
    proto.statements = out
    return proto
