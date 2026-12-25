import {VoiceSession} from './voice.js';
import {LocalVoiceSession} from './local-voice.js';
const $=id=>document.getElementById(id);
let status,toastTimer;
const bars=Array.from({length:29},(_,i)=>{const bar=document.createElement('i');bar.style.height=(8+Math.sin(i/28*Math.PI)*22)+'px';$('wave').append(bar);return bar;});
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,6500);}
function addEntry(speaker,text,elapsed){
  if(!text)return;$('activity').querySelector('.empty-activity')?.remove();
  const li=document.createElement('li');
  if(speaker==='Step'){li.className='action-entry';const content=document.createElement('span');content.textContent=text;li.append(content);if(elapsed){const time=document.createElement('time');time.textContent=(elapsed/1000).toFixed(1)+'s';li.append(time);}}
  else {const label=document.createElement('span');label.className='speaker';label.textContent=speaker;li.append(label,document.createTextNode(text));}
  $('activity').append(li);while($('activity').children.length>80)$('activity').firstChild.remove();li.scrollIntoView({block:'nearest'});
}
let voice;
const voiceOptions={onStatus:(state,message)=>{
  const active=state!=='off'&&state!=='error';document.body.classList.toggle('voice-active',active);
  $('voice-label').textContent=state==='connecting'?'Connecting…':state==='error'?'Try again':active?'End voice':'Start talking';
  $('voice-status').textContent=({off:'Microphone capture is stopped',connecting:'Starting microphone capture',error:message||'Microphone could not start',listening:'Listening · interrupt anytime',hearing:'I’m listening',thinking:'Thinking',speaking:'Speaking',working:'Working · speak to steer'})[state]||state;
  $('voice-button').setAttribute('aria-pressed',String(active));
  if(state==='transcribing')$('voice-status').textContent='Transcribing on your PC';
  if(state==='synthesizing')$('voice-status').textContent='Preparing your spoken reply';
  if(state==='speaking'&&status?.config.provider==='local')$('voice-status').textContent='Speaking · listening paused';
  $('interrupt-reply').hidden=!(status?.config.provider==='local'&&['transcribing','working','speaking','synthesizing'].includes(state));
  if(status?.config.provider==='local'&&state==='working')$('voice-status').textContent='Working · use Interrupt reply to speak again';
},onTranscript:addEntry,onLevel:level=>bars.forEach((bar,i)=>{bar.style.height=(8+Math.sin(i/28*Math.PI)*(22+level*40)*(level?(.55+Math.random()*.45):1))+'px';}),onError:message=>{toast(message);addEntry('Voice',message);}};
voice=new LocalVoiceSession(voiceOptions);
function selectVoice(){voice.disconnect();voice=status.config.provider==='local'?new LocalVoiceSession(voiceOptions):new VoiceSession(voiceOptions);}
async function toggleVoice(){
  if(voice.connected||voice.connecting){voice.disconnect();await window.aer.stop();return;}
  if(!status){toast('Desktop setup is still loading.');return;}
  if(status.config.provider==='grok'){toast('Grok cloud voice is not supported. Use local voice or select OpenAI for cloud voice.');return;}
  if(status.config.provider!=='local'&&!status.hasKey){openSettings();toast('Add an API key to enable cloud speech.');return;}
  await voice.connect();
}
function openSettings(){if(document.body.classList.contains('compact'))window.aer.compact();$('settings-dialog').showModal();$('provider').focus();}
function fillSettings(){
  if(!status)return;const c=status.config;
  $('model').value=c.model;$('voice-model').value=c.voiceModel;$('voice').value=c.voice;$('speed').value=c.speed;
  $('provider').value=c.provider;$('local-model').value=c.localModel;$('local-voice').value=c.localVoice;$('language').value=c.language;$('daily-knowledge').checked=c.dailyKnowledge;providerFields();
  $('monitor').replaceChildren();for(const d of status.native?.displays||[]){const o=document.createElement('option');o.value=d.id;o.textContent=`Display ${d.id+1} — ${d.width} × ${d.height}${d.primary?' (primary)':''}`;$('monitor').append(o);}
  if(!$('monitor').options.length){const o=document.createElement('option');o.value=c.monitor;o.textContent='Display '+(c.monitor+1);$('monitor').append(o);}
  $('monitor').value=String(c.monitor);
  const name=c.provider==='grok'?'Grok':c.provider==='openai'?'OpenAI':'Local';
  $('key-note').textContent=status.hasKey?`${name} API key configured. Leave blank to keep it. Encrypted locally with Windows.`:'Encrypted with your Windows account. A cloud API key is needed for live desktop actions.';
  $('connection').textContent=c.provider==='local'?'Local mode':status.hasKey?`${name} key configured`:`${name} API key needed`;$('connection').classList.toggle('ready',c.provider==='local'||status.hasKey);
  showKnowledge(status.knowledge);
}
function providerFields(){const provider=$('provider').value;const local=provider==='local';$('local-settings').hidden=!local;$('cloud-settings').hidden=local;const name=provider==='grok'?'Grok (xAI)':'OpenAI';$('api-key-label').textContent=`${name} API key`;$('test-connection').textContent=`Test ${name} connection`;if(provider==='grok'&&$('model').value==='gpt-6.3-astra')$('model').value='grok-4';if(provider==='openai'&&$('model').value==='grok-4')$('model').value='gpt-6.3-astra';$('privacy-note').textContent=local?'Audio, screenshots and inference stay on this PC. Public feeds refresh daily while Aer is open, with catch-up on launch. This is a source library, not model retraining or complete web knowledge.':provider==='grok'?'Cloud mode sends screenshots and task text to xAI. Grok cloud voice is not supported; local voice remains available. API usage is billed separately.':'Cloud mode sends audio and screenshots to OpenAI. API usage is billed separately. Knowledge answers from the local index are available in local mode.';}
function showKnowledge(value){if(!value)return;const successful=value.sources.filter(s=>s.lastSuccess),failed=value.sources.filter(s=>s.error);const latest=successful.map(s=>s.lastSuccess).sort().at(-1);$('knowledge-status').textContent=`${value.count} source entries${latest?' · '+new Date(latest).toLocaleDateString():''}${failed.length?' · '+failed.length+' refresh errors':''}`;$('knowledge-status').title=value.sources.map(s=>`${s.name}: ${s.error||s.lastSuccess||'not refreshed'}`).join('\n');}
$('provider').onchange=providerFields;
$('use-free-local').onclick=()=>{$('provider').value='local';providerFields();$('provider').focus();toast('Local mode selected. Save settings to apply. No API key is needed.');};
let connectionRevision=0;
for(const id of ['api-key','model','voice-model'])$(id).addEventListener('input',()=>{connectionRevision++;$('connection-result').textContent='Settings changed. Test the connection again.';});
$('test-connection').onclick=async()=>{
  const button=$('test-connection'),revision=connectionRevision;button.disabled=true;$('connection-result').textContent='Checking cloud key and model access...';
  try{const result=await window.aer.checkConnection({key:$('api-key').value,model:$('model').value.trim(),voiceModel:$('voice-model').value.trim()});if(revision===connectionRevision)$('connection-result').textContent=result.message;}
  catch(error){if(revision===connectionRevision)$('connection-result').textContent=error.message;}
  finally{button.disabled=false;}
};
$('interrupt-reply').onclick=()=>voice.interrupt?.();
$('refresh-knowledge').onclick=async()=>{const button=$('refresh-knowledge');button.disabled=true;try{const result=await window.aer.refreshKnowledge();showKnowledge(result);toast(result.sources.some(s=>s.error)?'Some sources could not refresh. Hover the knowledge status for details.':'Knowledge sources refreshed.');}catch(error){toast(error.message);}finally{button.disabled=false;}};
$('settings-button').onclick=openSettings;$('close-settings').onclick=()=>$('settings-dialog').close();
$('voice-button').onclick=()=>toggleVoice().catch(error=>toast(error.message));
$('stop').onclick=async()=>{voice.disconnect();await window.aer.stop();};
$('compact').onclick=()=>window.aer.compact();
$('settings-form').onsubmit=async event=>{
  event.preventDefault();$('settings-error').textContent='';
  try{voice.disconnect();await window.aer.pause();const result=await window.aer.saveSettings({provider:$('provider').value,localModel:$('local-model').value.trim(),localVoice:$('local-voice').value,language:$('language').value,dailyKnowledge:$('daily-knowledge').checked,key:$('api-key').value,model:$('model').value.trim(),voiceModel:$('voice-model').value.trim(),voice:$('voice').value,speed:$('speed').value,monitor:Number($('monitor').value)});status={...status,...result};$('api-key').value='';fillSettings();selectVoice();$('settings-dialog').close();toast('Settings saved. Start talking to use the new settings.');}catch(error){$('settings-error').textContent=error.message;}
};
$('command-form').onsubmit=async event=>{
  event.preventDefault();const task=$('command').value.trim();if(!task)return;
  if(!status){toast('Desktop setup is still loading.');return;}
  if(status.config.provider!=='local'&&!status.hasKey){openSettings();toast('Add an API key to run cloud requests.');return;}
  $('command').value='';try{await window.aer.run(task);}catch(error){toast(error.message);}
};
$('preview-button').onclick=async()=>{
  $('preview-button').disabled=true;
  try{const frame=await window.aer.capture();showFrame(frame);}catch(error){toast(error.message);}finally{$('preview-button').disabled=false;}
};
function showFrame(frame){$('screen-image').src='data:image/jpeg;base64,'+frame.image;$('screen-image').hidden=false;$('screen-empty').hidden=true;}
$('clear').onclick=()=>{$('activity').replaceChildren();};
$('approve').onclick=()=>window.aer.review(true);$('reject').onclick=()=>window.aer.review(false);
if(window.aer){window.aer.onEvent(event=>{
  switch(event.type){
    case 'state':$('state-title').textContent=({observing:'Looking',thinking:'Thinking',acting:'Working',done:'Done',stopped:'Paused',error:'Needs your attention',review:'Your review'})[event.state]||event.state;$('state-detail').textContent=event.message;$('state-dot').className='state-dot '+(['observing','thinking','acting'].includes(event.state)?'busy':event.state==='error'?'error':'');if(event.state==='error'||event.state==='stopped')addEntry('Aer',event.message);break;
    case 'frame':showFrame(event);break;
    case 'task':addEntry('Request',event.task);break;
    case 'reply':addEntry('Aer',event.text);for(const source of event.sources||[]){addEntry('Source',`${source.source} · Published: ${source.publishedAt?new Date(source.publishedAt).toLocaleDateString():'unknown'} · Retrieved: ${new Date(source.retrievedAt).toLocaleDateString()}`);const link=document.createElement('button');link.className='text-button';link.textContent=source.title;link.onclick=()=>window.aer.openSource(source.url).catch(error=>toast(error.message));$('activity').lastElementChild.append(document.createElement('br'),link);}break;
    case 'knowledge':if(status)status.knowledge=event.status;showKnowledge(event.status);break;
    case 'action':addEntry('Step',event.summary,event.elapsed);break;
    case 'compact':document.body.classList.toggle('compact',event.value);break;
    case 'stop-all':voice.disconnect();break;
    case 'toggle-voice':toggleVoice().catch(error=>toast(error.message));break;
    case 'review':$('review-summary').textContent=event.summary;$('review-panel').hidden=false;$('approve').focus();break;
    case 'review-end':$('review-panel').hidden=true;break;
  }
});window.aer.config().then(value=>{
  status=value;fillSettings();selectVoice();
  if(value.cloudSetup||value.grokSetup||value.freeSetup)openSettings();
  // Populate service diagnostics separately: a broken microphone/native bridge
  // must never disable text entry or access to Settings.
  window.aer.status().then(value=>{status={...value,config:status.config,hasKey:status.hasKey};fillSettings();if(value.native?.error)addEntry('Setup','Desktop control: '+value.native.error);if(value.speech?.error||value.speech?.ready===false)addEntry('Setup','Voice: '+(value.speech.error||'Local speech files or packages are missing. Run npm run setup:local.'));}).catch(error=>addEntry('Setup',error.message));
}).catch(error=>{toast(error.message);$('connection').textContent='Desktop unavailable';});}
else {$('connection').textContent='Desktop app required';$('voice-button').disabled=true;toast('Launch Aer with npm start to enable desktop and voice access.');}
window.addEventListener('beforeunload',()=>voice.disconnect());
