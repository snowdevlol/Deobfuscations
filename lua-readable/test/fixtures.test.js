import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decompile} from '../src/index.js';

// Parse/compare only. Neither the fixtures nor any generated Lua is executed.
for (const relative of [
  '../../tests/fixtures/hello_lift.lua',
  '../../ExFuscator/tests/fixtures/raw_lift.lua',
  '../../ExFuscator/tests/fixtures/raw_lift_rev12.lua',
]) {
  test(`lift fixture statically preserves unstructured Lua 5.2: ${relative}`, async () => {
    const source=await readFile(new URL(relative, import.meta.url),'utf8');
    const first=await decompile(source,{target:'lua52'});
    assert.equal(first.ok,true);
    assert.ok(first.report.unstructured>0);
    const second=await decompile(first.code,{target:'lua52'});
    assert.equal(second.ok,true);
    // Do not echo input or output if equality fails.
    assert.equal(first.code===second.code,true);
    const limited=await decompile(source,{target:'lua51'});
    if(relative.includes('/tests/fixtures/hello_lift.lua')) {
      assert.equal(limited.ok,true);
      assert.equal(limited.report.unstructured,0);
      assert.ok(limited.report.passes.dispatcher>0);
      assert.match(limited.code,/UNRESOLVED_INSTRUCTION/);
      assert.match(limited.code,/UNRESOLVED: runtime guards/);
    } else {
      assert.equal(limited.ok,true);
      assert.equal(limited.report.unstructured,0);
      assert.ok(limited.report.passes.dispatcher>0);
      const again=await decompile(limited.code,{target:'lua51'});
      assert.equal(again.ok,true);
      assert.equal(again.code===limited.code,true);
    }
  });
}
