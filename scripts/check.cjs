const {spawnSync}=require('node:child_process');
const fs=require('node:fs');const path=require('node:path');
let failed=false;
for(const directory of ['desktop','ui','scripts','tests'])for(const file of fs.readdirSync(directory)){
  if(!/\.(cjs|js)$/.test(file))continue;
  const target=path.join(directory,file);const browser=target.startsWith('ui');
  const result=spawnSync(process.execPath,browser?['--input-type=module','--check']:['--check',target],{input:browser?fs.readFileSync(target):undefined,encoding:'utf8'});
  if(result.status!==0){failed=true;console.error(target,result.stderr);}
}
if(failed)process.exitCode=1;else console.log('JavaScript syntax checks passed.');
