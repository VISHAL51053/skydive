const {spawn}=require('node:child_process');const fs=require('node:fs');const {join}=require('node:path');
const ROOT=join(__dirname,'..');const OLLAMA='http://127.0.0.1:11435';
class LocalRuntime {
  constructor(){this.child=null;this.starting=null;}
  async status(){try{const r=await fetch(OLLAMA+'/api/tags',{signal:AbortSignal.timeout(1500)});if(!r.ok)throw new Error();return {online:true,models:(await r.json()).models?.map(m=>m.name)||[]};}catch{return {online:false,models:[]};}}
  async ensure(){
    if((await this.status()).online)return;
    if(this.starting)return this.starting;
    this.starting=this.start().finally(()=>this.starting=null);return this.starting;
  }
  async start(){
    const executable=join(ROOT,'runtime/ollama/ollama.exe');
    if(!fs.existsSync(executable))throw new Error('Local model runtime is not installed. Run npm run setup:local.');
    const child=spawn(executable,['serve'],{windowsHide:true,stdio:'ignore',env:{...process.env,OLLAMA_HOST:'127.0.0.1:11435',OLLAMA_MODELS:join(ROOT,'models/ollama'),OLLAMA_NO_CLOUD:'1',OLLAMA_NUM_PARALLEL:'1',OLLAMA_MAX_LOADED_MODELS:'1',OLLAMA_CONTEXT_LENGTH:'4096'}});
    this.child=child;let failure;child.on('error',e=>failure=e);child.on('exit',()=>{if(this.child===child)this.child=null;});
    for(let i=0;i<40;i++){if(failure)throw failure;if((await this.status()).online)return;await new Promise(r=>setTimeout(r,250));}
    throw new Error('Local model service did not start. Check that port 11435 is free.');
  }
  stop(){this.child?.kill();this.child=null;}
}
module.exports={LocalRuntime,OLLAMA,ROOT};
