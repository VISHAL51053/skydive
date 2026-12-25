export class VoiceSession {
  constructor({onStatus,onTranscript,onLevel,onError,api=window.aer}){Object.assign(this,{onStatus,onTranscript,onLevel,onError,api});this.generation=0;this.connected=false;this.connecting=false;this.turn=0;this.responseTurns=new Map();}
  send(event){if(this.channel?.readyState==='open')this.channel.send(JSON.stringify(event));}
  async connect(){
    if(this.connected||this.connecting)return;
    const generation=++this.generation;this.connecting=true;this.onStatus('connecting');
    const alive=()=>generation===this.generation;
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      if(!alive()){stream.getTracks().forEach(t=>t.stop());return;}
      this.stream=stream;
      this.context=new AudioContext();await this.context.resume();
      if(!alive())return;
      this.analyser=this.context.createAnalyser();this.analyser.fftSize=256;
      this.context.createMediaStreamSource(stream).connect(this.analyser);
      const samples=new Uint8Array(this.analyser.fftSize);
      this.meter=setInterval(()=>{this.analyser.getByteTimeDomainData(samples);const rms=Math.sqrt(samples.reduce((sum,v)=>sum+((v-128)/128)**2,0)/samples.length);this.onLevel(Math.min(1,rms*7));},60);
      const pc=new RTCPeerConnection();this.pc=pc;
      this.audio=new Audio();this.audio.autoplay=true;
      pc.ontrack=event=>{if(!alive())return;this.audio.srcObject=event.streams[0];this.audio.play().catch(()=>this.onError('Click the voice button to restart audio playback.'));};
      stream.getTracks().forEach(track=>pc.addTrack(track,stream));
      const channel=pc.createDataChannel('oai-events');this.channel=channel;
      const opened=new Promise((resolve,reject)=>{
        this.openReject=reject;
        this.openTimer=setTimeout(()=>reject(new Error('Voice connection timed out. Check your network and model access.')),35000);
        channel.onopen=()=>{clearTimeout(this.openTimer);this.openReject=null;resolve();};
        channel.onerror=()=>reject(new Error('Voice data connection failed.'));
      });
      // Attach immediately: a slow signaling request must not cause an unhandled rejection.
      opened.catch(()=>{});
      channel.onmessage=event=>{if(alive()){try{this.handle(JSON.parse(event.data),generation);}catch(error){this.onError(error.message);}}};
      channel.onclose=()=>{if(alive())this.disconnect();};
      pc.onconnectionstatechange=()=>{if(alive()&&['failed','disconnected'].includes(pc.connectionState)){this.disconnect();this.api.pause().catch(()=>{});this.onError('Voice connection lost. Desktop work paused. Start talking to reconnect.');}};
      const offer=await pc.createOffer();await pc.setLocalDescription(offer);
      const answer=await this.api.connectVoice(offer.sdp);
      if(!alive())return;
      await pc.setRemoteDescription({type:'answer',sdp:answer});await opened;
      if(!alive())return;
      this.connected=true;this.connecting=false;this.onStatus('listening');
    }catch(error){if(alive()){this.disconnect();this.onError(error.message);}}
  }
  handle(event,generation){
    if(event.type==='response.created')this.responseTurns.set(event.response.id,this.turn);
    if(event.type==='error'){this.onError(event.error?.message||'Voice service error');return;}
    if(event.type==='input_audio_buffer.speech_started'){this.turn++;this.onStatus('hearing');this.api.pause().catch(error=>this.onError(error.message));}
    if(event.type==='input_audio_buffer.speech_stopped')this.onStatus('thinking');
    if(event.type==='conversation.item.input_audio_transcription.completed')this.onTranscript('You',event.transcript);
    if(event.type==='response.output_audio_transcript.done')this.onTranscript('Aer',event.transcript);
    if(event.type==='output_audio_buffer.started')this.onStatus('speaking');
    if(event.type==='output_audio_buffer.stopped')this.onStatus('listening');
    if(event.type==='response.done'){
      const responseTurn=this.responseTurns.get(event.response?.id);
      this.responseTurns.delete(event.response?.id);
      const calls=event.response?.output?.filter(item=>item.type==='function_call')||[];
      if(event.response?.status==='completed'&&responseTurn===this.turn)for(const call of calls)this.executeTool(call,generation,this.turn).catch(error=>this.onError(error.message));
      if(!calls.length&&event.response?.status==='failed')this.onError(event.response.status_details?.error?.message||'The voice response failed.');
    }
  }
  async executeTool(call,generation,turn){
    let result;
    try{
      if(call.name==='stop_task'){await this.api.pause();result={ok:true,message:'Desktop actions stopped.'};}
      else if(call.name==='run_desktop_task'){const {task}=JSON.parse(call.arguments);this.onStatus('working');result=await this.api.run(task);}
      else throw new Error('Unsupported voice tool');
    }catch(error){result={ok:false,message:error.message};}
    if(generation!==this.generation)return;
    this.send({type:'conversation.item.create',item:{type:'function_call_output',call_id:call.call_id,output:JSON.stringify(result)}});
    if(turn===this.turn){this.send({type:'response.create'});this.onStatus('listening');}
  }
  disconnect(){
    ++this.generation;this.connected=false;this.connecting=false;
    this.responseTurns.clear();
    clearTimeout(this.openTimer);this.openReject?.(new Error('Voice disconnected'));this.openReject=null;
    clearInterval(this.meter);this.stream?.getTracks().forEach(track=>track.stop());this.stream=null;
    this.channel?.close();this.channel=null;this.pc?.close();this.pc=null;
    if(this.audio){this.audio.pause();this.audio.srcObject=null;this.audio=null;}
    this.context?.close().catch(()=>{});this.context=null;this.onLevel(0);this.onStatus('off');
  }
}
