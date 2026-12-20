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
