import {LocalVoiceSession} from './local-voice.js';

const $=id=>document.getElementById(id);
let status=null,busy=false,toastTimer,voice,streamingAssistantRow=null;
let compactLayout=matchMedia('(max-width:760px)').matches;

function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5500);}
function scrollToLatest(){const area=$('chat-scroll');area.scrollTo({top:area.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
function updateComposer(){
  $('send').disabled=busy||!$('command').value.trim();
  $('stop').hidden=!(busy||voice?.busy||voice?.playing);
}
function appendMessage(role,text,sources=[],isError=false){
  if(!text)return null;
  $('welcome').hidden=true;document.body.classList.add('has-conversation');
  const item=document.createElement('li');item.className=`message-row ${role}${isError?' error':''}`;
  const label=document.createElement('span');label.className='message-label';label.textContent=role==='user'?'You':'Aer';
  const content=document.createElement('div');content.className='message-content';
  const body=document.createElement('div');body.className='message-body';body.textContent=text;content.append(body);
  if(sources.length){
    const citations=document.createElement('div');citations.className='citations';
    for(const source of sources){
      const button=document.createElement('button');button.type='button';button.className='citation';
      button.textContent=source.title||source.source||'Source';
      button.title=`${source.source||'Source'} - ${source.publishedAt?new Date(source.publishedAt).toLocaleDateString():'Publication date unavailable'}`;
      if(!source.url)button.disabled=true;
      else button.addEventListener('click',()=>window.aer.openSource(source.url).catch(error=>toast(error.message)));
      citations.append(button);
    }
    content.append(citations);
  }
  item.append(label,content);$('messages').append(item);scrollToLatest();return item;
}
function appendAssistantDelta(text){
  if(!text)return;
  if(!streamingAssistantRow)streamingAssistantRow=appendMessage('assistant',text);
  else streamingAssistantRow.querySelector('.message-body').textContent+=text;
  $('chat-scroll').scrollTop=$('chat-scroll').scrollHeight;
}
function setConnection(value){
  const model=value?.gemini?.model||status?.config?.geminiModel;
  const available=value?.gemini?.available===true;
  $('connection').classList.toggle('ready',available);$('connection').classList.toggle('offline',!available);
  $('connection-label').textContent=available?`Gemini · ${model}`:'Gemini key not configured';
  $('connection').title=available?`Connected to Gemini model ${model}`:'Set GEMINI_API_KEY in the local .env file and restart Aer.';
  if(value?.speech?.ready===false)$('voice-button').title='Local voice files are not ready. Run npm run setup:local.';
}
function showKnowledge(value){
  if(!value)return;
  const fresh=value.sources?.filter(source=>source.lastSuccess).length||0;
  $('daily-knowledge').checked=status?.config?.dailyKnowledge!==false;
  $('daily-knowledge').title=`${value.count||0} cached entries across ${fresh} recently refreshed feeds.`;
}
function setSidebar(open){
  const mobile=matchMedia('(max-width:760px)').matches;
  if(mobile){document.body.classList.toggle('sidebar-open',open);$('sidebar-scrim').hidden=!open;}
  else{document.body.classList.toggle('sidebar-collapsed',!open);document.body.classList.remove('sidebar-open');$('sidebar-scrim').hidden=true;}
  document.querySelectorAll('.sidebar-toggle').forEach(button=>button.setAttribute('aria-expanded',String(open)));
}
function closeSidebar(){if(matchMedia('(max-width:760px)').matches)setSidebar(false);}
function showSettings(){
  if(!status)return;
  closeSidebar();const c=status.config;
  $('gemini-model').value=c.geminiModel||'gemini-3.5-flash-lite';$('local-voice').value=c.localVoice||'af_heart';$('language').value=c.language||'en';$('daily-knowledge').checked=c.dailyKnowledge!==false;
  $('settings-error').textContent='';$('settings-dialog').showModal();$('gemini-model').focus();
}
function toggleSidebar(){
  const mobile=matchMedia('(max-width:760px)').matches;
  const open=mobile?document.body.classList.contains('sidebar-open'):!document.body.classList.contains('sidebar-collapsed');
  setSidebar(!open);
}
function voiceStatus(state,message){
  const active=state!=='off'&&state!=='error';
  $('voice-button').setAttribute('aria-pressed',String(active));$('voice-button').classList.toggle('active',active);
  $('voice-button').setAttribute('aria-label',active?'Stop local voice input':'Start voice input');
  $('voice-label').textContent=state==='connecting'?'Starting...':state==='error'?'Voice':active?'Listening':'Voice';
  const phrases={off:'Aer can make mistakes. Check important information.',connecting:'Starting local voice...',listening:'Listening on this PC',hearing:'Listening...',transcribing:'Transcribing on this PC...',working:'Aer is replying...',synthesizing:'Preparing spoken reply...',speaking:'Speaking locally...',error:message||'Voice could not start'};
  $('voice-status').textContent=phrases[state]||message||state;
  $('stop').hidden=!(busy||['transcribing','working','synthesizing','speaking'].includes(state));
}
const voiceOptions={
  api:window.aer,
  onStatus:voiceStatus,
  onTranscript:(_speaker,text)=>{appendMessage('user',text);$('chat-status').textContent='';updateComposer();},
  onLevel:level=>document.body.style.setProperty('--voice-level',String(level)),
  onError:message=>toast(message)
};
voice=new LocalVoiceSession(voiceOptions);

async function submitChat(text){
  const message=String(text||'').trim();if(!message||busy)return;
  appendMessage('user',message);$('command').value='';$('command').style.height='auto';$('chat-status').textContent='Thinking with Gemini...';busy=true;updateComposer();
  try{
    const result=await window.aer.run(message);
    if(!result.ok&&result.message!=='Response cancelled.')$('chat-status').textContent='';
  }catch(error){$('chat-status').textContent='';appendMessage('assistant',error.message,[],true);}
  finally{busy=false;updateComposer();}
}
async function toggleVoice(){
  if(voice.connected||voice.connecting){voice.disconnect();await window.aer.pause();return;}
  if(!status){toast('Aer is still connecting.');return;}
  await voice.connect();
}
async function refreshStatus(){
  try{const value=await window.aer.status();status={...status,...value};setConnection(value);showKnowledge(value.knowledge);}
  catch(error){$('connection').classList.add('offline');$('connection-label').textContent='Gemini status unavailable';$('connection').title=error.message;}
}

$('command-form').addEventListener('submit',event=>{event.preventDefault();submitChat($('command').value);});
$('command').addEventListener('input',()=>{const input=$('command');input.style.height='auto';input.style.height=Math.min(input.scrollHeight,190)+'px';updateComposer();});
$('command').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();$('command-form').requestSubmit();}});
$('voice-button').addEventListener('click',()=>toggleVoice().catch(error=>toast(error.message)));
$('stop').addEventListener('click',async()=>{voice.disconnect();try{await window.aer.stop();}catch(error){toast(error.message);}busy=false;$('chat-status').textContent='Stopped';updateComposer();});
$('new-chat').addEventListener('click',async()=>{
  voice.disconnect();busy=false;streamingAssistantRow=null;$('messages').replaceChildren();$('welcome').hidden=false;document.body.classList.remove('has-conversation');$('chat-status').textContent='';$('command').value='';$('command').style.height='auto';updateComposer();closeSidebar();$('command').focus();
  try{await window.aer.clearChat();}catch(error){toast(error.message);}
});
document.querySelectorAll('[data-suggestion]').forEach(button=>button.addEventListener('click',()=>submitChat(button.dataset.suggestion)));
$('settings-button').addEventListener('click',showSettings);$('model-button').addEventListener('click',showSettings);$('close-settings').addEventListener('click',()=>$('settings-dialog').close());
$('settings-dialog').addEventListener('click',event=>{if(event.target===$('settings-dialog'))$('settings-dialog').close();});
document.querySelectorAll('.sidebar-toggle').forEach(button=>button.addEventListener('click',toggleSidebar));
$('sidebar-scrim').addEventListener('click',()=>setSidebar(false));
window.addEventListener('resize',()=>{
  const nextCompact=matchMedia('(max-width:760px)').matches;
  if(nextCompact!==compactLayout){compactLayout=nextCompact;setSidebar(!nextCompact);}
});
window.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!$('settings-dialog').open){event.preventDefault();$('new-chat').click();}
  if(event.key==='Escape'&&document.body.classList.contains('sidebar-open')){event.preventDefault();setSidebar(false);}
});
$('settings-form').addEventListener('submit',async event=>{
  event.preventDefault();$('settings-error').textContent='';
  try{
    if(busy)throw new Error('Stop the current reply before changing settings.');
    voice.disconnect();await window.aer.pause();
    const result=await window.aer.saveSettings({geminiModel:$('gemini-model').value.trim(),localVoice:$('local-voice').value,language:$('language').value,dailyKnowledge:$('daily-knowledge').checked});
    status={...status,...result};$('settings-dialog').close();await refreshStatus();toast('Settings saved.');
  }catch(error){$('settings-error').textContent=error.message;}
});

