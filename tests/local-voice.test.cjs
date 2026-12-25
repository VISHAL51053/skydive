const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const modulePromise=import('data:text/javascript;base64,'+fs.readFileSync('ui/local-voice.js').toString('base64'));
test('local audio encodes mono PCM WAV at 16kHz',async()=>{const {wavFromSamples}=await modulePromise;const bytes=wavFromSamples(new Float32Array(48000).fill(.25),48000);const view=new DataView(bytes.buffer);assert.equal(bytes.length,32044);assert.equal(view.getUint32(24,true),16000);assert.equal(view.getInt16(44,true),8191);});
test('local interruption ignores late transcription and prevents task execution',async()=>{
  const {LocalVoiceSession}=await modulePromise;let release,runs=0;const voice=new LocalVoiceSession({api:{transcribe:()=>new Promise(r=>release=r),run:()=>runs++,pause:async()=>{}},onStatus:()=>{},onLevel:()=>{},onTranscript:()=>{},onError:()=>{}});
  const pending=voice.submit('audio',0,0);voice.disconnect();release({text:'click send'});await pending;assert.equal(runs,0);
});
test('background audio cannot supersede an in-flight local voice turn',async()=>{
  const {LocalVoiceSession}=await modulePromise;let release,pauses=0;
  const voice=new LocalVoiceSession({api:{transcribe:()=>new Promise(r=>release=r),pause:async()=>{pauses++;}},onStatus:()=>{},onLevel:()=>{},onTranscript:()=>{},onError:()=>{}});
  voice.connected=true;voice.context={sampleRate:16000};
  const pending=voice.submit('audio',0,0);
  for(let i=0;i<10;i++)voice.process(new Float32Array(2048).fill(.1),0);
  assert.equal(voice.turn,0);assert.equal(pauses,0);assert.equal(voice.recording,undefined);
  release({text:''});await pending;assert.equal(voice.busy,false);
});
