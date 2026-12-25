const fs=require('node:fs');const path=require('node:path');const {Readable}=require('node:stream');const {pipeline}=require('node:stream/promises');const {spawnSync}=require('node:child_process');
const {LocalRuntime,ROOT,OLLAMA}=require('../desktop/local-runtime.cjs');
async function main(){
  if(process.platform!=='win32')throw new Error('This installer targets Windows.');
  fs.mkdirSync(path.join(ROOT,'runtime'),{recursive:true});
  const executable=path.join(ROOT,'runtime/ollama/ollama.exe');
  if(!fs.existsSync(executable)){
    const archive=path.join(ROOT,'runtime/ollama-windows-amd64.zip');
    const url='https://github.com/ollama/ollama/releases/download/v0.40.22/ollama-windows-amd64.zip';
    if(!fs.existsSync(archive)||fs.statSync(archive).size!==1770695005){
      console.log('Downloading official Ollama runtime (1.77 GB)…');const response=await fetch(url);if(!response.ok)throw new Error(`Runtime download: ${response.status}`);
      let bytes=0,last=0;const stream=Readable.fromWeb(response.body);stream.on('data',chunk=>{bytes+=chunk.length;if(bytes-last>100000000){console.log(`Runtime: ${Math.round(bytes/1000000)} MB`);last=bytes;}});
      await pipeline(stream,fs.createWriteStream(archive));
    }
    console.log('Extracting local runtime…');
    const extraction=spawnSync('powershell.exe',['-NoProfile','-Command',"Expand-Archive -LiteralPath 'runtime/ollama-windows-amd64.zip' -DestinationPath 'runtime/ollama' -Force"],{cwd:ROOT,windowsHide:true,stdio:'inherit'});
    if(extraction.status!==0)throw new Error('Runtime extraction failed');
  }
  const runtime=new LocalRuntime();
  try{
    await runtime.ensure();console.log('Downloading Qwen3-VL 2B Instruct (about 2 GB)…');
    const response=await fetch(OLLAMA+'/api/pull',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'qwen3-vl:2b-instruct',stream:true})});
    if(!response.ok)throw new Error(`Model download: ${response.status}`);
    let buffer='',last=0;
    for await(const chunk of response.body){buffer+=Buffer.from(chunk).toString('utf8');let newline;while((newline=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,newline);buffer=buffer.slice(newline+1);if(!line)continue;const data=JSON.parse(line);if(data.error)throw new Error(data.error);if(Date.now()-last>5000||data.status==='success'){console.log(data.status,data.total?Math.round(100*(data.completed||0)/data.total)+'%':'');last=Date.now();}}}
    if(!(await runtime.status()).models.includes('qwen3-vl:2b-instruct'))throw new Error('Model download did not complete');
    console.log('Local vision model ready.');
  }finally{runtime.stop();}
  const python=path.join(ROOT,'.venv/Scripts/python.exe');if(!fs.existsSync(python))throw new Error('Create the project Python environment before installing speech.');
  const speech=spawnSync(python,[path.join(ROOT,'speech/download.py')],{cwd:ROOT,windowsHide:true,stdio:'inherit'});if(speech.status!==0)throw new Error('Speech model installation failed');
  console.log('Local speech and vision setup complete. Start Aer with npm start.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
