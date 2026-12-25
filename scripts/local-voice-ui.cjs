const {_electron:electron}=require('playwright');const {join}=require('node:path');const fs=require('node:fs');const assert=require('node:assert/strict');const {LocalSpeech}=require('../desktop/local-speech.cjs');
(async()=>{
  const speech=new LocalSpeech();let application;
  try{
    const result=await speech.request({op:'speak',text:'What is twenty four times seven?',voice:'af_heart'});speech.stop();
    fs.mkdirSync('artifacts',{recursive:true});const wav=Buffer.from(result.audio,'base64');
    // Preserve RIFF chunks while adding silence around the PCM data.
    let offset=12,dataOffset=-1,dataLength=0;while(offset+8<wav.length){const size=wav.readUInt32LE(offset+4);if(wav.toString('ascii',offset,offset+4)==='data'){dataOffset=offset+8;dataLength=size;break;}offset+=8+size+(size%2);}
    assert.ok(dataOffset>0);const silence=Buffer.alloc(result.sampleRate*2*3);const padded=Buffer.concat([wav.subarray(0,dataOffset),silence,wav.subarray(dataOffset,dataOffset+dataLength),silence]);padded.writeUInt32LE(padded.length-8,4);padded.writeUInt32LE(dataLength+silence.length*2,dataOffset-4);
    const audioPath=join(process.cwd(),'artifacts/local-question.wav');fs.writeFileSync(audioPath,padded);
    application=await electron.launch({args:['.','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+audioPath+'%noloop'],env:{...process.env,OPENAI_API_KEY:'',AER_TEST_USER_DATA:join(process.cwd(),'artifacts/local-voice-ui-profile')},timeout:30000});
    const page=await application.firstWindow();await page.getByText('Local mode',{exact:true}).waitFor({timeout:20000});
    await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.setAudioMuted(true));
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.getByRole('button',{name:'Start talking',exact:true}).click();
    await page.waitForFunction(()=>document.getElementById('activity').textContent.includes('168'),{},{timeout:210000});
    await page.waitForFunction(()=>document.getElementById('voice-status').textContent.includes('Speaking'),{},{timeout:120000});
    await page.getByRole('button',{name:'Interrupt reply',exact:true}).click();
    await page.getByRole('button',{name:'Stop',exact:true}).click();
    assert.equal(await page.locator('#voice-status').textContent(),'Microphone capture is stopped');assert.deepEqual(errors,[]);
    await page.screenshot({path:'artifacts/aer-local-conversation.png'});console.log('PASS: synthetic microphone → local Whisper → arithmetic command → local Kokoro playback → Interrupt → Stop, in the actual Electron app. No cloud calls.');
  }finally{speech.stop();if(application)await application.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
