"""Compare generated sample outputs with their originals in isolated Lua mocks."""
import argparse
import json
from pathlib import Path
from test_deobf import execute,MOCK
from lua_parse import parse
from deobf import walk
from luaparser import astnodes as N

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('folder',type=Path)
args=parser.parse_args()
records=[]
for output in sorted(args.folder.glob('*.deobfuscated.lua')):
    stem=output.name.removesuffix('.deobfuscated.lua')
    source=next(p for suffix in ('.lua','.txt') if (p:=output.with_name(stem+suffix)).exists())
    original=source.read_text(encoding='utf-8-sig'); recovered=output.read_text(encoding='utf-8')
    tree=parse(recovered)
    find=next((c for c in walk(tree,N.Call) if isinstance(c.func,N.Index)
               and isinstance(c.func.value,N.Name) and c.func.value.id=='string'
               and isinstance(c.func.idx,N.Name) and c.func.idx.id=='find'
               and len(c.args)>1 and isinstance(c.args[1],N.String)),None)
    marker=find.args[1].s.decode() if find else ''
    cases=[('normal',MOCK,'stack traceback:'),('no-trace',MOCK,''),
           ('clock-low',MOCK+'\nenv.tick=function()return 0 end',''),
           ('clock-high',MOCK+'\nenv.tick=function()return 1000000 end',''),
           ('missing-platform','',''),
           ('camera-error',MOCK+"\nenv.workspace.CurrentCamera.CFrame.Inverse=function()error('camera failure')end",''),
           ('guard',MOCK+"\nenv.debug.info=function()return 17 end",marker+':17\n')]
    checks=[]
    for label,mock,trace in cases:
        a=execute(original,mock,trace,with_arity=True)
        b=execute(recovered,mock,trace,with_arity=True)
        equal=a==b
        checks.append({'case':label,'matches':equal})
        if not equal:print(source.name,label,'MISMATCH',repr(a)[:1200],repr(b)[:1200],flush=True)
    passed=all(x['matches'] for x in checks)
    report=json.loads(output.with_suffix('.report.json').read_text())
    records.append({'input':source.name,'output':output.name,'verified':passed,
                    'checks':checks,'analysis_seconds':report.get('analysis_seconds',report['elapsed_seconds']),
                    'output_lines':report['output_lines']})
    print(source.name,'PASS' if passed else 'FAIL',flush=True)
if not records:parser.error('No generated .deobfuscated.lua outputs found.')
args.folder.parent.joinpath('sample-verification.json').write_text(json.dumps(records,indent=2),encoding='utf-8')
raise SystemExit(0 if all(r['verified'] for r in records) else 1)
