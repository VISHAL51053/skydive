const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {Knowledge,parseFeed,fetchFeed}=require('../desktop/knowledge.cjs');
const source={id:'test',name:'Example'};
test('RSS strips markup, preserves source dates and rejects unsafe links',()=>{
  const xml='<rss><channel><item><title>Release</title><link>https://example.org/release</link><description><![CDATA[<b>New version</b>]]></description><pubDate>Tue, 15 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>';
  const entries=parseFeed(xml,source);assert.equal(entries.length,1);assert.equal(entries[0].summary,'New version');assert.equal(entries[0].publishedAt,'2026-12-15T10:00:00.000Z');
});
test('Atom alternate links are used and absent publication dates are not invented',()=>{
  const entries=parseFeed('<feed><entry><title>Release</title><link rel="self" href="https://example.org/feed"/><link rel="alternate" href="https://example.org/article"/></entry></feed>',source);
  assert.equal(entries[0].url,'https://example.org/article');assert.equal(entries[0].publishedAt,null);
});
test('fresh queries exclude old published or stale retrieved facts',()=>{
  const library=new Knowledge({directory:path.join(os.tmpdir(),'aer-no-existing-index')});const now=Date.parse('2026-12-15T12:00:00Z');
  library.cache.entries=[{title:'New Python',summary:'release',publishedAt:'2026-12-15',retrievedAt:'2026-12-15'},{title:'Old Python',summary:'release',publishedAt:'2025-01-01',retrievedAt:'2026-12-15'},{title:'Stale Python',summary:'release',publishedAt:'2026-12-14',retrievedAt:'2026-12-10'}];
  assert.deepEqual(library.search('latest Python news',{now}).map(e=>e.title),['New Python']);
});
test('cross-origin redirects cannot fetch arbitrary internal destinations',async()=>{
  await assert.rejects(fetchFeed('https://example.org/feed',async()=>new Response('',{status:302,headers:{location:'http://127.0.0.1:11435/'}})),/Cross-origin/);
});
test('failed refresh preserves cached sources and success timestamps',async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'aer-knowledge-'));
  try{const library=new Knowledge({directory,fetcher:async()=>{throw new Error('offline');}});library.cache.sources['nasa']={lastSuccess:'2026-12-01T00:00:00Z'};library.cache.entries=[{sourceId:'nasa',title:'Saved entry'}];
    await library.refresh(true);assert.equal(library.cache.entries.length,1);assert.equal(library.cache.sources.nasa.lastSuccess,'2026-12-01T00:00:00Z');assert.equal(library.cache.sources.nasa.error,'offline');
  }finally{fs.rmSync(directory,{recursive:true});}
});
