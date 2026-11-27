# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
import base64
import hashlib
import json
import os
from pathlib import Path
import random
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import inspect_eat as outer
import inner_image as inner
import image_structure as structure
import constant_cipher
import forge
import struct
import word_fields
import seed_profile
import candidate_flow
import loader_profile


class RefusalLocationCliTests(unittest.TestCase):
    def test_strict_source_failure_reports_bounded_position(self):
        sample = ROOT / 'samples' / 'sample_aliasing.lua'
        manifest = json.loads((ROOT / 'samples' / 'manifest.json').read_text())
        seed = next(row['seed'] for row in manifest['samples'] if row['file'] == 'sample_aliasing.lua')
        result = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(sample), '--source',
                                 '--seed', str(seed), '--layout', '1,2,3,0'],
                                cwd=ROOT, capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 1)
        # The reason may change as support grows; the contract is that the
        # refusal names a bounded location so it can be acted on.
        self.assertRegex(result.stderr, r'Eatfuscator analysis stopped at prototype \d+, candidate position \d+\.')
        self.assertEqual(result.stdout, '')


class InnerImageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((ROOT / 'samples/manifest.json').read_text())

    def test_all_upstream_images_and_prototype_oracles(self):
        for row in self.manifest['samples']:
            with self.subTest(sample=row['file']):
                loader, _ = outer.extract((ROOT / 'samples' / row['file']).read_bytes())
                image, info = inner.extract_image(loader)
                self.assertEqual(hashlib.sha256(image).hexdigest(), row['image_sha256'])
                self.assertEqual(len(image), row['image_bytes'])
                self.assertEqual(info['classification'], 'unverified-sealed-vm-image')
                vals = inner.constants(loader)
                report = structure.inspect_structure(image, info['header_permutation_code'], info['tag_permutation_code'],
                                                     constant_keys=(vals[12], vals[25], vals[27]))
                self.assertEqual(len(report['prototypes']), len(row['prototypes']))
                for actual, expected in zip(report['prototypes'], row['prototypes']):
                    for key in ('parameters', 'vararg', 'upvalues', 'children', 'instruction_words', 'forge_token_count'):
                        self.assertEqual(actual[key], expected[key], (row['file'], actual['index'], key))
                    self.assertEqual([[k['kind'], k['stored_bytes']] for k in actual['constants']], expected['constant_kinds_sizes'])
                    self.assertEqual([k.get('candidate_base64') for k in actual['constants']], expected['constant_candidates_base64'])

    def test_chunk_tampering_and_ambiguous_banks_fail(self):
        loader, _ = outer.extract((ROOT / 'samples/sample_escapes.lua').read_bytes())
        for match in re.finditer(rb'\{\[', loader):
            try:
                entries, order = inner.bank_at(loader, match.start())
                break
            except inner.InvalidImage:
                continue
        else:
            self.fail('bank not found')
        blob = entries[order[0]][0]
        pos = loader.index(blob, match.start())
        bad = bytearray(loader)
        bad[pos] = inner.STORAGE[(inner.STORAGE.index(bad[pos]) + 1) % 64]
        with self.assertRaises(inner.InvalidImage):
            inner.extract_image(bytes(bad))
        # A second plausible bank of matching shape is ambiguous, not guessed.
        # Find the matching bank end using the next known data-block declaration.
        next_local = loader.find(b';local ', match.start())
        self.assertGreater(next_local, match.start())
        duplicate = loader[match.start():next_local]
        with self.assertRaises(inner.InvalidImage):
            inner.extract_image(loader + b' ' + duplicate)

    def test_rejects_bad_layer_and_numeric_expression(self):
        for data in [b'(0x1*0x2)', b'(0x1+os.execute())', b'-1', b'0xFFFFFFFFFFFFFFFF']:
            with self.subTest(data=data), self.assertRaises(inner.InvalidImage):
                parser = inner.Literals(data, 0)
                parser.integer()
                if parser.pos != len(data):
                    raise inner.InvalidImage('trailing expression')
        with self.assertRaises(inner.InvalidImage):
            inner.peel(bytes(12), (1, 1, 1, 0, 2, 1))
        with self.assertRaises(inner.InvalidImage):
            inner.unpack(b'ab?', 1)

    def test_bounded_structure_rejects_corruption(self):
        loader, _ = outer.extract((ROOT / 'samples/sample_controlflow.lua').read_bytes())
        image, info = inner.extract_image(loader)
        h, t = info['header_permutation_code'], info['tag_permutation_code']
        report = structure.inspect_structure(image, h, t)
        for bad_h, bad_t in [(5040, t), (h, 120), (-1, t)]:
            with self.assertRaises(inner.InvalidImage):
                structure.inspect_structure(image, bad_h, bad_t)
        rng = random.Random(6547)
        for cut in [0, 1, 2, len(image)-1] + [rng.randrange(len(image)) for _ in range(80)]:
            with self.subTest(cut=cut), self.assertRaises(inner.InvalidImage):
                structure.inspect_structure(image[:cut], h, t)
        token_count_offset = report['prototypes'][0]['forge_offset'] + 4
        bad = bytearray(image)
        bad[token_count_offset:token_count_offset+4] = (0xffffffff).to_bytes(4, 'little')
        with self.assertRaises(inner.InvalidImage):
            structure.inspect_structure(bytes(bad), h, t)
        with self.assertRaises(inner.InvalidImage):
            structure.inspect_structure(image + b'\0', h, t)

    def test_cli_extracts_image_and_never_overwrites_input_on_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'input.lua'
            path.write_bytes((ROOT / 'samples/sample_escapes.lua').read_bytes())
            out = Path(tmp) / 'image.bin'
            p = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(path), '-o', str(out), '--constants'], capture_output=True)
            self.assertEqual(p.returncode, 0, p.stderr)
            report = json.loads(p.stdout)['structure']
            self.assertEqual(report['prototype_count'], 4)
            candidates = [base64.b64decode(c['candidate_base64']) for p in report['prototypes'] for c in p['constants'] if 'candidate_base64' in c]
            self.assertIn(b'abcd', candidates)
            self.assertIn(b'tail', candidates)
            expected = out.read_bytes()
            path.write_bytes(b'not a supported sample')
            p = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(path), '-o', str(out)], capture_output=True)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(out.read_bytes(), expected)
            before = path.read_bytes()
            p = subprocess.run([sys.executable, str(ROOT / 'inner_image.py'), str(path), '-o', str(path)], capture_output=True)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(path.read_bytes(), before)

    @unittest.skipUnless(os.environ.get('EAT_UPSTREAM'), 'set EAT_UPSTREAM to the pinned upstream checkout')
    def test_constant_cipher_against_upstream_randomized_oracle(self):
        upstream = Path(os.environ['EAT_UPSTREAM']).resolve()
        revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, self.manifest['upstream_commit'])
        rng = random.Random(394738)
        cases = []
        for _ in range(150):
            keys = [rng.randrange(2**32), rng.randrange(2**32), rng.randrange(2**24)]
            pi, ci = rng.randrange(1, 500), rng.randrange(1, 1000)
            value = rng.randbytes(rng.randrange(0, 200))
            cases.append({'keys': keys, 'pi': pi, 'ci': ci, 'data': base64.b64encode(value).decode('ascii')})
        js = """const fs=require('fs'),path=require('path');
const {encryptBytes}=require(path.join(process.argv[1],'src/Vm/Image/cipher'));
const cases=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(c=>{
 const [k1,k2,salt]=c.keys;
 return Buffer.from(encryptBytes([...Buffer.from(c.data,'base64')],{k1,k2,salt},c.pi,c.ci)).toString('base64');
})));"""
        p = subprocess.run(['node', '-e', js, str(upstream)], input=json.dumps(cases), text=True, capture_output=True, check=True, timeout=30)
        ciphertexts = json.loads(p.stdout)
        for case, ciphertext in zip(cases, ciphertexts):
            box = constant_cipher.sbox(*case['keys'])
            got = constant_cipher.decrypt(base64.b64decode(ciphertext), box, case['pi'], case['ci'])
            self.assertEqual(got, base64.b64decode(case['data']))

    @unittest.skipUnless(os.environ.get('EAT_UPSTREAM'), 'set EAT_UPSTREAM to the pinned upstream checkout')
    def test_fresh_generator_images_match_byte_for_byte(self):
        upstream = Path(os.environ['EAT_UPSTREAM']).resolve()
        revision = subprocess.check_output(['git', '-C', str(upstream), 'rev-parse', 'HEAD'], text=True).strip()
        self.assertEqual(revision, self.manifest['upstream_commit'])
        js = '''const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=process.argv[1],out=process.argv[2];
const {obfuscate}=require(path.join(root,'src/Core/obfuscate'));
const C=require(path.join(root,'src/Vm/Image/cipher'));
const F=require(path.join(root,'src/Vm/Image/feistel'));
const {createKeyring}=require(path.join(root,'src/Core/rng'));
const {createForgeMap}=require(path.join(root,'src/Vm/Image/stackvm'));
const {getLayout}=require(path.join(root,'src/Vm/Image/opcodes'));
function hash(words) {const buf=Buffer.alloc(words.length*4); words.forEach((w,i)=>buf.writeUInt32LE(w>>>0,i*4)); return crypto.createHash('sha256').update(buf).digest('hex');}
const settings=[{}, {watermark:false}, {target:'portable'}, {flatten:false}, {bloat:1024}];
for(const seed of [0,1,3,5,42,99,2026,4294967295]) {
 for(let i=0;i<settings.length;i++) {
  const name=seed+'-'+i; process.env.EAT_DUMP_IMAGE=path.join(out,name+'.img');
  process.env.EAT_DUMP_BC=path.join(out,name+'.bc.json');
  const source='local function f(a) return function(b) return a+b end end; return f(9)(23)';
  const artifact=obfuscate(source,{seed,compileGuard:false,...settings[i]});
  fs.writeFileSync(path.join(out,name+'.lua'),artifact);
  const dump=JSON.parse(fs.readFileSync(process.env.EAT_DUMP_BC)), proto=dump.proto;
  const layoutObj=getLayout(), layout=['op','a','b','c'].map(k=>Math.log2(layoutObj[k])/8), pre=[], listings=[];
  const byOp=Object.fromEntries(Object.entries(dump.opmap).map(([name,num])=>[num,name]));
  function before(p){pre[p.i]=hash(p.code);listings[p.i]=p.code.map((word,j)=>{
   const v=layout.map(n=>Math.floor(word/2**(n*8))%256),[op,a,b,c]=v;
   return {position:j+1,word:(word>>>0).toString(16).padStart(8,'0'),opcode:op,
     candidate_name:byOp[op]||null,a,b,c,combined_signed_d:b+c*256-32768};
  });for(const child of p.child)before(child);} before(proto);
  const ring=createKeyring(seed), keys={k1:ring.k1,k2:ring.k2,salt:ring.b.word()%16777216};
  C.cipherCode(proto,keys);
  const sch=F.schedule(C.buildBox(keys),F.DOMAIN_CODE,0,0), result=[];
  function visit(p){const pi=p.i+1;let chain=C.chainSeed(sch.iv,pi);
   const masked=p.code.map((word,j)=>{let v=F.mod(F.decryptWord(F.mod(word-chain,F.P32),sch)-F.counterAt(j+1,pi),F.P32);chain=C.chainStep(chain,v);return v;});
   result[p.i]={sealed:hash(p.code),masked:hash(masked)}; for(const child of p.child)visit(child);
  } visit(proto);
  // Independent normal-continuation reference from the pinned VM dispatch.
  const skip=new Set(['TEST','TESTSET','EQ','NE','LT','LE','GT','GE']);
  const jump=new Set(['JMP','TFORPREP']); const branch=new Set(['FORPREP','FORLOOP','TFORLOOP']);
  const terminal=new Set(['RETURN','TAILCALL']);
  const flows=listings.map(code=>code.map((ins,i)=>{
   const pc=i+1,name=ins.candidate_name,edges=[];
   const edge=(target,kind)=>edges.push({target,kind,in_range:target>=1&&target<=code.length});
   let status='normal-continuation';
   if(name==null)status='unknown-opcode';
   else if(terminal.has(name))status='terminal';
   else if(jump.has(name))edge(pc+1+ins.combined_signed_d,'branch');
   else if(branch.has(name)){edge(pc+1,'fallthrough');edge(pc+1+ins.combined_signed_d,'branch');}
   else if(skip.has(name)){edge(pc+1,'fallthrough');edge(pc+2,'skip');}
   else if(name==='LOADBOOL'&&ins.c!==0)edge(pc+2,'skip');
   else edge(pc+1,'fallthrough');
   return {position:pc,status,successors:edges};
  }));
  fs.writeFileSync(path.join(out,name+'.oracle.json'),JSON.stringify({map:createForgeMap(seed),result,layout,pre,opcodeMap:dump.opmap,listings,flows}));
 }
}'''
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(['node', '-e', js, str(upstream), tmp], check=True, timeout=180)
            files = list(Path(tmp).glob('*.lua'))
            self.assertEqual(len(files), 40)
            for artifact in files:
                with self.subTest(build=artifact.name):
                    loader, _ = outer.extract(artifact.read_bytes())
                    actual, info = inner.extract_image(loader)
                    expected = artifact.with_suffix('.img').read_bytes()
                    self.assertEqual(actual, expected)
                    report = structure.inspect_structure(actual, info['header_permutation_code'], info['tag_permutation_code'])
                    vals = inner.constants(loader)
                    programs, tags, sealed = forge.infer_and_recover(actual, report['prototypes'])
                    masked = forge.open_masked(programs, sealed, (vals[12], vals[25], vals[24]))
                    oracle = json.loads(artifact.with_suffix('.oracle.json').read_text())
                    loader_result = loader_profile.infer_layout(loader, include_dispatch=True)
                    self.assertEqual(loader_result['layout'], oracle['layout'])
                    observed_values = {row['value'] for row in loader_result['dispatch_evidence']['comparisons']}
                    self.assertLessEqual(set(oracle['opcodeMap'].values()), observed_values)
                    self.assertEqual(tags, oracle['map'])
                    seed = int(artifact.name.split('-')[0])
                    seed_profile.check_seed(seed, vals)
                    self.assertEqual(seed_profile.opcode_map(seed), oracle['opcodeMap'])
                    reverse = {v:k for k,v in oracle['opcodeMap'].items()}
                    raw = word_fields.unmask(masked, (vals[12], vals[25], vals[24]), oracle['layout'])
                    self.assertEqual(len(sealed), len(oracle['result']))
                    def digest(words):
                        return hashlib.sha256(b''.join(struct.pack('<I', word) for word in words)).hexdigest()
                    for i, expected_words in enumerate(oracle['result']):
                        self.assertEqual(digest(sealed[i]), expected_words['sealed'])
                        self.assertEqual(digest(masked[i]), expected_words['masked'])
                        self.assertEqual(digest(raw[i]), oracle['pre'][i])
                        listing = seed_profile.candidate_listing(raw[i], oracle['layout'], reverse)
                        self.assertEqual(listing, oracle['listings'][i])
                        self.assertEqual(candidate_flow.analyze(listing)['nodes'], oracle['flows'][i])


if __name__ == '__main__':
    unittest.main()
