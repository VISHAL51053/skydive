const {app,BrowserWindow,ipcMain,globalShortcut,session,screen,safeStorage,shell}=require('electron');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const {DesktopBridge}=require('./bridge.cjs');
const {OpenAIProvider,GrokProvider,createVoiceCall,checkConnection}=require('./provider.cjs');
const {Agent}=require('./agent.cjs');
const {LocalRuntime}=require('./local-runtime.cjs');
const {LocalSpeech}=require('./local-speech.cjs');
const {Knowledge}=require('./knowledge.cjs');
const {LocalProvider,isKnowledgeQuestion,answerArithmetic}=require('./local-provider.cjs');
if(process.env.AER_TEST_USER_DATA)app.setPath('userData',process.env.AER_TEST_USER_DATA);
if(!process.env.AER_TEST_USER_DATA&&!app.requestSingleInstanceLock()){app.quit();process.exit(0);}
let win,overlay,agent,reviewPending,voiceController,compact=false;
app.on('second-instance',()=>{if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();}});
const bridge=new DesktopBridge();
const runtime=new LocalRuntime(),speech=new LocalSpeech(),knowledge=new Knowledge();
let answerController,knowledgeTimer;
let config={model:'gpt-6.3-astra',voiceModel:'gpt-realtime-2.1',voice:'marin',monitor:0,speed:'balanced'};
let savedKey='';
config={...config,provider:'local',localModel:'qwen3-vl:2b-instruct',localVoice:'af_heart',language:'en',dailyKnowledge:true};
const settings=()=>({...config,key:savedKey||(config.provider==='grok'?process.env.XAI_API_KEY:process.env.OPENAI_API_KEY)});
const emit=event=>{if(win&&!win.isDestroyed())win.webContents.send('aer:event',event);};
const file=join(__dirname,'../ui/index.html');
function stop(reason){voiceController?.abort();voiceController=null;answerController?.abort();speech.cancel();agent?.stop(reason);if(reviewPending){reviewPending(false);reviewPending=null;}emit({type:'stop-all'});}
function setCompact(value){
  compact=Boolean(value);const area=screen.getPrimaryDisplay().workArea;
  win.setMinimumSize(compact?420:780,compact?166:600);
  if(compact)win.setBounds({x:area.x+area.width-490,y:area.y+area.height-210,width:460,height:180});
  else {win.setSize(1060,760);win.center();}
  win.setAlwaysOnTop(compact,'floating');emit({type:'compact',value:compact});
}
function annotate(action){
  overlay?.close();const point=screen.screenToDipPoint({x:action.x,y:action.y});
  const display=screen.getDisplayNearestPoint(point);
  overlay=new BrowserWindow({x:display.bounds.x,y:display.bounds.y,width:display.bounds.width,height:display.bounds.height,transparent:true,frame:false,focusable:false,alwaysOnTop:true,skipTaskbar:true,webPreferences:{preload:join(__dirname,'overlay-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  overlay.setIgnoreMouseEvents(true);overlay.setContentProtection(true);
  overlay.loadFile(join(__dirname,'../ui/overlay.html'));
  const current=overlay;current.webContents.once('did-finish-load',()=>current.webContents.send('annotation',{x:point.x-display.bounds.x,y:point.y-display.bounds.y,text:action.text}));
  setTimeout(()=>{if(!current.isDestroyed())current.close();},6000);
}
function review(action,signal){
  win.show();win.focus();emit({type:'review',summary:action.summary||action.type});
  return new Promise(resolve=>{
    const done=value=>{signal.removeEventListener('abort',cancel);if(reviewPending===done)reviewPending=null;emit({type:'review-end'});resolve(value);};
    const cancel=()=>done(false);reviewPending=done;signal.addEventListener('abort',cancel,{once:true});
  });
}
app.whenReady().then(()=>{
  const configFile=join(app.getPath('userData'),'aer-settings.json');
  try{const disk=JSON.parse(fs.readFileSync(configFile,'utf8'));config={...config,...disk.config};if(disk.key&&safeStorage.isEncryptionAvailable())savedKey=safeStorage.decryptString(Buffer.from(disk.key,'base64'));}catch{}
  // Migrate the original thinking-only default, which times out on this CPU.
  if(config.localModel==='qwen3-vl:4b')config.localModel='qwen3-vl:2b-instruct';
  const cloudSetup=process.argv.includes('--setup-openai');
  if(cloudSetup)config.provider='openai';
  const grokSetup=process.argv.includes('--setup-grok');
  if(grokSetup)config.provider='grok';
  const freeSetup=process.argv.includes('--setup-free');
  if(freeSetup)config.provider='local';
  win=new BrowserWindow({width:1060,height:760,minWidth:780,minHeight:600,backgroundColor:'#f6f8fc',title:'Aer — Desktop companion',autoHideMenuBar:true,webPreferences:{preload:join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
  win.setContentProtection(true);
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(event)=>event.preventDefault());
  const trusted=wc=>wc===win.webContents;
  session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>callback(trusted(wc)&&permission==='media'&&details.mediaTypes?.every(type=>type==='audio')));
  session.defaultSession.setPermissionCheckHandler((wc,permission)=>trusted(wc)&&permission==='media');
  const handle=(name,fn)=>ipcMain.handle(name,async(event,...args)=>{
    if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==pathToFileURL(file).href)throw new Error('Untrusted IPC sender');
    try{return {ok:true,value:await fn(...args)};}catch(error){return {ok:false,error:error.message};}
  });
  const local=new LocalProvider({settings,runtime,knowledge});
  const cloud=new OpenAIProvider(settings),grok=new GrokProvider(settings);
  agent=new Agent({bridge,provider:{next:input=>(config.provider==='local'?local:config.provider==='grok'?grok:cloud).next(input)},emit,review,annotate,settings});
  bridge.on('takeover',()=>{if(agent.run&&!reviewPending&&!win.isFocused())agent.stop('Paused because you used the mouse or keyboard');});
  bridge.on('emergency',()=>stop('Emergency stop'));
  bridge.on('hookError',()=>{stop('Input monitoring unavailable');emit({type:'state',state:'error',message:'Windows input monitoring failed. Desktop control has stopped.'});});
  handle('aer:config',()=>({config,hasKey:Boolean(settings().key),knowledge:knowledge.status(),cloudSetup,grokSetup,freeSetup}));
  handle('aer:check-connection',input=>{
    if(!input||typeof input!=='object'||(input.key!==undefined&&typeof input.key!=='string'))throw new Error('Invalid connection settings');
    return checkConnection({provider:config.provider,key:input.key?.trim()||settings().key,model:input.model,voiceModel:input.voiceModel});
  });
  handle('aer:status',async()=>{
    // Independent services must not prevent Settings or typed requests from loading.
    const [native,local,speechStatus]=await Promise.all([
      bridge.request({op:'status'}).catch(error=>({displays:[],error:error.message})),
      config.provider==='local'?runtime.status():Promise.resolve({skipped:true}),config.provider==='local'?speech.request({op:'status'}).catch(error=>({ready:false,error:error.message})):Promise.resolve({skipped:true})
    ]);
    return {config,hasKey:Boolean(settings().key),platform:process.platform,native,local,speech:speechStatus,knowledge:knowledge.status()};
  });
  handle('aer:settings',async input=>{
    if(agent.run)throw new Error('Stop the current task before changing settings.');
    if(!input||typeof input!=='object')throw new Error('Invalid settings');
    if(!['local','openai','grok'].includes(input.provider))throw new Error('Invalid provider');
    if(!/^[a-zA-Z0-9_.:-]{1,100}$/.test(input.localModel)||/cloud/i.test(input.localModel))throw new Error('Choose a local model name');
    if(!['af_heart','af_bella','am_adam','bf_emma','bm_george'].includes(input.localVoice))throw new Error('Invalid local voice');
    if(!['en','hi','auto'].includes(input.language))throw new Error('Invalid recognition language');
    for(const key of ['model','voiceModel'])if(typeof input[key]!=='string'||!/^[a-zA-Z0-9._:-]{1,100}$/.test(input[key]))throw new Error('Invalid model name');
    if(!['marin','cedar','alloy','coral','sage','verse'].includes(input.voice))throw new Error('Invalid voice');
    if(!Number.isInteger(input.monitor)||input.monitor<0||input.monitor>30)throw new Error('Invalid monitor');
    if(!['balanced','deliberate'].includes(input.speed))throw new Error('Invalid action speed');
    if(input.key){if(typeof input.key!=='string'||input.key.length>500)throw new Error('Invalid API key');if(!safeStorage.isEncryptionAvailable())throw new Error(`Windows credential encryption is unavailable. Use ${input.provider==='grok'?'XAI_API_KEY':'OPENAI_API_KEY'} instead.`);savedKey=input.key.trim();}
    config={model:input.model,voiceModel:input.voiceModel,voice:input.voice,monitor:input.monitor,speed:input.speed,provider:input.provider,localModel:input.localModel,localVoice:input.localVoice,language:input.language,dailyKnowledge:input.dailyKnowledge===true};
    const encrypted=savedKey?safeStorage.encryptString(savedKey).toString('base64'):undefined;
    fs.writeFileSync(configFile,JSON.stringify({config,key:encrypted}));return {hasKey:Boolean(settings().key),config};
  });
  handle('aer:run',async task=>{
    if(typeof task!=='string'||!task.trim()||task.length>8000)throw new Error('Enter a request between 1 and 8000 characters.');
    answerController?.abort();agent.stop('Changed direction');
      if(config.provider==='local'&&answerArithmetic(task)){const message=answerArithmetic(task);emit({type:'task',task});emit({type:'reply',text:message,sources:[]});emit({type:'state',state:'done',message:'Answered locally'});return {ok:true,message,sources:[]};}
      if(config.provider==='local'&&isKnowledgeQuestion(task)){
      const controller=new AbortController();answerController=controller;emit({type:'task',task});emit({type:'state',state:'thinking',message:'Checking local knowledge'});
      try{const result=await local.answer(task,controller.signal);controller.signal.throwIfAborted();emit({type:'reply',text:result.message,sources:result.sources});emit({type:'state',state:'done',message:'Answered locally'});return result;}
      catch(error){if(controller.signal.aborted)return {ok:false,message:'Stopped'};emit({type:'state',state:'error',message:error.message});return {ok:false,message:error.message};}
      finally{if(answerController===controller)answerController=null;}
    }
    if(config.provider!=='local'&&!settings().key)throw new Error(`Add your ${config.provider==='grok'?'Grok':'OpenAI'} API key in Settings first.`);
    setCompact(true);return agent.execute(task);
  });
  handle('aer:stop',()=>stop('Stopped by you'));
  handle('aer:pause',()=>{answerController?.abort();speech.cancel();agent.stop('Listening to your update');});
  handle('aer:transcribe',audio=>{if(config.provider!=='local')throw new Error('Local speech is not selected');if(typeof audio!=='string'||audio.length>5500000||!/^[A-Za-z0-9+/=]+$/.test(audio))throw new Error('Invalid audio');return speech.request({op:'transcribe',audio,language:config.language});});
  handle('aer:speak',text=>{if(config.provider!=='local')throw new Error('Local speech is not selected');if(typeof text!=='string'||text.length>1200||!text.trim())throw new Error('Invalid speech text');return speech.request({op:'speak',text,voice:config.localVoice});});
  handle('aer:local-ready',async()=>{const state=await speech.request({op:'status'});if(!state.ready)throw new Error('Local speech files are not ready. Run npm run setup:local.');return state;});
  handle('aer:knowledge-refresh',async()=>{const result=await knowledge.refresh(true);emit({type:'knowledge',status:result});return result;});
  handle('aer:open-source',async url=>{if(typeof url!=='string'||!knowledge.cache.entries.some(entry=>entry.url===url))throw new Error('Unknown source');const parsed=new URL(url);if(parsed.protocol!=='https:')throw new Error('Invalid source URL');await shell.openExternal(url);});
  handle('aer:review',approved=>{reviewPending?.(approved===true);});
  handle('aer:compact',()=>setCompact(!compact));
  handle('aer:capture',()=>bridge.request({op:'capture',monitor:config.monitor}));
  handle('aer:voice',async sdp=>{
    if(config.provider==='local')throw new Error('Cloud speech is disabled in local mode');
    if(config.provider==='grok')throw new Error('Grok desktop requests are supported, but Grok cloud voice is not available in Aer. Use local voice or select OpenAI for cloud voice.');
    if(typeof sdp!=='string'||sdp.length>100000||!sdp.startsWith('v=0'))throw new Error('Invalid voice offer');
    voiceController?.abort();const controller=new AbortController();voiceController=controller;
    try{return await createVoiceCall(sdp,settings(),controller.signal);}finally{if(voiceController===controller)voiceController=null;}
  });
  win.loadFile(file);
  const refresh=()=>{if(config.dailyKnowledge&&!process.env.AER_TEST_USER_DATA)knowledge.refresh().then(status=>emit({type:'knowledge',status})).catch(error=>emit({type:'knowledge-error',message:error.message}));};
  refresh();knowledgeTimer=setInterval(refresh,3600000);
  globalShortcut.register('CommandOrControl+Shift+Space',()=>{win.show();win.focus();emit({type:'toggle-voice'});});
  globalShortcut.register('CommandOrControl+Shift+Escape',()=>stop('Emergency stop'));
  win.on('closed',()=>{stop('Window closed');bridge.stop();overlay?.close();app.quit();});
});
app.on('will-quit',()=>{clearInterval(knowledgeTimer);globalShortcut.unregisterAll();bridge.stop();speech.stop();runtime.stop();});
app.on('window-all-closed',()=>app.quit());
