const {app,BrowserWindow,ipcMain,globalShortcut,session,shell}=require('electron');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const {LocalRuntime}=require('./local-runtime.cjs');
const {LocalSpeech}=require('./local-speech.cjs');
const {Knowledge}=require('./knowledge.cjs');
const {LocalProvider,answerConversation,answerArithmetic}=require('./local-provider.cjs');
if(process.env.AER_TEST_USER_DATA)app.setPath('userData',process.env.AER_TEST_USER_DATA);
if(!process.env.AER_TEST_USER_DATA&&!app.requestSingleInstanceLock()){app.quit();process.exit(0);}
let win,chatController,knowledgeTimer;
app.on('second-instance',()=>{if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();}});
const runtime=new LocalRuntime(),speech=new LocalSpeech(),knowledge=new Knowledge();
let conversationHistory=[];
let config={localModel:'qwen3-vl:2b-instruct',localVoice:'af_heart',language:'en',monitor:0,speed:'balanced',dailyKnowledge:true};
const settings=()=>config;
const emit=event=>{if(win&&!win.isDestroyed())win.webContents.send('aer:event',event);};
const file=join(__dirname,'../ui/index.html');
function stop(reason='Response cancelled'){chatController?.abort();chatController=null;speech.cancel();emit({type:'stop-all',message:reason});}
function remember(user,assistant){conversationHistory.push({role:'user',content:user},{role:'assistant',content:assistant});if(conversationHistory.length>20)conversationHistory=conversationHistory.slice(-20);}
function isCurrentQuestion(text){return /\b(latest|today|current|recent|news|updated?|right now|this week|this month)\b/i.test(text);}
app.whenReady().then(()=>{
  const configFile=join(app.getPath('userData'),'aer-settings.json');
  try{const disk=JSON.parse(fs.readFileSync(configFile,'utf8'));const saved=disk.config||{};config={...config,localModel:saved.localModel||config.localModel,localVoice:saved.localVoice||config.localVoice,language:saved.language||config.language,monitor:Number.isInteger(saved.monitor)?saved.monitor:config.monitor,speed:saved.speed||config.speed,dailyKnowledge:saved.dailyKnowledge!==false};}catch{}
  if(config.localModel==='qwen3-vl:4b')config.localModel='qwen3-vl:2b-instruct';
  win=new BrowserWindow({width:1040,height:820,minWidth:600,minHeight:560,backgroundColor:'#f5f4f0',title:'Aer - Local chatbot',autoHideMenuBar:true,webPreferences:{preload:join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
  win.setContentProtection(true);
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  const trusted=wc=>wc===win.webContents;
  session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>callback(trusted(wc)&&permission==='media'&&details.mediaTypes?.every(type=>type==='audio')));
  session.defaultSession.setPermissionCheckHandler((wc,permission)=>trusted(wc)&&permission==='media');
  const handle=(name,fn)=>ipcMain.handle(name,async(event,...args)=>{
    if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==pathToFileURL(file).href)throw new Error('Untrusted IPC sender');
    try{return {ok:true,value:await fn(...args)};}catch(error){return {ok:false,error:error.message};}
  });
  const local=new LocalProvider({settings,runtime,knowledge});
  handle('aer:config',()=>({config,knowledge:knowledge.status()}));
  handle('aer:status',async()=>{
    const [ollama,speechStatus]=await Promise.all([runtime.status(),speech.request({op:'status'}).catch(error=>({ready:false,error:error.message}))]);
    return {config,platform:process.platform,local:ollama,speech:speechStatus,knowledge:knowledge.status()};
  });
  handle('aer:settings',async input=>{
    if(chatController&&!chatController.signal.aborted)throw new Error('Cancel the current reply before changing settings.');
    if(!input||typeof input!=='object')throw new Error('Invalid settings');
    if(typeof input.localModel!=='string'||!/^[a-zA-Z0-9_.:-]{1,100}$/.test(input.localModel)||/cloud/i.test(input.localModel))throw new Error('Choose a local model name');
    if(!['af_heart','af_bella','am_adam','bf_emma','bm_george'].includes(input.localVoice))throw new Error('Invalid local voice');
    if(!['en','hi','auto'].includes(input.language))throw new Error('Invalid recognition language');
    config={...config,localModel:input.localModel,localVoice:input.localVoice,language:input.language,dailyKnowledge:input.dailyKnowledge===true};
    fs.writeFileSync(configFile,JSON.stringify({config}));return {config};
  });
  handle('aer:run',async task=>{
    if(typeof task!=='string'||!task.trim()||task.length>8000)throw new Error('Enter a message between 1 and 8000 characters.');
    chatController?.abort();const controller=new AbortController();chatController=controller;
    emit({type:'state',state:'thinking',message:'Thinking locally'});
    try{
      const quick=answerConversation(task)||answerArithmetic(task);
      const result=quick?{ok:true,message:quick,sources:[]}:isCurrentQuestion(task)?await local.answer(task,controller.signal,conversationHistory):{ok:true,message:await local.reply(task,conversationHistory,controller.signal),sources:[]};
      controller.signal.throwIfAborted();remember(task,result.message);
      emit({type:'reply',text:result.message,sources:result.sources||[]});emit({type:'state',state:'done',message:'Ready when you are'});return result;
    }catch(error){
      if(controller.signal.aborted)return {ok:false,message:'Response cancelled.'};
      emit({type:'state',state:'error',message:error.message});return {ok:false,message:error.message};
    }finally{if(chatController===controller)chatController=null;}
  });
  handle('aer:clear-chat',()=>{chatController?.abort();chatController=null;conversationHistory=[];speech.cancel();emit({type:'state',state:'ready',message:'New conversation'});return {ok:true};});
  handle('aer:stop',()=>stop());
  handle('aer:pause',()=>{chatController?.abort();speech.cancel();});
  handle('aer:transcribe',audio=>{if(typeof audio!=='string'||audio.length>5500000||!/^[A-Za-z0-9+/=]+$/.test(audio))throw new Error('Invalid audio');return speech.request({op:'transcribe',audio,language:config.language});});
  handle('aer:speak',text=>{if(typeof text!=='string'||text.length>1200||!text.trim())throw new Error('Invalid speech text');return speech.request({op:'speak',text,voice:config.localVoice});});
  handle('aer:local-ready',async()=>{const state=await speech.request({op:'status'});if(!state.ready)throw new Error('Local speech files are not ready. Run npm run setup:local.');return state;});
  handle('aer:knowledge-refresh',async()=>{const result=await knowledge.refresh(true);emit({type:'knowledge',status:result});return result;});
  handle('aer:open-source',async url=>{if(typeof url!=='string'||!knowledge.cache.entries.some(entry=>entry.url===url))throw new Error('Unknown source');const parsed=new URL(url);if(parsed.protocol!=='https:')throw new Error('Invalid source URL');await shell.openExternal(url);});
  win.loadFile(file);
  local.warm();
  const refresh=()=>{if(config.dailyKnowledge&&!process.env.AER_TEST_USER_DATA)knowledge.refresh().then(status=>emit({type:'knowledge',status})).catch(error=>emit({type:'knowledge-error',message:error.message}));};
  refresh();knowledgeTimer=setInterval(refresh,3600000);
  globalShortcut.register('CommandOrControl+Shift+Space',()=>{win.show();win.focus();emit({type:'toggle-voice'});});
  globalShortcut.register('CommandOrControl+Shift+Escape',()=>stop('Cancelled by shortcut'));
  win.on('closed',()=>{stop('Window closed');app.quit();});
});
app.on('will-quit',()=>{clearInterval(knowledgeTimer);globalShortcut.unregisterAll();speech.stop();runtime.stop();});
app.on('window-all-closed',()=>app.quit());
