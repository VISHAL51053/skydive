export function wavFromSamples(samples,rate){
  const target=16000,length=Math.floor(samples.length*target/rate);const buffer=new ArrayBuffer(44+length*2),view=new DataView(buffer);
  const write=(offset,text)=>[...text].forEach((c,i)=>view.setUint8(offset+i,c.charCodeAt(0)));
  write(0,'RIFF');view.setUint32(4,36+length*2,true);write(8,'WAVE');write(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,target,true);view.setUint32(28,target*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,length*2,true);
  for(let i=0;i<length;i++){const start=Math.floor(i*rate/target),end=Math.min(samples.length,Math.max(start+1,Math.floor((i+1)*rate/target)));let sum=0;for(let j=start;j<end;j++)sum+=samples[j];const value=Math.max(-1,Math.min(1,sum/(end-start)));view.setInt16(44+i*2,value<0?value*32768:value*32767,true);}
  return new Uint8Array(buffer);
}
function base64(bytes){let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary);}
export class LocalVoiceSession {
  constructor(options){Object.assign(this,options);this.api=options.api||window.aer;this.generation=0;this.turn=0;this.connected=false;this.connecting=false;this.busy=false;this.playing=false;this.preroll=[];this.frames=[];}
  async connect(){
    if(this.connected||this.connecting)return;const generation=++this.generation;this.connecting=true;this.onStatus('connecting');
    try{
      await this.api.localReady();if(generation!==this.generation)return;
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      if(generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return;}
      this.stream=stream;this.context=new AudioContext();await this.context.resume();if(generation!==this.generation)return;
      this.source=this.context.createMediaStreamSource(stream);this.processor=this.context.createScriptProcessor(2048,1,1);
      this.silent=this.context.createGain();this.silent.gain.value=0;this.source.connect(this.processor);this.processor.connect(this.silent);this.silent.connect(this.context.destination);
      this.processor.onaudioprocess=event=>this.process(new Float32Array(event.inputBuffer.getChannelData(0)),generation);
      this.connected=true;this.connecting=false;this.onStatus('listening');
    }catch(error){if(generation===this.generation){this.disconnect();this.connecting=false;const message=error.name==='NotAllowedError'?'Microphone permission was denied. Allow microphone access for Aer in Windows Settings, then try again.':error.name==='NotFoundError'?'No microphone was found. Connect or enable a microphone, then try again.':error.name==='NotReadableError'?'The microphone is busy in another app. Close that app and try again.':error.message;this.onStatus('error',message);this.onError(message);}}
  }
  process(samples,generation){
    if(!this.connected||generation!==this.generation)return;
    const rms=Math.sqrt(samples.reduce((s,v)=>s+v*v,0)/samples.length);this.onLevel(Math.min(1,rms*8));
    if(this.playing||this.busy){this.preroll=[];return;} // One local turn at a time; noise must not cancel inference.
    const now=performance.now();const voiced=rms>0.008;
    if(!this.recording){this.preroll.push(samples);while(this.preroll.length>5)this.preroll.shift();
      if(!voiced){this.onset=0;return;}this.onset=(this.onset||0)+samples.length/this.context.sampleRate;
      if(this.onset<0.12)return;
      this.recording=true;this.started=now;this.lastSpeech=now;this.frames=this.preroll.splice(0);this.turn++;this.api.pause().catch(()=>{});this.onStatus('hearing');
    }else this.frames.push(samples);
    if(voiced)this.lastSpeech=now;
    if(now-this.lastSpeech>850||now-this.started>20000){
      this.recording=false;this.onset=0;const frames=this.frames;this.frames=[];
      if(now-this.started<300){this.onStatus('listening');return;}
      const length=frames.reduce((s,f)=>s+f.length,0),combined=new Float32Array(length);let offset=0;for(const f of frames){combined.set(f,offset);offset+=f.length;}
      this.submit(base64(wavFromSamples(combined,this.context.sampleRate)),generation,this.turn).catch(error=>this.onError(error.message));
    }
  }
  async submit(audio,generation,turn){
    const active=()=>generation===this.generation&&turn===this.turn;
    this.busy=true;
    try{
      this.onStatus('transcribing');const result=await this.api.transcribe(audio);if(!active())return;
      if(!result.text){this.onStatus('listening');return;}
      this.onTranscript('You',result.text);
      if(/^(stop|cancel|pause|stop please)[.!]?$/i.test(result.text.trim())){await this.api.pause();this.onStatus('listening');return;}
      this.onStatus('working');const answer=await this.api.run(result.text);if(!active())return;
      if(!answer.ok){this.onError(answer.message);this.onStatus('listening');return;}
      await this.say(answer.message,generation,turn);
    }catch(error){if(active()){this.onError(error.message);this.onStatus('listening');}}
    finally{if(active())this.busy=false;}
  }
  async say(text,generation=this.generation,turn=this.turn){
    const active=()=>generation===this.generation&&turn===this.turn;
    const chunks=(text.match(/[^.!?]+[.!?]*\s*/g)||[text]).flatMap(s=>{const parts=[];for(let i=0;i<s.length;i+=500)parts.push(s.slice(i,i+500));return parts;}).slice(0,8);
    try{for(const chunk of chunks){if(!active())return;this.onStatus('synthesizing');const speech=await this.api.speak(chunk);if(!active())return;
      const bytes=Uint8Array.from(atob(speech.audio),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));this.audioUrl=url;this.audio=new Audio(url);this.playing=true;this.onStatus('speaking');
      try{await new Promise((resolve,reject)=>{this.endPlayback=resolve;this.audio.onended=resolve;this.audio.onerror=()=>reject(new Error('Local voice playback failed'));this.audio.play().catch(reject);});}finally{this.endPlayback=null;this.playing=false;URL.revokeObjectURL(url);this.audioUrl=null;}
    }}finally{if(active())this.onStatus('listening');}
  }
  interrupt(){this.turn++;this.busy=false;this.recording=false;this.onset=0;this.frames=[];this.preroll=[];this.audio?.pause();this.endPlayback?.();this.playing=false;this.api.pause().catch(()=>{});this.onStatus('listening');}
  disconnect(){
    ++this.generation;++this.turn;this.connected=false;this.connecting=false;this.busy=false;this.recording=false;this.onset=0;this.frames=[];this.preroll=[];
    this.audio?.pause();this.endPlayback?.();this.audio=null;this.playing=false;if(this.audioUrl)URL.revokeObjectURL(this.audioUrl);this.audioUrl=null;
    this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;if(this.processor)this.processor.onaudioprocess=null;this.processor?.disconnect();this.source?.disconnect();this.silent?.disconnect();this.context?.close().catch(()=>{});this.context=null;this.onLevel(0);this.onStatus('off');
  }
}
