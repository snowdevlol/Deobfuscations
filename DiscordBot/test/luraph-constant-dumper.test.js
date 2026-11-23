'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {decodePayload, dump} = require('../../Luraph/ConstantDumper/v1');
const legacy = require('../../Luraph/ConstantDumper/legacy');
const {spawnSync} = require('node:child_process');
const path = require('node:path');

function payload(options = {}) {
  const parts = [], scale = 1000;
  const u = n => {const b=Buffer.alloc(4);b.writeUInt32LE(n);parts.push(b);};
  const text = bytes => { const b=Buffer.concat([Buffer.from(bytes),Buffer.from([0])]);u(b.length);for (const x of b) u(x*scale); };
  const num = n => {const b=Buffer.alloc(8);b.writeDoubleLE(n);parts.push(b);};
  parts.push(Buffer.from([27,76,80,72]));u(1);u(scale);
  u(133710); // three instruction layouts
  for (const [kind,extra] of [['Alsn1FH3vWXAurVzPTrL',2],['AF5vfKMKquKDoMYQVcls',1],['NOuRlXW6p6xYaYkNHULV',1]]) {
    u(12);text(options.badInstruction && kind === 'AF5vfKMKquKDoMYQVcls' ? 'UNKNOWN' : kind);u(3);for(let i=0;i<extra;i++)u(i);
  }
  u(133787);u(options.badTag ? 42 : 1);u(1);u(1);u(0);u(3);num(-3.5);u(4);text([0,255,65]);
  u(1); // one child
  u(133707);u(133784);u(4);text('nested');u(0);u(42);
  u(0);
  return Buffer.concat(parts);
}

test('v1 profile reads typed pools, nested prototypes and binary strings without executing Lua', () => {
  const out=decodePayload(payload());
  assert.equal(out.prototypes.length,2);
  assert.deepEqual(out.prototypes[0].constants,[
    {index:0,type:'boolean',value:true},{index:1,type:'boolean',value:false},
    {index:2,type:'number',value:-3.5},{index:3,type:'string',base64:'AP9B',hex:'00ff41'}]);
  assert.equal(out.prototypes[1].path,'0.0');
  assert.equal(out.prototypes[1].constants[0].hex,Buffer.from('nested').toString('hex'));
});
test('v1 profile rejects invalid magic, version, counts, truncated and trailing bytes', () => {
  const b=payload();
  for (const mutate of [
    x=>{x[0]=0},x=>{x.writeUInt32LE(2,4)},x=>{x.writeUInt32LE(0,8)},
    x=>{x.writeUInt32LE(0,12)},x=>{x.writeUInt32LE(0xffffffff,12)},
  ]) {const x=Buffer.from(b);mutate(x);assert.throws(()=>decodePayload(x),{code:'LURAPH_UNSUPPORTED'});}
  for (let n=0;n<b.length;n++) assert.throws(()=>decodePayload(b.subarray(0,n)),{code:'LURAPH_UNSUPPORTED'});
  assert.throws(()=>decodePayload(Buffer.concat([b,Buffer.from([0])])),{code:'LURAPH_UNSUPPORTED'});
  assert.throws(()=>decodePayload(payload({badTag:true})),{code:'LURAPH_UNSUPPORTED'});
  assert.throws(()=>decodePayload(payload({badInstruction:true})),{code:'LURAPH_UNSUPPORTED'});
  assert.throws(()=>dump(Buffer.from('-- Luraph Obfuscator v1\nreturn 1')),{code:'LURAPH_UNSUPPORTED'});
});
test('v1 corpus fixture matches independent static reference', {skip:!process.env.LURAPH_V1_SAMPLE}, () => {
  const source=fs.readFileSync(process.env.LURAPH_V1_SAMPLE);
  assert.equal(crypto.createHash('sha1').update(`blob ${source.length}\0`).update(source).digest('hex'),'1ceb1be7632bcdffa8ff8ab692eee0180bf35f52');
  const out=dump(source);
  assert.equal(out.prototypes.length,1);const cs=out.prototypes[0].constants;assert.equal(cs.length,27);
  assert.equal(Buffer.from(cs[0].base64,'base64').toString('ascii'),'things');
  assert.equal(cs[1].value,12890798);
  assert.equal(Buffer.from(cs[20].base64,'base64').toString('ascii'),'GetService');
  assert.equal(Buffer.from(cs[26].base64,'base64').toString('ascii'),'Hat');
  assert.deepEqual(cs.filter(c=>c.type==='number').map(c=>c.value), [12890798,78730532,212296936,34398938,82357123,243790334,409746054,11999247,21416138,42845609,33383241,31839411,87361806,10758456,187688069,83021250,97161295]);
  assert.deepEqual(cs.filter(c=>c.type==='string').map(c=>c.utf8), ['things','pairs','game','GetService','Workspace','FE','RemoteEvents','Accessories','FireServer','Hat']);
  assert.deepEqual(dump(Buffer.concat([source,Buffer.from('\n')])),out);
  const formatted=Buffer.from(source.toString('latin1').replace(/^--[^\n]*/, '-- changed comment').replace('local ','local\n'),'latin1');
  assert.deepEqual(legacy.dump(formatted),out);
  assert.deepEqual(dump(formatted),out); // direct v1 API accepts the same normalized AST
  assert.deepEqual(require('../../Luraph/ConstantDumper/v1').extractPayload(formatted), legacy.extract(formatted).payload);
  const semantic=Buffer.from(source.toString('latin1').replace(' = 0;', ' = 1;'),'latin1');
  assert.throws(()=>legacy.dump(semantic),{code:'LURAPH_UNSUPPORTED'});
  const changed=Buffer.from(source);changed[0]^=1;
  assert.throws(()=>dump(changed),{code:'LURAPH_UNSUPPORTED'});
});

test('CLI emits JSON only on success and rejects a different version', {skip:!process.env.LURAPH_V1_SAMPLE}, () => {
  const cli = path.join(__dirname,'../../Luraph/ConstantDumper/cli.js');
  const good = spawnSync(process.execPath,[cli,process.env.LURAPH_V1_SAMPLE],{encoding:'utf8'});
  assert.equal(good.status,0);assert.match(JSON.parse(good.stdout).notice,/not recovered source/);
  const bad = spawnSync(process.execPath,[cli,__filename],{encoding:'utf8'});
  assert.equal(bad.status,1);assert.equal(bad.stdout,'');assert.match(bad.stderr,/Unsupported/);
});
