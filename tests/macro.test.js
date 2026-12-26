import test from 'node:test';
import assert from 'node:assert/strict';
import {macroRoot,macroSummary,loaders,refreshPanel} from '../site/adapters.js';

const sample={schema:1,sourceDate:'2026-12-26',year:2025,brent:['2026-12-22',93.05],sterling:['2026-12-26',1.2785],
 countries:{GBR:{name:'United Kingdom',burden:2.35,growth:0},FRA:{name:'France',inflation:1}}};
test('Macro chooses the private host only on the supported LAN',()=>{
 assert.equal(macroRoot('luke-mac-mini.local'),'/defencemacro/');
 for(const host of ['portal.example.org','defenceeconomist.github.io'])assert.equal(macroRoot(host),'https://defenceeconomist.github.io/defencemacro/');
});
test('Macro loads the compact feed, preserves zeroes and gaps and retains the last valid response',async()=>{
 const result=await loaders.macro({fetcher:async url=>{
  assert.equal(url,macroRoot()+'summary.json');
  return {ok:true,json:async()=>sample};
 }});
 assert.equal(result.countries[0].code,'FRA');
 assert.equal(result.countries[0].burden,undefined);
 assert.equal(result.countries[1].growth,0);
 const previous={data:result,retrievedAt:'prior',failed:false};
 const state=await refreshPanel(previous,()=>macroSummary({...sample,brent:[]}));
 assert.deepEqual(state,{...previous,failed:true});
 assert.throws(()=>macroSummary({...sample,countries:{GBR:{name:'UK',spend:'invalid'}}}));
});
