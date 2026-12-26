const {LocalProvider}=require('./local-provider.cjs');
const fs=require('node:fs');
const {join}=require('node:path');

const API_ROOT='https://generativelanguage.googleapis.com/v1beta/models/';

function getGeminiApiKey(){
  const fromEnvironment=process.env.GEMINI_API_KEY?.trim();
  if(fromEnvironment)return fromEnvironment;
  try{
    const contents=fs.readFileSync(join(__dirname,'../.env'),'utf8');
    for(const line of contents.split(/\r?\n/)){
      const match=line.match(/^\s*GEMINI_API_KEY\s*=\s*(.*?)\s*$/);
      if(match){
        const value=match[1].replace(/^(['"])(.*)\1$/,'$2').trim();
        if(value)return value;
      }
    }
  }catch{}
  return '';
}

class GeminiProvider extends LocalProvider {
  constructor({settings,knowledge}){super({settings,runtime:null,knowledge});}

  async chat(messages,format,signal,options={}){
    const apiKey=getGeminiApiKey();
    if(!apiKey)throw new Error('Gemini is not configured. Set GEMINI_API_KEY in the local .env file, then restart Aer.');
    const model=this.settings().geminiModel||'gemini-3.5-flash-lite';
    if(!/^[a-zA-Z0-9_.-]{1,100}$/.test(model))throw new Error('Choose a valid Gemini model name in Settings.');

    const system=messages.filter(message=>message.role==='system').map(message=>message.content).join('\n\n');
    const contents=messages.filter(message=>message.role==='user'||message.role==='assistant').map(message=>({
      role:message.role==='assistant'?'model':'user',
      parts:[{text:String(message.content??'')}]
    }));
    const generationConfig={
      temperature:options.fast?0.2:0.4,
      maxOutputTokens:options.fast?512:1024
    };
    if(format){generationConfig.responseMimeType='application/json';generationConfig.responseSchema=format;}
    const stream=typeof options.onChunk==='function'&&!format;
    const timeoutSignal=AbortSignal.timeout(60000);
    const requestSignal=AbortSignal.any([signal,timeoutSignal]);

    let response;
    try{
      const method=stream?'streamGenerateContent?alt=sse':'generateContent';
      response=await fetch(`${API_ROOT}${encodeURIComponent(model)}:${method}`,{
        method:'POST',
        headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},
        signal:requestSignal,
        body:JSON.stringify({
          ...(system?{systemInstruction:{parts:[{text:system}]}}:{}),
          contents,
          generationConfig
        })
      });
    }catch(error){
      signal.throwIfAborted();
      if(timeoutSignal.aborted||error.name==='TimeoutError')throw new Error('Gemini did not finish within 60 seconds. Please try again.');
      throw new Error('Could not connect to Gemini. Check your internet connection and try again.');
    }

    if(!response.ok){
      const data=await response.json().catch(()=>({}));
      const reason=data.error?.status||data.error?.code;
      if(response.status===401||response.status===403)throw new Error('Gemini rejected the API key. Check GEMINI_API_KEY in the local .env file.');
      if(response.status===429)throw new Error('Gemini rate limit reached. Wait a moment and try again.');
      throw new Error(`Gemini request failed (${reason||response.status}).`);
    }

    let data,candidate,text;
    if(stream){
      if(!response.body)throw new Error('Gemini opened a stream but returned no response body.');
      const reader=response.body.getReader();
      const decoder=new TextDecoder();
      let buffer='',complete='',finishReason='';
      const readFrame=frame=>{
        const payload=frame.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');
        if(!payload||payload==='[DONE]')return;
        let item;
        try{item=JSON.parse(payload);}catch{throw new Error('Gemini sent an unreadable response chunk.');}
        const next=item.candidates?.[0];
        finishReason=next?.finishReason||finishReason;
        const delta=next?.content?.parts?.filter(part=>part.thought!==true).map(part=>part.text||'').join('')||'';
        if(delta){complete+=delta;options.onChunk(delta);}
      };
      const flushFrames=final=>{
        const frames=buffer.split(/\r?\n\r?\n/);
        buffer=final?'':frames.pop();
        for(const frame of frames)readFrame(frame);
        if(final&&frames.length===0&&buffer)readFrame(buffer);
      };
      try{
        while(true){
          const {value,done}=await reader.read();
          if(done)break;
          buffer+=decoder.decode(value,{stream:true});
          flushFrames(false);
        }
        buffer+=decoder.decode();
        flushFrames(true);
      }catch(error){
        signal.throwIfAborted();
        if(timeoutSignal.aborted||error.name==='TimeoutError')throw new Error('Gemini did not finish within 60 seconds. Please try again.');
        throw error;
      }finally{reader.releaseLock();}
      if(finishReason==='MAX_TOKENS')throw new Error('Gemini response reached its output limit. Try a shorter request.');
      text=complete.trim();
    }else{
      data=await response.json();
      candidate=data.candidates?.[0];
      if(candidate?.finishReason==='MAX_TOKENS')throw new Error('Gemini response reached its output limit. Try a shorter request.');
      text=candidate?.content?.parts?.filter(part=>part.thought!==true).map(part=>part.text||'').join('').trim();
    }
    if(!text)throw new Error('Gemini returned an empty response.');
    if(!format)return text;
    try{return JSON.parse(text);}catch{throw new Error('Gemini returned an invalid structured response.');}
  }

  async reply(question,history,signal,onChunk){
    const messages=[
      {role:'system',content:'You are Aer, a helpful conversational assistant. Answer naturally and directly, using conversation context when relevant. You are a chatbot only: you cannot see or control the desktop, open apps, click, type into other apps, browse the web, or perform external actions. If asked to do those things, explain that you can help with instructions but cannot execute them. Never claim you completed an action you did not perform. Keep simple answers concise and give detail when asked.'},
      ...history.slice(-20),
      {role:'user',content:question}
    ];
    return this.chat(messages,null,signal,{onChunk});
  }
}

module.exports={GeminiProvider,getGeminiApiKey};
