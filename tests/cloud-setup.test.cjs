const {test}=require('node:test');
const assert=require('node:assert/strict');
const {checkConnection}=require('../desktop/provider.cjs');
const config={key:'sk-test-placeholder',model:'desktop-model',voiceModel:'voice-model'};
test('exhausted quota explains local option without retrying or changing providers',async t=>{
  const fetch=t.mock.method(global,'fetch',async()=>new Response(JSON.stringify({error:{code:'insufficient_quota'}}),{status:429}));
  await assert.rejects(checkConnection(config),/Creating an API key does not provide free usage/);
  assert.equal(fetch.mock.callCount(),1);
});
test('rate limiting is distinguished from missing credits',async t=>{
  const fetch=t.mock.method(global,'fetch',async()=>new Response(JSON.stringify({error:{code:'rate_limit_exceeded'}}),{status:429}));
  await assert.rejects(checkConnection(config),/rate limit reached/);
  assert.equal(fetch.mock.callCount(),1);
});
test('connection check sends only a model-list request and never returns credentials',async t=>{
  t.mock.method(global,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.openai.com/v1/models');assert.equal(options.body,undefined);
    assert.equal(options.headers.Authorization,'Bearer '+config.key);
    return new Response(JSON.stringify({data:[{id:config.model},{id:config.voiceModel}]}));
  });
  const result=await checkConnection(config);assert.match(result.message,/checks access only/);assert.equal(JSON.stringify(result).includes(config.key),false);
});
test('connection check reports missing models and rejects empty keys without fetching',async t=>{
  const fetch=t.mock.method(global,'fetch',async()=>new Response(JSON.stringify({data:[]})));
  await assert.rejects(checkConnection({...config,key:''}),/Add your OpenAI API key/);assert.equal(fetch.mock.callCount(),0);
  await assert.rejects(checkConnection(config),/not listed for your account/);
});
test('provider errors do not expose API credentials',async t=>{
  t.mock.method(global,'fetch',async()=>new Response(JSON.stringify({error:{message:'Rejected '+config.key}}),{status:403}));
  await assert.rejects(checkConnection(config),error=>error.message.includes('[redacted]')&&!error.message.includes(config.key));
});
