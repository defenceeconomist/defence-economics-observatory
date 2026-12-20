import test from 'node:test';
import assert from 'node:assert/strict';
import {journal,loadJournal,refreshPanel} from '../site/adapters.js';

const article=(handle,title=handle)=>({handle,title,authors:['First Author','Second Author'],year:'2026',pages:'10-20'});
const catalog={count:8,volumes:[{number:'9',issues:[{number:'10'},{number:'2'}]},{number:'37',issues:[{number:'5-6'},{number:'4'}]}]};

test('journal loads newest numeric issues and fills three distinct article links in issue order',async()=>{
 const requested=[];
 const responses={
  '/dpe/api/catalog':catalog,
  '/dpe/api/source':{synced_at:'2026-10-14'},
  '/dpe/api/issue?volume=37&number=5-6':{articles:[article('RePEc:a&b','First & latest'),article('RePEc:a&b'),article('bad','')]},
  '/dpe/api/issue?volume=37&number=4':{articles:[article('second'),article('third'),article('fourth')]}
 };
 const result=await loadJournal({fetcher:async url=>{requested.push(url);assert.ok(Object.hasOwn(responses,url),url);return {ok:true,json:async()=>responses[url]};}});
 assert.equal(result.latest,'Volume 37, issue 5-6');
 assert.deepEqual(result.articles.map(a=>a.title),['First & latest','second','third']);
 assert.equal(result.articles[0].authors,'First Author, Second Author');
 assert.equal(result.articles[0].pages,'10-20');
 assert.equal(result.sourceDate,'2026-10-14');
 const link=new URL(result.articles[0].url,'https://example.com');
 assert.equal(link.pathname,'/dpe/');
 assert.equal(link.searchParams.get('article'),'RePEc:a&b');
 assert.equal(link.searchParams.get('volume'),'37');
 assert.equal(link.searchParams.get('issue'),'5-6');
 assert.equal(requested.length,4);
});

test('journal supports an empty catalogue and missing optional article metadata',async()=>{
 const empty=await loadJournal({fetcher:async url=>({ok:true,json:async()=>url.endsWith('catalog')?{count:0,volumes:[]}:{} })});
 assert.equal(empty.count,0);assert.equal(empty.latest,null);assert.deepEqual(empty.articles,[]);
 const result=journal(catalog,{},[{handle:'x',title:'Title',volume:'37',issue:'4'}]);
 assert.equal(result.articles[0].authors,null);assert.equal(result.articles[0].year,null);
 assert.equal(result.articles[0].pages,null);
});

test('an invalid or unavailable issue preserves the previous complete snapshot',async()=>{
 for(const issueResponse of [{ok:false,status:503},{ok:true,json:async()=>({wrong:[]})}]){
  const previous={data:{articles:[{title:'Saved article'}]},retrievedAt:'earlier',failed:false};
  const fetcher=async url=>url.includes('/issue?')?issueResponse:{ok:true,json:async()=>url.endsWith('catalog')?catalog:{}};
  assert.deepEqual(await refreshPanel(previous,()=>loadJournal({fetcher})),{...previous,failed:true});
 }
});
