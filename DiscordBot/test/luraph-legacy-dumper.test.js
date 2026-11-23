'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {dump,decodePayload} = require('../../Luraph/ConstantDumper/legacy');

function fixture(v, options = {}) {
  const parts=[]; const key=v==='v2'?1234:0x5a;
  const raw=b=>parts.push(Buffer.from(b));
  const u=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);raw(b);};
  const byte=n=>raw([n]);
  const number=n=>{const b=Buffer.alloc(8);b.writeDoubleLE(n);raw(b);};
  const str=bytes=>{let b=Buffer.from(bytes);if(v==='v2'){b=Buffer.concat([b,Buffer.from([0])]);u(b.length);for(const c of b)u(c*key);}else{u(b.length);raw([...b].map(c=>c^key));}};
  const consts=()=>{
    const tags=v==='v4'?[71,230,101]:v==='v5.1'?[211,254,20]:[1,3,4];
    const tag=v==='v4'||v==='v5.1'?byte:u;
    tag(options.badTag ? 42 : tags[0]);if(v==='v4')byte(options.truthy ? 1 : 176);else if(v==='v5.1')byte(options.truthy ? 1 : 154);else u(options.truthy ? 1 : 0);
    tag(tags[1]);number(7.5);
    tag(tags[2]);str(v==='v5.1'?Buffer.from([0,65,0,255]):Buffer.from([65,0,255]));
    if(v==='v5.1')byte(239);
  };
  const count=v==='v5.1'?4:3;
  function proto(child=false) {
    if(v==='v2'){
      u(1);u(2);u(3);u(child?0:1);if(!child)proto(true);u(4);u(133739+count);consts();u(0);u(0);u(133727+3);
      for(const [name,n] of [['dn6GwwVCStxwv1K7Yra5',2],['fJJXmXgD7Hs1vTf92wZX',1],['ZCNn7b2fz2nt5Ar16uKF',1]]){u(1);str(name);u(0);for(let i=0;i<n;i++)u(i);}u(0);
    }else if(v==='v3'){
      u(0);u(0);u(0);u(133786+count);consts();for(let i=0;i<5;i++)u(i);u(child?0:1);if(!child)proto(true);u(133792+3);
      for(const [name,n] of [['RT_ABC',2],['RT_ABx',1],['RT_AsBx',1]]){u(1);str(name);u(0);for(let i=0;i<n;i++)u(i);}
    }else if(v==='v4'){
      u(0);u(0);u(0);u(133707+count);consts();byte(1);u(0);u(2);u(7);u(8);byte(0);u(0);u(133727);u(9);u(10);u(child?0:1);if(!child)proto(true);u(0);
    }else{
      u(0);u(133716);u(1);u(2);raw([0,0,0,0]);u(0);u(2);u(7);u(8);u(child?0:1);if(!child)proto(true);u(133731+count);consts();byte(0);u(0);byte(0);u(0);u(0);u(0);byte(0);byte(0);
    }
  }
  raw([27,76,80,72]);if(v==='v2'||v==='v3')u(Number(v.slice(1)));else if(v==='v4')byte(4);
  if(v==='v2'||v==='v3')u(key);else{byte(key);byte(22);}proto();return Buffer.concat(parts);
}
for(const v of ['v2','v3','v4','v5.1']) {
  test(`${v}: typed constants, binary strings, nested children and invalid data`,()=>{
    const b=fixture(v),result=decodePayload(v,b);
    assert.equal(result.prototypes.length,2);
    for(const p of result.prototypes){
      assert.deepEqual(p.constants[0],{index:0,type:'boolean',value:false});
      assert.deepEqual(p.constants[1],{index:1,type:'number',value:7.5});
      assert.equal(p.constants[2].hex,'4100ff');assert.equal(p.constants[2].base64,'QQD/');
      assert.equal(p.constants[2].utf8,undefined);
      if(v==='v5.1') {assert.equal(p.constants[2].storedPrefixHex,'00');assert.deepEqual(p.constants[3],{index:3,type:'unassigned',tag:239});}
    }
    assert.equal(decodePayload(v,fixture(v,{truthy:true})).prototypes[0].constants[0].value,true);
    assert.throws(()=>decodePayload(v,fixture(v,{badTag:true})),{code:'LURAPH_UNSUPPORTED'});
    for(let n=0;n<b.length;n++) assert.throws(()=>decodePayload(v,b.subarray(0,n)),{code:'LURAPH_UNSUPPORTED'});
    assert.throws(()=>decodePayload(v,Buffer.concat([b,Buffer.from([0])])),{code:'LURAPH_UNSUPPORTED'});
    const bad=Buffer.from(b);bad[0]=0;assert.throws(()=>decodePayload(v,bad),{code:'LURAPH_UNSUPPORTED'});
  });
}
const cases={
  v2:{sha:'e850c803987a55951b9bd10cf94ef4961cdbbf29',prototypes:1,entries:3,first:'pairs',digest:'1e967bb834edaae6397c0cf728e4c3b8582d3f61eadcf3e2e0aa65b4f9bfdc25'},
  v3:{sha:'75d978b4ae659692c9763a538e8b94262cf9c3b6',prototypes:2,entries:177,first:'Instance',digest:'41bfcd20895f4c0e3096190c4fa79a8013f59e5030ca676347986264ca672ea6'},
  v4:{sha:'df315c5cf7cde5cc332580e411d43d8c876d4eec',prototypes:1,entries:10,first:1,digest:'c360f7239b2190b58175023bfac68cb42aec168eb33ca5fd7db45487782b704e'},
  'v5.1':{sha:'48224c01979ae38f74652435c103e404ceb03bfe',prototypes:9,entries:43,first:'game',digest:'0484060369ab1d7e04c568d06244e1361e011ce2c664fb5253fddb604944ea41'},
};
for(const [v,c] of Object.entries(cases)) test(`${v}: corpus matches independent static reference`, {skip:!process.env.LURAPH_LEGACY_SAMPLES},()=>{
  const source=fs.readFileSync(path.join(process.env.LURAPH_LEGACY_SAMPLES,`${v}.lua`));
  assert.equal(crypto.createHash('sha1').update(`blob ${source.length}\0`).update(source).digest('hex'),c.sha);
  const result=dump(source),protos=result.prototypes;
  assert.equal(protos.length,c.prototypes);assert.equal(protos.reduce((n,p)=>n+p.constants.length,0),c.entries);
  assert.equal(protos[0].constants[0].utf8 ?? protos[0].constants[0].value,c.first);
  const normalized=protos.map(p=>[p.path,p.constants.map(x=>x.type==='string'?['s',x.hex]:x.type==='number'?['n',x.value]:x.type==='boolean'?['b',x.value]:['u',x.tag])]);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex'),c.digest);
  const changed=Buffer.from(source);changed[0]^=1;assert.throws(()=>dump(changed),{code:'LURAPH_UNSUPPORTED'});
  // A newly constructed payload in the exact same wrapper must not be
  // confused with a source-text copy or a sample-specific hardcoded answer.
  const parser=require('luaparse');
  const text=source.toString('latin1');
  const ast=parser.parse(text,{luaVersion:'5.2',encodingMode:'pseudo-latin1',ranges:true});
  const formatted=Buffer.from(text.replace(/^--[^\n]*/, '-- different comment').replace('local ','local\n'),'latin1');
  assert.deepEqual(dump(formatted),result);
  assert.throws(()=>require('../../Luraph/ConstantDumper/v1').dump(formatted),{code:'LURAPH_UNSUPPORTED'});
  const first=ast.body[0].init[0];assert.equal(first.type,'NumericLiteral');
  const modified=Buffer.from(text.slice(0,first.range[0])+(first.value+1)+text.slice(first.range[1]),'latin1');
  assert.throws(()=>dump(modified),{code:'LURAPH_UNSUPPORTED'});
  const [start,end]=ast.body.at(-1).expression.arguments[0].range;
  const synthetic=fixture(v);
  const literal='"'+Array.from(synthetic, b=>'\\'+String(b).padStart(3,'0')).join('')+'"';
  const replaced=Buffer.from(text.slice(0,start)+literal+text.slice(end),'latin1');
  assert.deepEqual(dump(replaced),decodePayload(v,synthetic));
});
