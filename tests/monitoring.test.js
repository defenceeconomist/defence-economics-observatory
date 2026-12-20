import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv,monitoring,loadMonitoring} from '../site/adapters.js';

test('CSV supports quoted commas, escaped quotes, multiline fields, BOM and CRLF',()=>{
 assert.deepEqual(parseCsv('\uFEFFid,note\r\na,"one, ""two""\nthree"\r\n',['id','note']),[{id:'a',note:'one, "two"\nthree'}]);
 assert.throws(()=>parseCsv('wrong\nvalue',['id']));
 assert.throws(()=>parseCsv('id,note\na,"unfinished'));
 assert.throws(()=>parseCsv('id,note\na'));
});

test('milestones are dated, deduplicated across actions and retain delivery stage',()=>{
 const event=(title,day,action_id='a')=>({title,milestone_date:day,action_id,implementation_stage:'started',source_url:'https://example.com/'+title});
 const result=monitoring({milestones:[event('Old','2025-01-01'),event('New','2026-12-01'),event('New','2026-12-01','b'),event('Middle','2026-11-30'),event('Third','2026-11-29'),event('Invalid','bad')],series:[],observations:[],sources:[]});
 assert.deepEqual(result.milestones.map(m=>m.title),['New','Middle','Third']);
 assert.equal(result.milestones[0].stage,'Started');assert.equal(result.sourceDate,null);
 assert.equal(result.milestones[0].url,'/dis-toc/monitoring.html?action=a');
});

test('metric releases retain latest scalar per series, real zeroes, periods and proxy labels',()=>{
 const definition=(id,coverage_status='partial',evidence_role='partial')=>({id,label:id,measure_id:'measure-'+id,unit:'count',coverage_status,evidence_role});
 const observation=(series_id,period_end,published_date,value='12',dimension='')=>({series_id,period_end,published_date,value,dimension,reference_period:period_end.slice(0,4)});
 const input={milestones:[],series:[definition('a'),definition('b','proxy_only','proxy'),definition('c'),definition('context','gap','context')],observations:[observation('a','2024-12-31','2026-12-02'),observation('a','2025-12-31','2026-11-27'),observation('b','2026-03-31','2026-12-01','0'),observation('c','2025-12-31','2026-11-01'),observation('c','2026-03-31','2026-12-03','999','region'),observation('context','2026-12-01','2026-12-03')],sources:[{last_checked:'2026-12-03'}]};
 const result=monitoring(input);
 assert.deepEqual(result.metrics.map(m=>m.title),['b','a','c']);
 assert.equal(result.metrics[0].value,0);assert.equal(result.metrics[0].coverage,'Proxy only');
 assert.equal(result.metrics[1].period,'2025');assert.equal(result.metrics[1].published,'2026-11-27');
 assert.equal(result.metrics[1].url,'/dis-toc/implementation-measures.html#measure-a');
 assert.equal(result.sourceDate,'2026-12-03');
 assert.throws(()=>monitoring({...input,series:[]}));
 assert.deepEqual(monitoring({...input,observations:[]}).metrics,[]);
});

test('a missing monitoring dataset rejects the feed instead of publishing partial totals',async()=>{
 await assert.rejects(loadMonitoring({fetcher:async()=>({ok:false,status:404})}));
});

test('metric trends use the nearest earlier period and latest revision within the same scalar series',()=>{
 const row=(series_id,period_end,value,published_date='2026-12-01',dimension='')=>({series_id,period_end,reference_period:period_end.slice(0,4),value,published_date,dimension});
 const result=monitoring({milestones:[],sources:[],series:[{id:'a',label:'A',measure_id:'m',unit:'count',coverage_status:'partial'}],observations:[row('a','2023-12-31','10'),row('a','2024-12-31','40','2026-10-01'),row('a','2024-12-31','50'),row('a','2025-12-31','60'),row('a','2025-12-31','999','2026-12-02','region'),row('a','2024-06-30',''),row('a','2025-06-30','not numeric')]});
 assert.deepEqual(result.metrics[0].trend,{previousValue:50,previousPeriod:'2024',delta:10,percent:20});
});

test('trends preserve decreases, zeroes, percentage-point deltas and missing comparators',()=>{
 const metric=(unit,previous,current)=>monitoring({milestones:[],sources:[],series:[{id:'a',label:'A',measure_id:'m',unit,coverage_status:'partial'}],observations:[...(previous==null?[]:[{series_id:'a',period_end:'2024-12-31',reference_period:'2024',value:String(previous),published_date:'2026-01-01'}]),{series_id:'a',period_end:'2025-12-31',reference_period:'2025',value:String(current),published_date:'2026-12-01'}]}).metrics[0];
 assert.equal(metric('count',100,75).trend.percent,-25);
 assert.equal(metric('count',100,0).trend.percent,-100);
 assert.equal(metric('count',0,5).trend.percent,null);
 assert.equal(metric('count',0,0).trend.delta,0);
 assert.equal(metric('count',null,5).trend,null);
 assert.equal(metric('percent',40,45).trend.delta,5);
});
