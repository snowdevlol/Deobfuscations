"""Output validation for the decompiler pipeline.

Runs after code generation and before the result is written. It never edits
the output; it only reports problems so the caller can warn or fail strictly:

  1. Syntax validity, checked with the project's own Lua/Luau parser
     (luaparse.parse). A parse error is reported verbatim.
  2. Printer fallback markers: '?v' (an unnamed variable the printer could not
     resolve) and 'up<N>' (an unresolved upvalue reference). Both indicate
     partial reconstruction and must never pass silently.
"""

import re

_MARKER_PATTERNS = (
    (re.compile(r'(?<![\w.])\?v(?![\w])'), 'unresolved variable printed as ?v'),
    (re.compile(r'(?<![\w.])up\d+(?![\w])'), 'unresolved upvalue reference (up<N>)'),
)


def validate_output(source):
    """Validate generated Lua/Luau source. Returns a list of issue strings.

    An empty list means every check passed. The function never modifies
    the input and never raises for validation findings.
    """
    issues = []
    if not isinstance(source, str):
        return ['output is not text (got %s)' % type(source).__name__]
    try:
        import luaparse
    except ImportError:
        issues.append('syntax check unavailable: luaparse module not found')
    else:
        try:
            luaparse.parse(source)
        except luaparse.LuaSyntaxError as exc:
            issues.append('generated output is not valid Lua/Luau syntax: %s' % exc)
        except Exception as exc:
            issues.append('syntax check failed unexpectedly (%s: %s)' % (type(exc).__name__, exc))
    for pattern, label in _MARKER_PATTERNS:
        matches = pattern.findall(source)
        if matches:
            issues.append('%s (%d occurrence(s))' % (label, len(matches)))
    return issues
