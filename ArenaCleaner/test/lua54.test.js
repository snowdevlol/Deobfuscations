import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';
test('Lua 5.4 attributes are CST parsed and formatted with a strict Lua54 syntax gate',()=>{
 const source='local x <const> = 1;return x';const r=clean(source,{dialect:'lua54'});
 assert.equal(r.ok,true);assert.equal(r.report.parser,'stylua-lua54+tree-sitter-luau');assert.equal(r.code,'local x <const> = 1;\nreturn x');assert.equal(r.report.confidence,'UNVERIFIED');
});
test('Lua54 syntax gate rejects Luau and LuaJIT forms',()=>{
 for(const s of ['local x: number = 1','local x = 0b11','x += 1'])assert.equal(clean(s,{dialect:'lua54'}).ok,false);
});
test('Lua54 labels are conservatively rejected by the CST subset',()=>{
 assert.equal(clean('goto l;::l::',{dialect:'lua54'}).ok,false);
});
