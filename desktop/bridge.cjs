const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const { join } = require('node:path');
const { EventEmitter } = require('node:events');
class DesktopBridge extends EventEmitter {
  constructor() { super(); this.pending = new Map(); this.sequence=0; }
  start() {
    if (this.child) return;
    if (process.platform !== 'win32') throw new Error('This build supports Windows desktop control only.');
    const child = spawn('powershell.exe', ['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(__dirname,'../native/windows.ps1')], {windowsHide:true,stdio:['pipe','pipe','pipe']});
    this.child=child;
    createInterface({input:child.stdout}).on('line', line => {
      let message; try {message=JSON.parse(line);} catch {return;}
      if (message.event) {this.emit(message.event,message);return;}
      const pending=this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);this.pending.delete(message.id);
      message.error ? pending.reject(new Error(message.error)) : pending.resolve(message.result);
    });
    child.stderr.on('data', () => {});
    child.on('error', error=>this.fail(error));
    child.on('exit',()=> {if(this.child===child) {this.child=null;this.fail(new Error('Windows desktop service stopped. Try again.'));}});
  }
  fail(error) {for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(error);}this.pending.clear();}
  request(command) {
    this.start(); const id=++this.sequence;
    return new Promise((resolve,reject)=> {
      const timer=setTimeout(()=>{this.pending.delete(id);reject(new Error('Windows desktop service timed out.'));this.stop();},15000);
      this.pending.set(id,{resolve,reject,timer});
      this.child.stdin.write(JSON.stringify({...command,id})+'\n', error=>{if(error){clearTimeout(timer);this.pending.delete(id);reject(error);}});
    });
  }
  stop(){const child=this.child;this.child=null;child?.kill();this.fail(new Error('Desktop action cancelled'));}
}
module.exports={DesktopBridge};
