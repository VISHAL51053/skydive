const {spawn}=require('node:child_process');const {createInterface}=require('node:readline');const {join}=require('node:path');
const assert=require('node:assert/strict');const {DesktopBridge}=require('../desktop/bridge.cjs');
async function main(){
  const bridge=new DesktopBridge();let fixture;
  try{
    const status=await bridge.request({op:'status'});assert.ok(status.displays.length);console.log('PASS: Windows bridge and monitor enumeration');
    const frame=await bridge.request({op:'capture',monitor:0});assert.ok(frame.image.length>1000);assert.ok(frame.width<=1440);console.log(`PASS: real desktop capture (${frame.width}x${frame.height})`);
    fixture=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',join(__dirname,'../tests/fixture.ps1')],{windowsHide:true});
    let latest='';
    const ready=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Fixture timeout')),15000);fixture.on('error',reject);fixture.stderr.on('data',chunk=>console.error(String(chunk)));createInterface({input:fixture.stdout}).on('line',line=>{try{const msg=JSON.parse(line);if(msg.ready){clearTimeout(timer);resolve(msg);}if(msg.key && msg.key!=='Packet')console.log('Fixture key',msg);if(typeof msg.text==='string')latest=msg.text;}catch{}});});
    await new Promise(r=>setTimeout(r,500));
    const current=await bridge.request({op:'status'});
    await bridge.request({op:'action',inputSequence:current.inputSequence,action:{type:'click',x:ready.x,y:ready.y,button:'left'}});
    await bridge.request({op:'action',inputSequence:current.inputSequence,action:{type:'type',text:'Aer native input works 123'}});
    await new Promise(r=>setTimeout(r,500));
    assert.equal(latest,'Aer native input works 123');console.log('PASS: real pointer click and Unicode keyboard input into a Windows app');
    await bridge.request({op:'action',inputSequence:current.inputSequence,action:{type:'keypress',codes:[16,36]}});
    await new Promise(r=>setTimeout(r,200));
    await bridge.request({op:'action',inputSequence:current.inputSequence,action:{type:'type',text:'Replaced by Aer'}});
    await new Promise(r=>setTimeout(r,300));assert.equal(latest,'Replaced by Aer');console.log('PASS: Shift+Home selection and replacement typing');
    const observed=await bridge.request({op:'capture',monitor:0,maxWidth:1024});
    assert.equal(observed.focusedText,'Replaced by Aer','Focused accessibility value must match the actual field: '+JSON.stringify({role:observed.focusedRole,error:observed.accessibilityError}));
    assert.match(observed.foregroundTitle,/Aer desktop control test/);
    console.log('PASS: current focused field accessibility evidence and foreground title');
    await assert.rejects(bridge.request({op:'action',inputSequence:-1,action:{type:'click',x:ready.x,y:ready.y,button:'left'}}),/Paused/);console.log('PASS: stale-input takeover guard');
  }finally{fixture?.kill();bridge.stop();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
