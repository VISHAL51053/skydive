const {_electron:electron}=require('playwright');const {join}=require('node:path');const fs=require('node:fs');const assert=require('node:assert/strict');
(async()=>{
  fs.mkdirSync('artifacts',{recursive:true});
  const application=await electron.launch({args:['.'],env:{...process.env,OPENAI_API_KEY:'',AER_TEST_USER_DATA:join(process.cwd(),'artifacts/test-user-data')},timeout:30000});
  try{
    const page=await application.firstWindow();const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.getByText('Local mode',{exact:true}).waitFor({timeout:20000});
    await page.screenshot({path:'artifacts/aer-desktop.png'});
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('dialog').waitFor();assert.equal(await page.locator('#api-key').inputValue(),'');
    assert.equal(await page.locator('#provider').inputValue(),'local');assert.equal(await page.locator('#cloud-settings').isVisible(),false);
    assert.equal(await page.locator('#local-voice').inputValue(),'af_heart');
    await page.getByRole('button',{name:'Close settings',exact:true}).click();
    await page.locator('#command').fill('What is 24 times 7?');
    await page.locator('#command').press('Enter');
    await page.waitForFunction(()=>document.getElementById('activity').textContent.includes('168'));
    assert.equal(await page.locator('#command').inputValue(),'');
    assert.equal(await page.locator('#state-title').textContent(),'Done');
    await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(780,600));
    await page.evaluate(()=>{const item=document.createElement('li');item.textContent='A long response. '.repeat(200);document.getElementById('activity').append(item);});
    await page.waitForFunction(()=>{const button=document.getElementById('stop').getBoundingClientRect();return button.top>=0&&button.bottom<=innerHeight;});
    await application.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1060,760));
    await page.getByRole('button',{name:'Check screen',exact:true}).click();
    await page.locator('#screen-image:not([hidden])').waitFor();
    assert.match(await page.locator('#screen-image').getAttribute('src'),/^data:image\/jpeg;base64,/);
    await page.getByRole('button',{name:'Switch to floating window',exact:true}).click();
    await page.waitForFunction(()=>document.body.classList.contains('compact'));
    await page.screenshot({path:'artifacts/aer-floating.png'});
    await page.getByRole('button',{name:'Stop',exact:true}).click();
    assert.equal(await page.locator('#voice-status').textContent(),'Microphone capture is stopped');
    assert.deepEqual(errors,[]);console.log('PASS: actual Electron UI, typed arithmetic command, local settings without API key, native preview, compact mode, Stop, no renderer errors');
  }finally{await application.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
