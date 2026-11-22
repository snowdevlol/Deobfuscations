'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createJobQueue} = require('../src/job-queue');

test('bounded queue admits in FIFO order and rejects excess', async () => {
 const q=createJobQueue({maxWaiting:2,timeoutMs:1000});
 const a=q.reserve(),b=q.reserve(),c=q.reserve();assert.equal(a.queued,false);assert.equal(b.queued,true);assert.equal(q.reserve(),null);
 assert.equal(await a.ready,true);let resolved=false;c.ready.then(()=>{resolved=true;});
 q.release();assert.equal(await b.ready,true);assert.equal(resolved,false);q.release();assert.equal(await c.ready,true);q.release();
 assert.equal((q.reserve()).queued,false);q.release();
});
test('cancelled or timed-out waiters never block subsequent jobs',async()=>{
 const q=createJobQueue({maxWaiting:1,timeoutMs:20});const a=q.reserve(),b=q.reserve();
 b.cancel();assert.equal(await b.ready,false);const c=q.reserve();
 const [ready]=await Promise.all([c.ready,new Promise(resolve=>setTimeout(resolve,30))]);assert.equal(ready,false);
 const d=q.reserve();q.release();assert.equal(await d.ready,true);q.release();
});
