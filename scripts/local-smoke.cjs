const fs=require('node:fs');const assert=require('node:assert/strict');const {LocalSpeech}=require('../desktop/local-speech.cjs');const {LocalRuntime}=require('../desktop/local-runtime.cjs');const {LocalProvider}=require('../desktop/local-provider.cjs');const {Knowledge}=require('../desktop/knowledge.cjs');
(async()=>{
  const speech=new LocalSpeech(),runtime=new LocalRuntime();
  try{
    const status=await speech.request({op:'status'});assert.equal(status.ready,true);console.log('PASS: local speech packages and model files');
    const spoken=await speech.request({op:'speak',text:'Hello. This is Aer. Your voice and your desktop stay on this computer.',voice:'af_heart'});
    fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/local-voice.wav',Buffer.from(spoken.audio,'base64'));console.log('Local speech generation ms:',spoken.elapsedMs);
    const transcript=await speech.request({op:'transcribe',audio:spoken.audio,language:'en'});assert.match(transcript.text,/desktop/i);assert.match(transcript.text,/computer/i);console.log('PASS: synthesized speech transcribed locally:',transcript.text,'ms:',transcript.elapsedMs);
    await runtime.ensure();const provider=new LocalProvider({settings:()=>({localModel:'qwen3-vl:2b-instruct'}),runtime,knowledge:new Knowledge()});const started=Date.now();
    const answer=await provider.answer('What is the result of 24 times 7?',new AbortController().signal);assert.match(answer.message,/168/);console.log('PASS: local model answer:',answer.message,'ms:',Date.now()-started);
  }finally{speech.stop();runtime.stop();}
})().catch(error=>{console.error(error);process.exitCode=1;});
