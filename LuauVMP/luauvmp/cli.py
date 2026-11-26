"""Static MoonVeil entry point. Input and output Lua are never executed."""
import argparse
import io
import json
import os
import sys
from . import prelude, container, devirt, decompile
from .analyse import analyse


def diagnostics(proto, spec):
    """Count unmapped instructions across the entire parsed prototype tree.

    This is not a completeness or equivalence check: mapped handlers may still
    be incorrect, and auxiliary words are not independent instructions.
    """
    pending = [proto]
    total = unmapped = unresolved_decryptions = 0
    while pending:
        p = pending.pop()
        pending.extend(p['protos'])
        for ins in p['code']:
            if ins is None:
                continue
            total += 1
            name = spec.name(ins['op'])
            if not name:
                unmapped += 1
            elif name in ('DECSTR', 'DECIMPORT') and not ins.get('meta'):
                unresolved_decryptions += 1
    return {'instructions': total, 'unmapped': unmapped,
            'unresolved_decryptions': unresolved_decryptions}


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command',choices=['deobf'])
    parser.add_argument('input')
    parser.add_argument('-o','--output',required=True)
    args=parser.parse_args(argv)
    with io.open(args.input,encoding='utf-8',errors='surrogateescape') as source:
        spec,report,norm=analyse(source.read())
    missing=spec.validate()
    if missing:
        sys.stderr.write('incomplete VM spec:\n  - ' + '\n  - '.join(missing) + '\n')
    if len(spec.opinfo) != 256 or not spec.const_types:
        raise SystemExit('unsupported bytecode reader; incomplete VM specification')
    payload=prelude.find_payload(norm)
    if not payload:
        raise SystemExit('no base64 payload found')
    data=container.unpack(payload,prelude.payload_pipeline(norm,payload) or ['base64','lzss'])
    proto,used=container.parse(data,spec)
    if used != len(data):
        sys.stderr.write('warning: not all payload bytes were consumed\n')
    devirt.apply_mutations(proto,spec.mutation_rules())
    # An unknown key prefix is not evidence for an empty prefix. Leaving the
    # pseudo-operations unresolved is safer than inventing plaintext.
    if 'per-string key prefix' not in report.unknown:
        devirt.decrypt_strings(proto,set(spec.ops_named('DECSTR')),set(spec.ops_named('DECIMPORT')),spec.str_prefix,spec.dec_offset)
    stats=diagnostics(proto,spec)
    output=decompile.decompile(proto,spec)
    stats['unhandled_comments']=sum(1 for line in output.splitlines() if line.lstrip().startswith('-- unhandled '))
    filename=args.output+'.deobf.lua'
    os.makedirs(os.path.dirname(os.path.abspath(filename)),exist_ok=True)
    with io.open(filename,'w',encoding='utf-8',errors='replace',newline='\n') as dest:
        dest.write(output)
    with io.open(args.output+'.diagnostics.json','w',encoding='utf-8') as dest:
        json.dump(stats,dest)
    return 0
