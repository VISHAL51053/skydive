const {spawn}=require('node:child_process');const {createInterface}=require('node:readline');const {join}=require('node:path');const assert=require('node:assert/strict');
const {DesktopBridge}=require('../desktop/bridge.cjs');const {LocalRuntime}=require('../desktop/local-runtime.cjs');const {LocalProvider}=require('../desktop/local-provider.cjs');const {Knowledge}=require('../desktop/knowledge.cjs');const {Agent}=require('../desktop/agent.cjs');
(async()=>{
 const bridge=new DesktopBridge(),runtime=new LocalRuntime();let fixture;
 try{
   await runtime.ensure();await bridge.request({op:'status'});
   fixture=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',join(__dirname,'../tests/fixture.ps1')],{windowsHide:true});let latest='';
   await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Test form did not appear')),15000);fixture.on('error',reject);createInterface({input:fixture.stdout}).on('line',line=>{try{const data=JSON.parse(line);if(data.ready){clearTimeout(timer);resolve();}if(typeof data.text==='string')latest=data.text;}catch{}});});
   // Wait for the Windows opening animation and textbox paint before observing.
   await new Promise(resolve=>setTimeout(resolve,700));
   const provider=new LocalProvider({settings:()=>({localModel:'qwen3-vl:2b-instruct'}),runtime,knowledge:new Knowledge()});let actionCount=0;
   // The test only permits typing the harmless fixture string, never arbitrary desktop exploration.
   const constrained={next:async input=>{require('node:fs').writeFileSync('artifacts/local-desktop-observation.jpg',Buffer.from(input.frame.image,'base64'));const result=await provider.next(input);if(result.action){actionCount++;if(actionCount>2||result.action.type!=='type'||result.action.text!=='LOCAL READY')throw new Error('Test stopped: model proposed an action outside the fixture task: '+JSON.stringify(result.action));}return result;}};
   const agent=new Agent({bridge,provider:constrained,emit:event=>{if(event.type==='state'||event.type==='action'||event.type==='reply')console.log(JSON.stringify(event));},review:async()=>false,annotate:()=>{},settings:()=>({monitor:0,provider:'local'})});
   const started=Date.now();const result=await agent.execute('The already focused text field in the Aer desktop control test window is empty. Type exactly LOCAL READY into that field, without clicking or opening anything. Mark this harmless local typing action requiresReview false. Then inspect the screen and confirm the text is visible.');
   assert.equal(result.ok,true,result.message);assert.equal(latest,'LOCAL READY');console.log('PASS: actual local model chose native typing and verified fresh focused-field evidence; elapsed ms:',Date.now()-started);
 }finally{fixture?.kill();bridge.stop();runtime.stop();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
