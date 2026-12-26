const {test}=require('node:test');
const assert=require('node:assert/strict');
const {LocalProvider,answerArithmetic,answerConversation,isKnowledgeQuestion,RESULT_SCHEMA}=require('../desktop/local-provider.cjs');
function provider(model='qwen3-vl:2b-instruct') {
  return new LocalProvider({settings:()=>({localModel:model}),runtime:{ensure:async()=>{}},knowledge:{search:()=>[]}});
}
test('unfinished local JSON never becomes a usable answer or action',async t=>{
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({done:true,done_reason:'length',message:{content:'{"message":"done","action":null}'}})}));
  await assert.rejects(provider().chat([],{},new AbortController().signal),/did not finish/);
});
test('local mode rejects cloud model tags before sending a request',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw new Error('must not call');});
  await assert.rejects(provider('qwen3-vl:235b-cloud').chat([],{},new AbortController().signal),/not a cloud model/);
  assert.equal(fetch.mock.callCount(),0);
});
test('current questions without recent evidence abstain without inference',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw new Error('must not call');});
  const answer=await provider().answer('What is the latest news?',new AbortController().signal);
  assert.match(answer.message,/do not have a recent source/);assert.deepEqual(answer.sources,[]);
  assert.equal(fetch.mock.callCount(),0);
});
test('stable questions do not search or cite the local news feeds',async()=>{
  const local=provider();let searches=0;local.knowledge.search=()=>{searches++;return [{title:'Unrelated',summary:'Unrelated',publishedAt:'',retrievedAt:'',source:'Feed'}];};local.chat=async()=>({message:'Gravity is attraction between masses.',citations:[]});
  const answer=await local.answer('Explain gravity',new AbortController().signal);
  assert.equal(searches,0);assert.deepEqual(answer.sources,[]);
});
test('simple spoken arithmetic can be answered locally without a model call',()=>{
  assert.equal(answerArithmetic('What is 24 times 7?'),'168');
  assert.equal(answerArithmetic('18 divided by 3'),'6');
  assert.equal(answerArithmetic('What is 5 plus 9?'),'14');
  assert.equal(answerArithmetic('Open Calculator'),null);
});
test('identity and greeting prompts are answered locally without knowledge citations',()=>{
  assert.equal(answerConversation('Hi'),'Hello! How can I assist you today?');
  assert.equal(answerConversation('what is you name'),"I'm Aer, your local desktop assistant.");
  assert.equal(answerConversation("what's your name?"),"I'm Aer, your local desktop assistant.");
  assert.equal(answerConversation('Who are you?'),"I'm Aer, your local desktop assistant.");
  assert.equal(answerConversation('Tell me about NASA'),null);
});
test('ordinary conversation does not invoke desktop control',()=>{
  for(const text of ['Hello','Can you help me?','Explain gravity','Write a short poem'])assert.equal(isKnowledgeQuestion(text),true,text);
  for(const text of ['Open Calculator','What is on my screen?','Launch Notepad','Search for cricket in my browser'])assert.equal(isKnowledgeQuestion(text),false,text);
});
test('local action schemas require the payload needed for execution',()=>{
  const variants=RESULT_SCHEMA.properties.action.anyOf.filter(schema=>schema.type==='object');
  for(const [type,fields] of Object.entries({type:['text'],keypress:['keys'],click:['x','y'],drag:['x','y','toX','toY'],scroll:['amount'],wait:['ms']})){
    const schema=variants.find(s=>s.properties.type.enum.includes(type));
    for(const field of fields)assert.ok(schema.required.includes(field),type+' requires '+field);
  }
});
test('local model cannot silently duplicate the last typed payload',async()=>{
  const local=provider();local.chat=async()=>({message:'',action:{type:'type',text:'hello',summary:'Type hello',requiresReview:false}});
  await assert.rejects(local.next({task:'Type hello',frame:{width:100,height:100,image:''},history:[{type:'type',text:'hello'}],signal:new AbortController().signal}),/repeat text/);
});
test('fresh matching field evidence supports a separate completion check',async()=>{
  const local=provider();let calls=0;local.chat=async()=>{calls++;return {complete:true,message:'Typed hello.'};};
  const result=await local.next({task:'Type hello',frame:{focusedText:'hello'},history:[{type:'type',text:'hello'}],signal:new AbortController().signal});
  assert.equal(result.message,'Typed hello.');assert.equal(calls,1);
});
test('verification does not terminate a task with remaining actions',async()=>{
  const local=provider();let calls=0;local.chat=async()=>++calls===1?{complete:false,message:''}:{action:{type:'keypress',keys:['ENTER'],summary:'Continue',requiresReview:false}};
  const result=await local.next({task:'Type hello then press Enter',frame:{focusedText:'hello'},history:[{type:'type',text:'hello'}],signal:new AbortController().signal});
  assert.equal(result.action.type,'keypress');assert.equal(calls,2);
});
