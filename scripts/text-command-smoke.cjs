const {_electron:electron}=require('playwright');
const {join}=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const app=await electron.launch({args:['.'],env:{...process.env,OPENAI_API_KEY:'',AER_TEST_USER_DATA:join(process.cwd(),'artifacts/text-command-profile')},timeout:30000});
  try{
    const page=await app.firstWindow();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.getByText('Local mode',{exact:true}).waitFor({timeout:30000});
    await page.locator('#command').fill('Explain in one short sentence why ice melts when heated.');
    const started=Date.now();await page.locator('#command').press('Enter');
    await page.waitForFunction(()=>['Done','Needs your attention'].includes(document.getElementById('state-title').textContent),{},{timeout:200000});
    assert.equal(await page.locator('#state-title').textContent(),'Done',await page.locator('#activity').textContent());
    assert.match(await page.locator('#activity').textContent(),/energy|heat|temperature|solid|liquid/i);
    assert.deepEqual(errors,[]);
    await page.screenshot({path:'artifacts/aer-text-command.png'});
    console.log('PASS: typed question → real local model → rendered answer, ms:',Date.now()-started);
  }finally{await app.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
