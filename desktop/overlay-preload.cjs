const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('annotation',{listen:fn=>ipcRenderer.once('annotation',(_e,data)=>fn(data))});
