const {spawn}=require('node:child_process');const {createInterface}=require('node:readline');const fs=require('node:fs');const {join}=require('node:path');
const {ROOT}=require('./local-runtime.cjs');
class LocalSpeech {
  constructor(){this.child=null;this.pending=new Map();this.counter=0;}
  start(){
    if(this.child)return;const python=join(ROOT,'.venv/Scripts/python.exe');
    if(!fs.existsSync(python))throw new Error('Local speech needs the project Python environment. See README setup.');
    const child=spawn(python,['-u',join(ROOT,'speech/worker.py')],{windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,HF_HUB_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1'}});this.child=child;
    createInterface({input:child.stdout}).on('line',line=>{let data;try{data=JSON.parse(line);}catch{return;}const p=this.pending.get(data.id);if(!p)return;clearTimeout(p.timer);this.pending.delete(data.id);data.error?p.reject(new Error(data.error)):p.resolve(data.result);});
    let diagnostic='';
    child.stderr.on('data',chunk=>{diagnostic=(diagnostic+chunk.toString()).slice(-2000);});
    child.on('error',error=>{if(this.child===child){this.child=null;this.cancel('Cannot start local speech: '+error.message);}});
    child.on('exit',code=>{if(this.child===child){this.child=null;this.cancel('Local speech service stopped (exit '+code+'). '+(diagnostic.trim()||'Check the project Python environment and speech dependencies.'));}});
  }
  request(command){this.start();const id=++this.counter;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{this.cancel('Local speech timed out. Try a shorter phrase.');},120000);this.pending.set(id,{resolve,reject,timer});this.child.stdin.write(JSON.stringify({...command,id})+'\n',error=>{if(error){clearTimeout(timer);this.pending.delete(id);reject(error);}});});}
  cancel(message='Speech interrupted'){
    // The worker is serial: cancelling promises alone leaves obsolete inference
    // ahead of the next utterance. Restart only when there is actual work to stop.
    if(this.pending.size){const child=this.child;this.child=null;child?.kill();}
    for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(new Error(message));}this.pending.clear();
  }
  stop(){this.cancel();this.child?.kill();this.child=null;}
}
module.exports={LocalSpeech};
