'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {discoverLoader, fetchSelected} = require('../src/loader-workflow');
const recognized = async () => ({status:'identified', candidates:[{family:'MoonSec V2'}]});
const places = [{placeId:'123', url:'https://example.com/a'}];

test('discovery tries supported deobfuscation before environment observation', async () => {
  const calls=[];
  const result=await discoverLoader('protected', {
    detect:recognized,
    deobfuscate:async key => {calls.push(key); return {kind:'candidate',source:'decoded'};},
    extract:async source => source === 'decoded' ? places : [],
    observe:async () => {calls.push('env'); return {source:'observed'};},
  });
  assert.deepEqual(calls,['moonsecv2']);
  assert.deepEqual(result.places,places); assert.equal(result.stage,'deobfuscated');
});

test('failed or partial deobfuscation falls back to the logger without claiming recovery', async () => {
  const calls=[];
  const result=await discoverLoader('protected', {
    detect:recognized,
    deobfuscate:async () => ({kind:'partial',source:'partial'}),
    extract:async source => source === 'observed' ? places : [],
    observe:async source => {calls.push(source); return {source:'observed'};},
  });
  assert.deepEqual(calls,['protected']); assert.equal(result.stage,'observation');
});

test('unknown selected payload is returned byte-for-byte and no engine is guessed', async () => {
  const raw=Buffer.from('return 42\n'); let calls=0;
  const result=await fetchSelected(places[0], {
    fetch:async url => {assert.equal(url,places[0].url);return {buffer:raw};},
    detect:async () => ({status:'unknown',candidates:[]}),
    deobfuscate:async () => {calls++;},
  });
  assert.equal(result.mode,'raw'); assert.deepEqual(result.buffer,raw); assert.equal(calls,0);
});

test('failure or partial output returns original selected content', async () => {
  const raw=Buffer.from('-- protected input');
  for (const deobfuscate of [async () => {throw new Error('failed');}, async () => ({kind:'partial',source:'not complete'})]) {
    const result=await fetchSelected(places[0], {fetch:async () => ({buffer:raw}),detect:recognized,deobfuscate});
    assert.equal(result.mode,'raw'); assert.deepEqual(result.buffer,raw);
  }
});

test('selected decoded candidate is explicitly unverified', async () => {
  const result=await fetchSelected(places[0], {fetch:async () => ({buffer:Buffer.from('protected')}),
    detect:recognized, deobfuscate:async () => ({kind:'candidate',source:'return 42'})});
  assert.equal(result.mode,'candidate'); assert.equal(result.engine,'moonsecv2');
});

test('bounded simulated runs use each actual candidate PlaceId, not the universe ID', async () => {
  const calls=[];
  const result=await discoverLoader('if game.PlaceId == 123 then print(1) elseif game.PlaceId == 456 then print(2) end',{
    detect:async()=>({status:'unknown',candidates:[]}),
    observe:async(source,id)=>{calls.push(id);return {source:id ? `local v1=game:HttpGet("https://example.org/${id}")\nlocal v2=loadstring(v1)` : '-- no observation'};},
  });
  assert.deepEqual(calls,[undefined,'123','456']);
  assert.deepEqual(result.places,[{placeId:'123',url:'https://example.org/123'},{placeId:'456',url:'https://example.org/456'}]);
  assert.equal(result.stage,'simulated observation');
});

test('a synchronous detection deadline or failure leaves the fetched bytes unchanged', async () => {
  const raw=Buffer.from('return 42\n');
  const result=await fetchSelected(places[0],{fetch:async()=>({buffer:raw}), detect:()=>{throw new Error('deadline');}});
  assert.equal(result.mode,'raw'); assert.deepEqual(result.buffer,raw);
});
