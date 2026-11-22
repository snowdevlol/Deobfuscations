import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {clean} from '../src/cleaner.js';
// The external sample has no declared repository license and is not vendored.
// Set ARENA_REAL_SAMPLE to a locally obtained copy to opt into this static test.
test('user-provided PSU 4.5A sample is parsed as Luau data without execution',{skip:!process.env.ARENA_REAL_SAMPLE},async()=>{
 const source=await readFile(process.env.ARENA_REAL_SAMPLE,'utf8');
 assert.equal(createHash('sha256').update(source).digest('hex'),'04d0541bc9446f29d4b1f3bfb884802533b5e4bcbfb57cb0d6343bf2606e2afd');
 const r=clean(source,{dialect:'luau'});assert.equal(r.ok,true);assert.equal(r.report.parser,'tree-sitter-luau');
 assert.equal(r.report.confidence,'UNVERIFIED');assert.ok(r.report.original.nodes>10000);assert.ok(r.report.transformations[0].count>1000);
 assert.ok(r.code.includes('PSU|'));assert.equal(r.report.removedStatements.length,0);
});
