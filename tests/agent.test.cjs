const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Agent}=require('../desktop/agent.cjs');
const frame={image:'test',width:100,height:100,nativeWidth:100,nativeHeight:100,left:0,top:0,inputSequence:1};
const click={type:'click',x:4,y:5,summary:'Click the test field',requiresReview:false};
function setup(next,review=async()=>true){const calls=[],events=[];const bridge={request:async command=>{calls.push(command);return frame;},stop:()=>{}};return {calls,events,agent:new Agent({bridge,provider:{next},emit:e=>events.push(e),review,annotate:()=>{},settings:()=>({monitor:0})})};}
test('observes again after an action before reporting completion',async()=>{
  let count=0;const s=setup(async()=>++count===1?{action:click}:{message:'Verified'});
  assert.equal((await s.agent.execute('Test')).ok,true);assert.deepEqual(s.calls.map(c=>c.op),['capture','action','capture']);
});
test('stop discards a late model action even if provider ignores abort',async()=>{
  let release;const s=setup(()=>new Promise(r=>release=r));const run=s.agent.execute('Test');
  await new Promise(r=>setImmediate(r));s.agent.stop();release({action:click});
  assert.equal((await run).ok,false);assert.equal(s.calls.filter(c=>c.op==='action').length,0);
});
test('denied review does not execute the action',async()=>{
  const s=setup(async()=>({action:{...click,requiresReview:true}}),async()=>false);
  assert.equal((await s.agent.execute('Test')).ok,false);assert.equal(s.calls.filter(c=>c.op==='action').length,0);
});
test('unknown review classification fails closed',async()=>{
  let reviews=0;const s=setup(async()=>({action:{...click,requiresReview:undefined}}),async()=>{reviews++;return false;});
  await s.agent.execute('Test');assert.equal(reviews,1);
});
test('provider failure becomes visible, not successful completion',async()=>{
  const s=setup(async()=>{throw new Error('Quota exhausted');});const result=await s.agent.execute('Test');
  assert.equal(result.ok,false);assert.equal(s.events.at(-1).state,'error');assert.match(result.message,/Quota/);
});
test('invalid model coordinates never reach native input',async()=>{
  const s=setup(async()=>({action:{...click,x:200}}));await s.agent.execute('Test');assert.equal(s.calls.length,1);
});
