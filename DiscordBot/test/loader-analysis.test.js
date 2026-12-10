'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {extractPlaces, extractPlacesBounded} = require('../src/loader-analysis');

test('finds direct place-specific loader links without executing them', () => {
  const source = `if game.PlaceId == 123 then
    loadstring(game:HttpGet("https://example.com/a"))()
  elseif 456 == game.PlaceId then
    loadstring(game:HttpGetAsync("https://example.org/b"))()
  end`;
  assert.deepEqual(extractPlaces(source), [
    {placeId:'123', url:'https://example.com/a'},
    {placeId:'456', url:'https://example.org/b'},
  ]);
});

test('recognizes a literal table indexed directly by game.PlaceId', () => {
  const source = 'local links = {[123]="https://example.org/a",[456]="https://example.org/b"}; loadstring(game:HttpGet(links[game.PlaceId]))()';
  assert.deepEqual(extractPlaces(source), [
    {placeId:'123',url:'https://example.org/a'}, {placeId:'456',url:'https://example.org/b'},
  ]);
  assert.deepEqual(extractPlaces(source.replace('game.PlaceId', 'game.GameId')), []);
  assert.deepEqual(extractPlaces(source.replace('}; loadstring', '}; links[123] = "https://example.org/c"; loadstring')), []);
});

test('does not confuse GameId, nested branches, comments or computed URLs with direct mappings', () => {
  for (const source of [
    'if game.GameId == 123 then loadstring(game:HttpGet("https://example.com/a"))() end',
    'if game.PlaceId == 123 then if x then loadstring(game:HttpGet("https://example.com/a"))() end end',
    'if game.PlaceId == 123 then loadstring(game:HttpGet("https://example.com/" .. x))() end',
    '-- if game.PlaceId == 123 then loadstring(game:HttpGet("https://example.com/a"))() end',
    'local game = {}\nif game.PlaceId == 123 then loadstring(game:HttpGet("https://example.com/a"))() end',
  ]) assert.deepEqual(extractPlaces(source), []);
});

test('bounded subprocess returns the same static mapping', async () => {
  const input = 'if game.PlaceId == 123 then loadstring(game:HttpGet("https://example.com/a"))() end';
  assert.deepEqual(await extractPlacesBounded(input), extractPlaces(input));
});

test('rejects unsafe and ambiguous links instead of guessing', () => {
  assert.deepEqual(extractPlaces('if game.PlaceId == 1 then loadstring(game:HttpGet("https://127.0.0.1/a"))() end'), []);
  assert.deepEqual(extractPlaces(`if game.PlaceId == 1 then loadstring(game:HttpGet("https://example.com/a"))() end
  if game.PlaceId == 1 then loadstring(game:HttpGet("https://example.com/b"))() end`), []);
});

test('collects only literal PlaceId comparisons for bounded simulated runs', async () => {
  const {extractPlaceIds,extractPlaceIdsBounded}=require('../src/loader-analysis');
  const source='if game.PlaceId == 456 then print(1) elseif 123 == game.PlaceId then print(2) end; if game.GameId == 789 then print(3) end';
  assert.deepEqual(extractPlaceIds(source),['123','456']);
  assert.deepEqual(await extractPlaceIdsBounded(source),['123','456']);
});

test('observed URLs require an unambiguous synthetic HttpGet-to-loadstring flow', async () => {
  const {extractObservedUrl,extractObservedUrlBounded}=require('../src/loader-analysis');
  const trace='local v1 = game:HttpGet("https://example.org/a")\nlocal v2 = loadstring(v1)\nlocal v3 = v2()';
  assert.equal(extractObservedUrl(trace),'https://example.org/a');
  assert.equal(await extractObservedUrlBounded(trace),'https://example.org/a');
  assert.equal(extractObservedUrl(trace.replace('loadstring(v1)','print(v1)')),null);
  assert.equal(extractObservedUrl(trace+'\nlocal v4 = game:HttpGet("https://example.org/b")\nlocal v5 = loadstring(v4)'),null);
  assert.equal(extractObservedUrl(trace.replace('https://example.org/a','http://127.0.0.1/')),null);
});