window.aer.onEvent(event=>{
  if(event.type==='reply'){
    streamingAssistantRow=null;appendMessage('assistant',event.text,event.sources||[]);$('chat-status').textContent='';
  }else if(event.type==='reply-delta'){
    appendAssistantDelta(event.text);
  }else if(event.type==='state'){
    if(event.state==='thinking'){$('chat-status').textContent=event.message||'Thinking with Gemini...';busy=true;updateComposer();}
    if(event.state==='done'||event.state==='ready'){$('chat-status').textContent='';busy=false;streamingAssistantRow=null;updateComposer();}
    if(event.state==='error'){$('chat-status').textContent='';busy=false;streamingAssistantRow=null;updateComposer();appendMessage('assistant',event.message||'Something went wrong.',[],true);}
  }else if(event.type==='stop-all'){
    voice.disconnect();busy=false;streamingAssistantRow=null;$('chat-status').textContent=event.message||'Stopped';updateComposer();
  }else if(event.type==='toggle-voice')toggleVoice().catch(error=>toast(error.message));
  else if(event.type==='knowledge'&&status){status.knowledge=event.status;showKnowledge(event.status);}
  else if(event.type==='knowledge-error')toast(event.message);
});

window.aer.config().then(value=>{
  status=value;showKnowledge(value.knowledge);$('daily-knowledge').checked=value.config.dailyKnowledge!==false;refreshStatus();setInterval(refreshStatus,5000);
}).catch(error=>{$('connection-label').textContent='Gemini status unavailable';$('connection').classList.add('offline');toast(error.message);});
setSidebar(!compactLayout);
window.addEventListener('beforeunload',()=>voice.disconnect());
updateComposer();
