"""Static MoonVeil entry point. Input and output Lua are never executed."""
import argparse
import io
import os
import sys
from . import prelude, container, devirt, decompile
from .analyse import analyse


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
    payload=prelude.find_payload(norm)
    if not payload:
        raise SystemExit('no base64 payload found')
    data=container.unpack(payload,prelude.payload_pipeline(norm,payload) or ['base64','lzss'])
    proto,used=container.parse(data,spec)
    if used != len(data):
        sys.stderr.write('warning: not all payload bytes were consumed\n')
    devirt.apply_mutations(proto,spec.mutation_rules())
    devirt.decrypt_strings(proto,set(spec.ops_named('DECSTR')),set(spec.ops_named('DECIMPORT')),spec.str_prefix,spec.dec_offset)
    output=decompile.decompile(proto,spec)
    filename=args.output+'.deobf.lua'
    os.makedirs(os.path.dirname(os.path.abspath(filename)),exist_ok=True)
    with io.open(filename,'w',encoding='utf-8',newline='\n') as dest:
        dest.write(output)
    return 0
