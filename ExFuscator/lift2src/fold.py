import re

def run(proto, report):
    # Fold only literal integer comparisons and remove the known false branch.
    out, constants = [], {}
    for stmt in proto.statements:
        text = stmt.text
        m = re.match(r"(r\d+)\s*=\s*(-?\d+)\s*/\s*(-?\d+)$", text)
        if m and int(m.group(3)) != 0 and int(m.group(2)) % int(m.group(3)) == 0:
            constants[m.group(1)] = int(m.group(2)) // int(m.group(3)); out.append(stmt); continue
        m = re.match(r"if\s+(r\d+)\s*([<>]=?|==|~=)\s*(r\d+)\s+then\s+goto\s+(pc_\d+)\s+end", text)
        if m and m.group(1) in constants and m.group(3) in constants:
            lhs, rhs = constants[m.group(1)], constants[m.group(3)]
            ok = {">": lhs > rhs, ">=": lhs >= rhs, "<": lhs < rhs, "<=": lhs <= rhs, "==": lhs == rhs, "~=": lhs != rhs}[m.group(2)]
            if not ok: report["folded_conditions"] = report.get("folded_conditions", 0) + 1; continue
        out.append(stmt)
    proto.statements = out
    return proto
