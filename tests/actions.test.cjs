const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validateAction}=require('../desktop/actions.cjs');
const frame={width:1440,height:900,nativeWidth:2160,nativeHeight:1350,left:-2160,top:0};
test('maps scaled screenshots onto a negative-origin display',()=>{
  const a=validateAction({type:'click',x:720,y:450},frame);assert.equal(a.x,-1080);assert.equal(a.y,675);
});
test('rejects out-of-screen coordinates and unsupported operations',()=>{
  for(const x of [-1,1440,NaN,Infinity])assert.throws(()=>validateAction({type:'click',x,y:0},frame));
  assert.throws(()=>validateAction({type:'shell',command:'anything'},frame));
  assert.throws(()=>validateAction({type:'keypress',keys:['UNKNOWN']},frame));
});
test('validates text, scroll and bounded waits',()=>{
  assert.throws(()=>validateAction({type:'type',text:'x'.repeat(1001)},frame));
  assert.throws(()=>validateAction({type:'scroll',x:1,y:1,amount:11},frame));
  assert.throws(()=>validateAction({type:'wait',ms:4000},frame));
  assert.deepEqual(validateAction({type:'keypress',keys:['ctrl','a']},frame).codes,[17,65]);
});
