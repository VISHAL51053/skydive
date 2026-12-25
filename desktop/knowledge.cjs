const fs=require('node:fs');const {join}=require('node:path');const {XMLParser}=require('fast-xml-parser');const {ROOT}=require('./local-runtime.cjs');
const DAY=86400000;
const SOURCES=Object.freeze([
  {id:'bbc-tech',name:'BBC Technology',url:'https://feeds.bbci.co.uk/news/technology/rss.xml'},
  {id:'nasa',name:'NASA',url:'https://www.nasa.gov/feed/'},
  {id:'python',name:'Python Blog',url:'https://blog.python.org/feeds/posts/default?alt=rss'},
  {id:'ollama',name:'Ollama Releases',url:'https://github.com/ollama/ollama/releases.atom'}
]);
const text=value=>String(typeof value==='object'?value?.['#text']||'':value||'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|lt|gt|quot);/g,' ').replace(/\s+/g,' ').trim();
const list=value=>Array.isArray(value)?value:value?[value]:[];
function parseFeed(xml,source,now=new Date().toISOString()){
  const parsed=new XMLParser({ignoreAttributes:false,processEntities:false,htmlEntities:false}).parse(xml);
  const entries=list(parsed.rss?.channel?.item||parsed.feed?.entry);
  return entries.slice(0,80).flatMap(entry=>{
    const link=typeof entry.link==='string'?entry.link:list(entry.link).find(l=>l['@_rel']==='alternate')?.['@_href']||list(entry.link)[0]?.['@_href'];
    let url;try{url=new URL(link);if(url.protocol!=='https:'||url.username||url.password)return [];}catch{return [];}
    const title=text(entry.title).slice(0,300);if(!title)return [];
    const rawDate=entry.pubDate||entry.published||entry.updated;const date=Date.parse(rawDate);
    return [{title,url:url.href,summary:text(entry.description||entry.summary||entry.content).slice(0,1400),publishedAt:Number.isFinite(date)?new Date(date).toISOString():null,retrievedAt:now,source:source.name,sourceId:source.id}];
  });
}
async function fetchFeed(url,fetcher=fetch){
  const origin=new URL(url).origin;let target=url;
  for(let redirects=0;redirects<4;redirects++){
    const response=await fetcher(target,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'AerLocalKnowledge/0.2 (+local personal RSS reader)'}});
    if(response.status>=300&&response.status<400){const next=new URL(response.headers.get('location'),target);if(next.origin!==origin)throw new Error('Cross-origin feed redirect refused');target=next.href;continue;}
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    let size=0;const chunks=[];for await(const chunk of response.body){size+=chunk.length;if(size>2000000){await response.body.cancel().catch(()=>{});throw new Error('Feed exceeds 2 MB');}chunks.push(Buffer.from(chunk));}return Buffer.concat(chunks).toString('utf8');
  }
  throw new Error('Too many feed redirects');
}
class Knowledge {
  constructor({directory=join(ROOT,'data'),fetcher=fetch}={}){this.directory=directory;this.fetcher=fetcher;this.file=join(directory,'knowledge.json');this.cache={version:1,sources:{},entries:[]};this.refreshing=null;try{const data=JSON.parse(fs.readFileSync(this.file,'utf8'));if(data.version===1)this.cache=data;}catch{}}
  status(){return {sources:SOURCES.map(s=>({...s,...this.cache.sources[s.id]})),count:this.cache.entries.length,refreshing:Boolean(this.refreshing)};}
  refresh(force=false){if(this.refreshing)return this.refreshing;this.refreshing=this.performRefresh(force).finally(()=>this.refreshing=null);return this.refreshing;}
  async performRefresh(force){
    const now=Date.now();
    for(const source of SOURCES){
      const state=this.cache.sources[source.id]||{};
      if(!force&&state.lastSuccess&&now-Date.parse(state.lastSuccess)<DAY)continue;
      if(!force&&state.lastAttempt&&now-Date.parse(state.lastAttempt)<3600000)continue;
      const attempted=new Date().toISOString();
      try{
        const xml=await fetchFeed(source.url,this.fetcher);const entries=parseFeed(xml,source,attempted);
        if(!entries.length)throw new Error('No readable feed entries');
        const merged=new Map(this.cache.entries.filter(e=>e.sourceId===source.id).map(e=>[e.url,e]));entries.forEach(e=>merged.set(e.url,e));
        this.cache.entries=[...this.cache.entries.filter(e=>e.sourceId!==source.id),...Array.from(merged.values()).sort((a,b)=>Date.parse(b.publishedAt||b.retrievedAt)-Date.parse(a.publishedAt||a.retrievedAt)).slice(0,120)];
        this.cache.sources[source.id]={lastAttempt:attempted,lastSuccess:attempted,error:null};
      }catch(error){this.cache.sources[source.id]={...state,lastAttempt:attempted,error:error.message};}
    }
    fs.mkdirSync(this.directory,{recursive:true});const temporary=this.file+'.tmp';fs.writeFileSync(temporary,JSON.stringify(this.cache));fs.renameSync(temporary,this.file);return this.status();
  }
  search(query,{now=Date.now()}={}){
    const stop=new Set(['what','which','about','tell','latest','today','recent','news','updates','daily','please','give','have','with','that','this','there','knowledge','result','times','explain','the','and','for','are','was','how','who','why','can','does','from']);
    const terms=[...new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g)||[])].filter(t=>!stop.has(t));
    const current=/\b(latest|today|current|recent|news|updated?|now)\b/i.test(query);
    if(!current&&!terms.length)return [];
    const candidates=this.cache.entries.filter(e=>!current||(e.publishedAt&&now-Date.parse(e.publishedAt)<=7*DAY&&Date.parse(e.publishedAt)<=now+DAY&&now-Date.parse(e.retrievedAt)<=2*DAY));
    return candidates.map(entry=>{const title=entry.title.toLowerCase(),body=(entry.title+' '+entry.summary+' '+(entry.source||'')).toLowerCase();return {entry,score:terms.reduce((score,term)=>score+(title.includes(term)?4:body.includes(term)?1:0),0)};}).filter(item=>item.score>0||!terms.length).sort((a,b)=>b.score-a.score||Date.parse(b.entry.publishedAt||b.entry.retrievedAt)-Date.parse(a.entry.publishedAt||a.entry.retrievedAt)).slice(0,5).map(item=>item.entry);
  }
}
module.exports={Knowledge,SOURCES,parseFeed,fetchFeed};
