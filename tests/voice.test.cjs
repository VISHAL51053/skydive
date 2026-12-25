const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
let VoiceSession;
async function setup(){
  VoiceSession??=(await import('data:text/javascript;base64,'+fs.readFileSync('ui/voice.js').toString('base64'))).VoiceSession;
  const events=[],errors=[],calls=[];
  global.window={aer:{pause:async()=>calls.push('pause'),run:async task=>{calls.push(task);return {ok:true,message:'verified'};}}};
  const voice=new VoiceSession({onStatus:s=>events.push(s),onTranscript:()=>{},onLevel:()=>{},onError:e=>errors.push(e)});
  return {voice,events,errors,calls};
}
test('speech immediately pauses desktop work',async()=>{const {voice,calls}=await setup();voice.handle({type:'input_audio_buffer.speech_started'},0);assert.deepEqual(calls,['pause']);assert.equal(voice.turn,1);});
test('interrupted voice response cannot execute a late desktop tool',async()=>{
  const {voice,calls}=await setup();voice.handle({type:'response.created',response:{id:'r1'}},0);voice.handle({type:'input_audio_buffer.speech_started'},0);
  voice.handle({type:'response.done',response:{id:'r1',status:'completed',output:[{type:'function_call',name:'run_desktop_task',arguments:'{"task":"obsolete task"}',call_id:'c1'}]}},0);
  await new Promise(r=>setImmediate(r));assert.deepEqual(calls,['pause']);
});
test('current completed voice tool delegates to the desktop runtime',async()=>{
  const {voice,calls}=await setup();const sent=[];voice.channel={readyState:'open',send:msg=>sent.push(JSON.parse(msg))};
  voice.handle({type:'response.created',response:{id:'r2'}},0);
  voice.handle({type:'response.done',response:{id:'r2',status:'completed',output:[{type:'function_call',name:'run_desktop_task',arguments:'{"task":"open calculator"}',call_id:'c2'}]}},0);
  await new Promise(r=>setImmediate(r));assert.deepEqual(calls,['open calculator']);assert.equal(sent[0].item.call_id,'c2');assert.equal(sent[1].type,'response.create');
});
test('disconnect releases microphone, transport, audio and meter',async()=>{
  const {voice}=await setup();let stops=0,closed=0;voice.stream={getTracks:()=>[{stop:()=>stops++}]};voice.pc={close:()=>closed++};voice.channel={close:()=>closed++};voice.audio={pause:()=>closed++,srcObject:{}};
  voice.disconnect();assert.equal(stops,1);assert.equal(closed,3);assert.equal(voice.connected,false);assert.equal(voice.stream,null);
});
test('Stop during a pending microphone prompt releases a late stream',async()=>{
  const {voice,errors}=await setup();let release,stopped=0;
  const original=Object.getOwnPropertyDescriptor(global,'navigator');
  Object.defineProperty(global,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:()=>new Promise(resolve=>release=resolve)}}});
  try{const connecting=voice.connect();voice.disconnect();release({getTracks:()=>[{stop:()=>stopped++}]});await connecting;assert.equal(stopped,1);assert.equal(voice.connected,false);assert.deepEqual(errors,[]);}finally{if(original)Object.defineProperty(global,'navigator',original);else delete global.navigator;}
});
