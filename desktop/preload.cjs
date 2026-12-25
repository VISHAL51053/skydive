const {contextBridge,ipcRenderer}=require('electron');
const invoke=async(channel,...args)=>{const r=await ipcRenderer.invoke(channel,...args);if(!r.ok)throw new Error(r.error);return r.value;};
contextBridge.exposeInMainWorld('aer',{
  checkConnection:input=>invoke('aer:check-connection',input),
  config:()=>invoke('aer:config'),status:()=>invoke('aer:status'),saveSettings:input=>invoke('aer:settings',input),
  run:task=>invoke('aer:run',task),stop:()=>invoke('aer:stop'),pause:()=>invoke('aer:pause'),
  review:value=>invoke('aer:review',value),compact:()=>invoke('aer:compact'),
  capture:()=>invoke('aer:capture'),connectVoice:sdp=>invoke('aer:voice',sdp),
  localReady:()=>invoke('aer:local-ready'),transcribe:audio=>invoke('aer:transcribe',audio),speak:text=>invoke('aer:speak',text),refreshKnowledge:()=>invoke('aer:knowledge-refresh'),
  openSource:url=>invoke('aer:open-source',url),
  onEvent:callback=>{const listener=(_event,data)=>callback(data);ipcRenderer.on('aer:event',listener);return ()=>ipcRenderer.removeListener('aer:event',listener);}
});
