import test from 'node:test';
import assert from 'node:assert/strict';
import {suppliers,journal,readJson,refreshPanel,militarySpending,armsTrade,conflictDeaths,migrationFlows,refreshAtlas,loadEvaluations} from '../site/adapters.js';
import {catalogue,filterCatalogue,categories} from '../site/catalogue.js';
test('weekly movers use published returns, exclude missing and out-of-top-50 firms',()=>{
 const companies=Array.from({length:51},(_,i)=>({name:`Firm ${i}`,spend_m:100-i,weekly_summary:{change_pct:i===50?999:i===4?-20:i/10}}));
 companies[0].weekly_summary.change_pct=null;
 const result=suppliers({companies});assert.equal(result.count,51);assert.equal(result.movers[0].name,'Firm 4');assert.equal(result.movers[0].change,-20);assert.equal(result.movers.length,3);assert.equal(result.sourceDate,null);
});
test('journal finds latest numeric issue independent of ordering',()=>{
 const result=journal({count:12,volumes:[{number:'9',issues:[{number:'10'},{number:'2'}]},{number:'8',issues:[]}]},{synced_at:'bad'});
 assert.equal(result.latest,'Volume 9, issue 10');assert.equal(result.issues,2);assert.equal(result.sourceDate,null);assert.equal(journal({volumes:[]},{}).count,null);
});
test('Atlas rankings use the latest year and preserve distinct measures',()=>{
 const spending=militarySpending({years:[2023,2025,2024],countries:{
  first:{name:'First',series:{usd:[[40],[30,'estimate'],[20]]}},
  second:{name:'Second',series:{usd:[[0],[20],[600]]}},
  missing:{name:'Missing',series:{usd:[[999],null,[999]]}},
  zero:{name:'Zero',series:{usd:[[0],[0],[0]]}},
 }});
 assert.deepEqual(spending,{year:2025,rows:[{name:'First',value:30,flag:'estimate'},{name:'Second',value:20,flag:undefined}]});
 const network={data:{year:2025,start:2025,nodes:[{name:'A',exports:20,imports:10},{name:'B',exports:0,imports:20}]}};
 assert.equal(armsTrade(network,2025).exports[0].name,'A');
 assert.equal(armsTrade(network,2025).imports[0].name,'B');
 assert.throws(()=>armsTrade({...network,data:{...network.data,start:2021}},2025));
 const conflict=conflictDeaths({years:[2025,2024],countries:[
  {name:'A',annual:[[2025,10,8,50,7]]},{name:'B',annual:[[2024,1000],[2025,20,18,22,1]]},
 ]});
 assert.deepEqual(conflict.rows.map(row=>row.name),['B','A']);
 assert.deepEqual(migrationFlows({year:2023,basis:'previous residence',top:[{origin:'A',destination:'B',value:3}]}).rows,[{name:'A → B',value:3}]);
 assert.throws(()=>suppliers({}));assert.throws(()=>journal({},{}));
});
test('Atlas caps each ranking at the five highest qualifying observations', () => {
 const countries = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
 const expected = ['G', 'F', 'E', 'D', 'C'];
 const spending = militarySpending({years: [2025], countries: countries.map((name, i) => ({name, series: {usd: [[i + 1]]}}))});
 const arms = armsTrade({data: {year: 2025, start: 2025, nodes: countries.map((name, i) => ({name, exports: i + 1, imports: countries.length - i}))}}, 2025);
 const conflict = conflictDeaths({years: [2025], countries: countries.map((name, i) => ({name, annual: [[2025, i + 1]]}))});
 const migration = migrationFlows({year: 2023, basis: 'previous residence', top: countries.map((origin, i) => ({origin, destination: 'H', value: i + 1}))});

 for (const rows of [spending.rows, arms.exports, conflict.rows]) {
  assert.deepEqual(rows.map(row => row.name), expected);
 }
 assert.deepEqual(arms.imports.map(row => row.name), ['A', 'B', 'C', 'D', 'E']);
 assert.deepEqual(migration.rows.map(row => row.name), expected.map(name => name + ' → H'));
});
test('Atlas refresh keeps successful modules and identifies a stale ranking independently',async()=>{
 const payloads={
  '/atlas-spending/data/sipri.json':{years:[2025],countries:{a:{name:'A',series:{usd:[[6]]}}}},
  '/atlas-arms-trade/data/transfers.json':{2025:[['A','B',5],['B','A',3]]},
  '/atlas-arms-trade/data/world.json':{features:[{properties:{id:'A',name:'A'}},{properties:{id:'B',name:'B'}}]},
  '/atlas-migration/country-flow-summary.json':{year:2023,basis:'previous residence',top:[{origin:'A',destination:'B',value:3}]},
 };
 const conflict={data:{year:2024,rows:[{name:'C',value:4}]},retrievedAt:'old',failed:false};
 const states=await refreshAtlas({conflict},{fetcher:async url=>({ok:Object.hasOwn(payloads,url),status:503,json:async()=>payloads[url]})},()=> 'now');
 assert.equal(states.spending.retrievedAt,'now');
 assert.equal(states.arms.data.exports[0].value,5);
 assert.equal(states.migration.data.year,2023);
 assert.deepEqual(states.conflict,{...conflict,failed:true});
});
test('request errors, invalid JSON and timeouts reject',async()=>{
 await assert.rejects(readJson('/',{fetcher:async()=>({ok:false,status:503})}));
 await assert.rejects(readJson('/',{fetcher:async()=>({ok:true,json:async()=>{throw new SyntaxError();}})}));
 await assert.rejects(readJson('/',{timeout:5,fetcher:(_,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))))}));
});
test('partial outage preserves successful panel and dates',async()=>{
 const old={data:{count:3},retrievedAt:'old',failed:false};
 const [bad,good]=await Promise.all([refreshPanel(old,async()=>{throw Error();}),refreshPanel(undefined,async()=>({count:7}),()=> 'new')]);
 assert.deepEqual(bad,{...old,failed:true});assert.equal(good.data.count,7);assert.equal(good.retrievedAt,'new');
 assert.deepEqual(await refreshPanel(undefined,async()=>{throw Error();}),{failed:true});
});
test('search combines terms and category, supports tags and empty results',()=>{
 assert.ok(filterCatalogue(catalogue,'SIPRI').some(item=>item.id==='arms'));assert.equal(filterCatalogue(catalogue,'sipri',categories[1])[0]?.id,'arms');
 assert.equal(filterCatalogue(catalogue,'supplier payments')[0].id,'suppliers');assert.equal(filterCatalogue(catalogue,'nonexistent topic').length,0);assert.equal(filterCatalogue(catalogue).length,24);
 assert.equal(filterCatalogue(catalogue,'MOD official statistics',categories[2])[0]?.url,'/defence-statistics/');
 assert.equal(filterCatalogue(catalogue,'defence economics knowledge base',categories[2])[0]?.url,'/knowledgebase/defenceeconomics/');
 assert.equal(filterCatalogue(catalogue,'defence economics research library',categories[2])[0]?.url,'/researchlibrary/collections/defence-economics');
 assert.equal(filterCatalogue(catalogue,'parliament briefing',categories[2])[0]?.url,'/parliament-watch/');
 const atlas=catalogue.find(item=>item.id==='defence-atlas');
 assert.equal(atlas.url,'/atlas/');
 assert.deepEqual(filterCatalogue(catalogue, 'Field Atlas'), []);
 assert.deepEqual(atlas.links.map(link=>link.url),['/atlas-spending/','/atlas-arms-trade/','/atlas-deployment/','/atlas-conflict/','/atlas-terrorism/','/atlas-migration/']);
 const catalogueUrls=new Set(catalogue.flatMap(item=>[item.url,...item.links.map(link=>link.url)]));
 for(const url of [
  '/defence-atlas/spending/','/defence-atlas/conflict/','/defence-atlas/migration/','/defence-atlas/uk-industry/',
  '/milequipquality-performance/','/knowledgegraph/countries/gbr/','/field-atlas/','/defence-atlas/field-atlas/'
 ]) assert.equal(catalogueUrls.has(url),false,url);
 assert.equal(new Set(catalogue.map(x=>x.id)).size,catalogue.length);
 assert.equal(filterCatalogue(catalogue,'military balance',categories[1])[0]?.url,'/knowledgegraph/');
 assert.deepEqual(new Set(catalogue.map(item => item.group)), new Set(['tools', 'research']));
 assert.equal(atlas.group, 'tools');
 assert.equal(catalogue.find(item => item.id === 'knowledge').group, 'research');
 for(const item of catalogue){assert.ok(categories.includes(item.category));assert.ok(item.url.startsWith('/'));}
});


