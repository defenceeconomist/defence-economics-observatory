import test from 'node:test';
import assert from 'node:assert/strict';
import {prices} from '../site/adapters.js';

test('prices preserve monthly periods, distinguish missing readings and omit broad proxies', () => {
 const input = {category:'Ships', measure:'Equipment input', source_frequency:'M', latest_observation:'2026-10', latest_source_value:'156.2'};
 const data = {snapshot:'2026-11-30', series:[input,
  {...input, measure:'Equipment output', latest_observation:'2026-09', latest_source_value:129},
  {...input, category:'Aircraft', latest_source_value:' '},
  {...input, category:'Metals', measure:'Equipment output proxy'}]};
 assert.deepEqual(prices(data), {sourceDate:data.snapshot, warnings:[], rows:[
  {category:'Ships', input:{value:156.2, period:'2026-10'}, output:{value:129, period:'2026-09'}},
  {category:'Aircraft'}]});
 assert.throws(() => prices({series:[]}));
});

import {priceSummary,loaders,moduleLinks} from '../site/adapters.js';
import {pricePanel} from '../site/prices.js';
test('the price module reports the same quarterly indices and dates as the dashboard', async () => {
 const sample={snapshot:'2026-11-30',expectedAfter:'2027-01-20',quarters:['2026Q3'],series:[
  {measure:'Equipment output',category:'Ships',latest_chart_quarter:'2026Q3',values:[128.47]},
  {measure:'Equipment output proxy',category:'Metals',latest_chart_quarter:'2026Q3',values:[161]},
  {measure:'Equipment output',category:'Aircraft',latest_chart_quarter:'2026Q2',values:[null]}
 ]};
 assert.throws(()=>priceSummary({...sample,series:[]}));
 const report=priceSummary(sample);
 assert.deepEqual(report.indices,[{category:'Ships',value:128.47}]);
 assert.equal(report.sourceDate,sample.snapshot);
 assert.equal(report.expectedAfter,sample.expectedAfter);
 const panel=pricePanel(report,String,String);
 assert.match(panel,/128\.5/);
 assert.match(panel,/Q3 2026/);
 assert.match(panel,/2027-01-20/);
 try {
  for (const [hostname,root] of [['defenceeconomist.github.io','https://defenceeconomist.github.io/defence-supplier-prices/'],['localhost','/ons-defence-prices/']]) {
   globalThis.location={hostname};
   assert.equal(moduleLinks().prices,root);
   assert.equal(moduleLinks().explorer,root+'explorer.html');
   assert.deepEqual(await loaders.prices({fetcher:async url=>{
    assert.equal(url,root+'data.json');
    return {ok:true,json:async()=>sample};
   }}),report);
  }
 } finally {delete globalThis.location;}
});
