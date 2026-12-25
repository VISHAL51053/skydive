const {_electron:electron}=require('playwright');
const {join}=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
  const profile=fs.mkdtempSync(join(require('node:os').tmpdir(),'aer-cloud-test-'));
  const application=await electron.launch({args:['.','--setup-openai'],env:{...process.env,OPENAI_API_KEY:'',AER_TEST_USER_DATA:profile},timeout:30000});
  try{
    const page=await application.firstWindow();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.getByRole('dialog').waitFor();
    assert.equal(await page.locator('#provider').inputValue(),'openai');
    assert.equal(await page.locator('#api-key').inputValue(),'');
    await page.locator('#test-connection').click();
    await page.getByText('Add your OpenAI API key in Settings before testing.',{exact:true}).waitFor();
    assert.equal(await page.locator('#test-connection').isEnabled(),true);
    await page.locator('#settings-form').getByRole('button',{name:'Save settings'}).click();
    await page.getByRole('dialog').waitFor({state:'hidden'});
    const state=await page.evaluate(()=>window.aer.status());
    assert.equal(state.local.skipped,true);assert.equal(state.speech.skipped,true);
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    fs.mkdirSync('artifacts',{recursive:true});await page.screenshot({path:'artifacts/aer-cloud-setup.png'});
    await page.locator('#use-free-local').click();
    assert.equal(await page.locator('#provider').inputValue(),'local');
    assert.equal(await page.locator('#cloud-settings').isVisible(),false);
    await page.locator('#settings-form').getByRole('button',{name:'Save settings'}).click();
    await page.getByRole('dialog').waitFor({state:'hidden'});
    assert.equal((await page.evaluate(()=>window.aer.config())).config.provider,'local');
    assert.deepEqual(errors,[]);console.log('PASS: cloud setup dialog, missing-key error, save, local-service isolation, no renderer errors. No cloud request made.');
  }finally{await application.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