test('evaluation feed shows the three latest reviewed inclusions with MOD relevance and record links',async()=>{
 const csv = [
  'evaluation_id,source_title,country,source_report_date,review_date,selection_status,uk_mod_relevance',
  'EVAL-001,Earlier review,UK,2026-12-01,2026-09-17,Include,A',
  'EVAL-002,Latest review,Canada,2024-01,2026-10-18,Include,"Relevance, with context"',
  'EVAL-003,Newer report,UK,2025-06,2026-09-17,Include,C',
  'EVAL-004,Unpublished,UK,2026-12-01,2026-12-02,Hold,D',
  'EVAL-005,Old report,UK,2024-12,2026-09-17,Include,E',
  'EVAL-006,Undated review,UK,2026-12-01,,Include,F',
  'EVAL-002,Duplicate,Canada,2024-01,2026-10-18,Include,G',
 ].join('\n');
 const result=await loadEvaluations({fetcher:async url=>{
  assert.equal(url,'/evaluation-database/evaluation_summaries.csv');
  return {ok:true,text:async()=>csv};
 }});
 assert.deepEqual(result.entries.map(entry=>entry.title),['Latest review','Earlier review','Newer report']);
 assert.equal(result.entries[0].relevance,'Relevance, with context');
 assert.equal(result.entries[0].url,'/evaluation-database/evaluation.html?id=EVAL-002');
 assert.equal(result.sourceDate,'2026-10-18');
});
