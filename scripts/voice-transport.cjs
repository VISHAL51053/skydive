const {_electron:electron}=require('playwright');const {join}=require('node:path');const assert=require('node:assert/strict');
(async()=>{
  const application=await electron.launch({args:['.','--use-fake-device-for-media-stream'],env:{...process.env,OPENAI_API_KEY:'',AER_TEST_USER_DATA:join(process.cwd(),'artifacts/voice-test-user-data')},timeout:30000});
  try{
    const page=await application.firstWindow();await page.getByText('Local mode',{exact:true}).waitFor();
    const result=await page.evaluate(async()=>{
      const {VoiceSession}=await import('./voice.js');const errors=[],states=[];
      const remote=new RTCPeerConnection();const audioContext=new AudioContext();
      const destination=audioContext.createMediaStreamDestination();const tone=audioContext.createOscillator();const gain=audioContext.createGain();gain.gain.value=0;
      tone.connect(gain).connect(destination);tone.start();await audioContext.resume();
      destination.stream.getTracks().forEach(track=>remote.addTrack(track,destination.stream));
      let channel,receivedTrack=false;remote.ontrack=()=>receivedTrack=true;remote.ondatachannel=event=>{channel=event.channel;};
      const voice=new VoiceSession({onStatus:state=>states.push(state),onTranscript:()=>{},onLevel:()=>{},onError:error=>errors.push(error),api:{pause:async()=>{},run:async()=>({ok:true}),connectVoice:async offer=>{
        await remote.setRemoteDescription({type:'offer',sdp:offer});await remote.setLocalDescription(await remote.createAnswer());
        if(remote.iceGatheringState!=='complete')await new Promise(resolve=>{remote.onicegatheringstatechange=()=>{if(remote.iceGatheringState==='complete')resolve();};});
        return remote.localDescription.sdp;
      }}});
      try{
        await voice.connect();await new Promise(resolve=>setTimeout(resolve,800));
        const connected=voice.connected,tracks=voice.stream?.getTracks()||[];
        const stats=await remote.getStats();let audioBytes=0;stats.forEach(report=>{if(report.type==='inbound-rtp'&&report.kind==='audio')audioBytes+=report.bytesReceived;});
        const returnedAudio=Boolean(voice.audio?.srcObject?.getAudioTracks().length);
        const dataOpen=channel?.readyState==='open';voice.disconnect();
        return {connected,receivedTrack,returnedAudio,dataOpen,audioBytes,released:tracks.every(track=>track.readyState==='ended'),errors,states};
      }finally{voice.disconnect();remote.close();tone.stop();destination.stream.getTracks().forEach(track=>track.stop());await audioContext.close();}
    });
    assert.equal(result.connected,true);assert.equal(result.receivedTrack,true);assert.equal(result.returnedAudio,true);assert.equal(result.dataOpen,true);assert.ok(result.audioBytes>0);assert.equal(result.released,true);assert.deepEqual(result.errors,[]);
    console.log('PASS: real local WebRTC audio in both directions, data channel, and microphone-track release using synthetic input. No cloud transcription tested.');
  }finally{await application.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
