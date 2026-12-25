const {test}=require('node:test');
const assert=require('node:assert/strict');
const {LocalSpeech}=require('../desktop/local-speech.cjs');
test('speech interruption terminates obsolete worker jobs, not only promises',()=>{
  const speech=new LocalSpeech();let killed=0,rejected;
  speech.child={kill:()=>killed++};
  speech.pending.set(1,{timer:setTimeout(()=>{},10000),reject:error=>{rejected=error;}});
  speech.cancel();
  assert.equal(killed,1);assert.equal(speech.child,null);assert.equal(speech.pending.size,0);
  assert.match(rejected.message,/interrupted/);
});
test('pausing an idle speech worker preserves loaded models',()=>{
  const speech=new LocalSpeech();let killed=0;
  speech.child={kill:()=>killed++};speech.cancel();assert.equal(killed,0);
});
