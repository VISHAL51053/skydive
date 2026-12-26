const {app,BrowserWindow,ipcMain,globalShortcut,session,screen,shell}=require('electron');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const {DesktopBridge}=require('./bridge.cjs');
const {Agent}=require('./agent.cjs');
const {LocalRuntime}=require('./local-runtime.cjs');
const {LocalSpeech}=require('./local-speech.cjs');
const {Knowledge}=require('./knowledge.cjs');
const {LocalProvider,isKnowledgeQuestion,answerConversation,answerArithmetic}=require('./local-provider.cjs');
if(process.env.AER_TEST_USER_DATA)app.setPath('userData',process.env.AER_TEST_USER_DATA);
if(!process.env.AER_TEST_USER_DATA&&!app.requestSingleInstanceLock()){app.quit();process.exit(0);}
let win,overlay,agent,reviewPending,compact=false;
app.on('second-instance',()=>{if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();}});
const bridge=new DesktopBridge();
const runtime=new LocalRuntime(),speech=new LocalSpeech(),knowledge=new Knowledge();
let answerController,knowledgeTimer;
let config={localModel:'qwen3-vl:2b-instruct',localVoice:'af_heart',language:'en',monitor:0,speed:'balanced',dailyKnowledge:true};
const settings=()=>config;
const emit=event=>{if(win&&!win.isDestroyed())win.webContents.send('aer:event',event);};
const file=join(__dirname,'../ui/index.html');
function stop(reason){answerController?.abort();speech.cancel();agent?.stop(reason);if(reviewPending){reviewPending(false);reviewPending=null;}emit({type:'stop-all'});}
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
  try{const disk=JSON.parse(fs.readFileSync(configFile,'utf8'));const saved=disk.config||{};config={...config,localModel:saved.localModel||config.localModel,localVoice:saved.localVoice||config.localVoice,language:saved.language||config.language,monitor:Number.isInteger(saved.monitor)?saved.monitor:config.monitor,speed:saved.speed||config.speed,dailyKnowledge:saved.dailyKnowledge!==false};}catch{}
  // Migrate the original thinking-only default, which times out on this CPU.
  if(config.localModel==='qwen3-vl:4b')config.localModel='qwen3-vl:2b-instruct';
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
  agent=new Agent({bridge,provider:local,emit,review,annotate,settings});
  bridge.on('takeover',()=>{if(agent.run&&!reviewPending&&!win.isFocused())agent.stop('Paused because you used the mouse or keyboard');});
  bridge.on('emergency',()=>stop('Emergency stop'));
  bridge.on('hookError',()=>{stop('Input monitoring unavailable');emit({type:'state',state:'error',message:'Windows input monitoring failed. Desktop control has stopped.'});});
  handle('aer:config',()=>({config,knowledge:knowledge.status()}));
  handle('aer:status',async()=>{
    // Independent services must not prevent Settings or typed requests from loading.
    const [native,local,speechStatus]=await Promise.all([
      bridge.request({op:'status'}).catch(error=>({displays:[],error:error.message})),
      runtime.status(),speech.request({op:'status'}).catch(error=>({ready:false,error:error.message}))
    ]);
    return {config,platform:process.platform,native,local,speech:speechStatus,knowledge:knowledge.status()};
  });
  handle('aer:settings',async input=>{
    if(agent.run)throw new Error('Stop the current task before changing settings.');
    if(!input||typeof input!=='object')throw new Error('Invalid settings');
    if(!/^[a-zA-Z0-9_.:-]{1,100}$/.test(input.localModel)||/cloud/i.test(input.localModel))throw new Error('Choose a local model name');
    if(!['af_heart','af_bella','am_adam','bf_emma','bm_george'].includes(input.localVoice))throw new Error('Invalid local voice');
    if(!['en','hi','auto'].includes(input.language))throw new Error('Invalid recognition language');
    if(!Number.isInteger(input.monitor)||input.monitor<0||input.monitor>30)throw new Error('Invalid monitor');
    if(!['balanced','deliberate'].includes(input.speed))throw new Error('Invalid action speed');
    config={localModel:input.localModel,localVoice:input.localVoice,language:input.language,monitor:input.monitor,speed:input.speed,dailyKnowledge:input.dailyKnowledge===true};
    fs.writeFileSync(configFile,JSON.stringify({config}));return {config};
  });
  handle('aer:run',async task=>{
    if(typeof task!=='string'||!task.trim()||task.length>8000)throw new Error('Enter a request between 1 and 8000 characters.');
    answerController?.abort();agent.stop('Changed direction');
      const conversation=answerConversation(task);
      if(conversation){emit({type:'task',task});emit({type:'reply',text:conversation,sources:[]});emit({type:'state',state:'done',message:'Answered locally'});return {ok:true,message:conversation,sources:[]};}
      if(answerArithmetic(task)){const message=answerArithmetic(task);emit({type:'task',task});emit({type:'reply',text:message,sources:[]});emit({type:'state',state:'done',message:'Answered locally'});return {ok:true,message,sources:[]};}
      if(isKnowledgeQuestion(task)){
      const controller=new AbortController();answerController=controller;emit({type:'task',task});emit({type:'state',state:'thinking',message:'Checking local knowledge'});
      try{const result=await local.answer(task,controller.signal);controller.signal.throwIfAborted();emit({type:'reply',text:result.message,sources:result.sources});emit({type:'state',state:'done',message:'Answered locally'});return result;}
      catch(error){if(controller.signal.aborted)return {ok:false,message:'Stopped'};emit({type:'state',state:'error',message:error.message});return {ok:false,message:error.message};}
      finally{if(answerController===controller)answerController=null;}
    }
    setCompact(true);return agent.execute(task);
  });
  handle('aer:stop',()=>stop('Stopped by you'));
  handle('aer:pause',()=>{answerController?.abort();speech.cancel();agent.stop('Listening to your update');});
  handle('aer:transcribe',audio=>{if(typeof audio!=='string'||audio.length>5500000||!/^[A-Za-z0-9+/=]+$/.test(audio))throw new Error('Invalid audio');return speech.request({op:'transcribe',audio,language:config.language});});
  handle('aer:speak',text=>{if(typeof text!=='string'||text.length>1200||!text.trim())throw new Error('Invalid speech text');return speech.request({op:'speak',text,voice:config.localVoice});});
  handle('aer:local-ready',async()=>{const state=await speech.request({op:'status'});if(!state.ready)throw new Error('Local speech files are not ready. Run npm run setup:local.');return state;});
  handle('aer:knowledge-refresh',async()=>{const result=await knowledge.refresh(true);emit({type:'knowledge',status:result});return result;});
  handle('aer:open-source',async url=>{if(typeof url!=='string'||!knowledge.cache.entries.some(entry=>entry.url===url))throw new Error('Unknown source');const parsed=new URL(url);if(parsed.protocol!=='https:')throw new Error('Invalid source URL');await shell.openExternal(url);});
  handle('aer:review',approved=>{reviewPending?.(approved===true);});
  handle('aer:compact',()=>setCompact(!compact));
  handle('aer:capture',()=>bridge.request({op:'capture',monitor:config.monitor}));
  win.loadFile(file);
  // Load the selected Ollama model while the window is becoming ready so the
  // first user question does not pay the full model-load cost.
  local.warm();
  const refresh=()=>{if(config.dailyKnowledge&&!process.env.AER_TEST_USER_DATA)knowledge.refresh().then(status=>emit({type:'knowledge',status})).catch(error=>emit({type:'knowledge-error',message:error.message}));};
  refresh();knowledgeTimer=setInterval(refresh,3600000);
  globalShortcut.register('CommandOrControl+Shift+Space',()=>{win.show();win.focus();emit({type:'toggle-voice'});});
  globalShortcut.register('CommandOrControl+Shift+Escape',()=>stop('Emergency stop'));
  win.on('closed',()=>{stop('Window closed');bridge.stop();overlay?.close();app.quit();});
});
app.on('will-quit',()=>{clearInterval(knowledgeTimer);globalShortcut.unregisterAll();bridge.stop();speech.stop();runtime.stop();});
app.on('window-all-closed',()=>app.quit());
