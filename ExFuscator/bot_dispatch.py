#!/usr/bin/env python3
"""Route ExFuscator inputs statically; never execute submitted Lua."""
from pathlib import Path
import sys

from cleanup import validate_partial_lift
from exfuscator import Unsupported, _cli_budget, MAX_INPUT


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    if not args:
        raise SystemExit('unsupported format: missing input')
    source = Path(args[0])
    try:
        if source.stat().st_size > MAX_INPUT:
            raise Unsupported('input size limit')
        text = source.read_text(encoding='utf8')
        with _cli_budget():
            validate_partial_lift(text)
    except (Unsupported, UnicodeError):
        print('EXF_INPUT=vm', flush=True)
        from decompile import main as decompile_main
        decompile_main(args)
    else:
        print('EXF_INPUT=partial', flush=True)
        from cleanup import main as cleanup_main
        # The standalone cleanup command keeps legacy opt-in transformations;
        # bot partial lifts must retain unknown handlers, globals and captures.
        cleanup_main(args + ['--no-decoy', '--no-resolve', '--no-upvalues', '--no-barrier', '--no-entry', '--no-deadcode'])
        print('CLEANUP_STATUS=applied', flush=True)


if __name__ == '__main__':
    main()
