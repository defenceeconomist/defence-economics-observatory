const count = n => Number.isInteger(n) && n >= 0 ? n : null;
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
const warnings = value => Array.isArray(value) ? value.filter(x => typeof x === 'string') : [];
export function suppliers(data) {
 if (!Array.isArray(data?.companies)) throw new Error('Supplier snapshot format changed.');
 const top = [...data.companies].sort((a,b)=>(b.spend_m ?? -1)-(a.spend_m ?? -1)).slice(0,50);
 return {count:data.companies.length, period:typeof data.spending_period === 'string' ? data.spending_period : null, sourceDate:date(data.generated_at), warnings:warnings(data.warnings), start:date(data.weekly_period?.start), end:date(data.weekly_period?.end), movers:top.filter(c=>typeof c.name==='string' && Number.isFinite(c.weekly_summary?.change_pct)).sort((a,b)=>Math.abs(b.weekly_summary.change_pct)-Math.abs(a.weekly_summary.change_pct)).slice(0,3).map(c=>({name:c.name,change:c.weekly_summary.change_pct,start:date(c.weekly_summary.price_start),end:date(c.weekly_summary.price_end)}))};
}
function journalIssues(catalog) {
 return catalog.volumes.flatMap(v=>Array.isArray(v.issues)?v.issues.map(i=>({volume:String(v.number),issue:String(i.number)})):[])
  .filter(i=>/^\d+$/.test(i.volume) && /^\d+(?:-\d+)?$/.test(i.issue))
  .sort((a,b)=>Number(b.volume)-Number(a.volume)||parseInt(b.issue,10)-parseInt(a.issue,10));
}
export function journal(catalog, source, articles = []) {
 if (!Array.isArray(catalog?.volumes)) throw new Error('Journal catalogue format changed.');
 const volumes = catalog.volumes;
 const latest=journalIssues(catalog)[0];
 const seen=new Set();
 const recent=articles.filter(a=>{
  if(typeof a?.handle!=='string' || !a.handle.trim() || typeof a.title!=='string' || !a.title.trim() || seen.has(a.handle))return false;
  seen.add(a.handle);return true;
 }).slice(0,3).map(a=>({title:a.title,authors:Array.isArray(a.authors)?a.authors.filter(n=>typeof n==='string'&&n.trim()).join(', '):null,volume:a.volume,issue:a.issue,year:a.year??null,pages:a.pages??null,handle:a.handle,url:'/dpe/?'+new URLSearchParams({volume:a.volume,issue:a.issue,article:a.handle})}));
 return {count:count(catalog.count),volumes:volumes.length,issues:volumes.every(v=>Array.isArray(v.issues)) ? volumes.reduce((s,v)=>s+v.issues.length,0) : null,latest:latest ? `Volume ${latest.volume}, issue ${latest.issue}` : null,articles:recent,sourceDate:date(source?.synced_at??source?.retrieved_at),warnings:[]};
}
export async function loadJournal(options) {
 if(options?.fetcher) {
  const [catalog,source]=await Promise.all([readJson('/dpe/api/catalog',options),readJson('/dpe/api/source',options)]);
  let result=journal(catalog,source);const articles=[];
  for(const issue of journalIssues(catalog)) {
   const data=await readJson('/dpe/api/issue?'+new URLSearchParams({volume:issue.volume,number:issue.issue}),options);
   if(!Array.isArray(data?.articles))throw new Error('Journal article format changed.');
   articles.push(...data.articles.map(article=>({...article,volume:issue.volume,issue:issue.issue})));
   result=journal(catalog,source,articles);if(result.articles.length===3)break;
  }
  return result;
 }
 const {dpeRoot}=moduleUrls();
 const rootUrl=new URL(dpeRoot,location.origin);
 const configText=await readResponse(new URL('site-config.js',rootUrl).href,options,response=>response.text());
 const match=configText.match(/export default\s+(\{[^;]+\})\s*;/);
 if(!match)throw new Error('Journal data configuration is unavailable.');
 const config=JSON.parse(match[1]);
 const dataRoot=new URL(config.datasetBase,rootUrl);
 const [catalog,source,manifest]=await Promise.all([
  readJson(new URL('data/catalog.json',dataRoot),options),
  readJson(new URL('data/source.json',dataRoot),options),
  readJson(new URL('data/manifest.json',dataRoot),options),
 ]);
 let result=journal(catalog,source);const articles=[];
 for(const issue of journalIssues(catalog)) {
  const path=manifest.issues[`${issue.volume}:${issue.issue}`];if(!path)continue;
  const data=await readJson(new URL(path,dataRoot),options);
  if(!Array.isArray(data?.articles))throw new Error('Journal issue format changed.');
  articles.push(...data.articles.map(article=>({...article,volume:issue.volume,issue:issue.issue})));
  result=journal(catalog,source,articles);if(result.articles.length===3)break;
 }
 const dpePage=new URL(moduleUrls().dpePage,location.origin);
 result.articles=result.articles.map(article=>({...article,url:new URL(`?${new URLSearchParams({volume:article.volume,issue:article.issue,article:article.handle})}`,dpePage).href}));
 return result;
}
export function parliament(data) {
 const members=Array.isArray(data?.commons?.members)?data.commons.members:[];
 const questions=Number.isFinite(data?.questions?.total)?data.questions.total:null;
 if(!members.length&&questions===null)throw new Error('Parliament snapshot format changed.');
 const dates=[date(data?.commons?.fetchedAt),date(data?.questions?.fetchedAt)].filter(Boolean).sort();
 return {members:members.length,questions,sourceDate:dates.at(-1)??null,warnings:[]};
}
// The tunnel cannot serve the LAN research dashboard. Other hosts use the public snapshot.
export function macroRoot(host=globalThis.location?.hostname) {
 return ['localhost','127.0.0.1','luke-mac-mini.local','192.168.86.50'].includes(host)
  ? '/defencemacro/' : 'https://defenceeconomist.github.io/defencemacro/';
}
export function macroSummary(data) {
 const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&date(value);
 const quote=row=>Array.isArray(row)&&day(row[0])&&Number.isFinite(row[1])&&row[1]>0;
 if(data?.schema!==1||!day(data.sourceDate)||!Number.isInteger(data.year)||data.year<2010||
    !quote(data.brent)||!quote(data.sterling)||!data.countries?.GBR){
  throw new Error('Defence Macro summary unavailable.');
 }
 const countries=Object.entries(data.countries).map(([code,c])=>{
  if(!/^[A-Z]{3}$/.test(code)||!c?.name||typeof c.name!=='string'||
     ['burden','spend','growth','inflation'].some(k=>c[k]!=null&&!Number.isFinite(c[k]))) {
   throw new Error('Invalid Defence Macro country.');
  }
  return {...c,code};
 }).sort((a,b)=>a.name.localeCompare(b.name,'en-GB'));
 return {countries,year:data.year,brent:data.brent,sterling:data.sterling,sourceDate:data.sourceDate,retained:!!data.retained};
}

function moduleUrls() {
 const host=location.hostname;
 const localHost=host==='localhost'||host==='127.0.0.1'||host==='luke-mac-mini.local'||host==='192.168.86.50'||host.endsWith('.local')||/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
 return localHost?{
  pricesPage:'/ons-defence-prices/',
  suppliers:'/stockmonitor/assets/dashboard.json',supplierPage:'/stockmonitor/',dpeRoot:'/dpe/',dpePage:'/dpe/',
  parliament:'/parliament-watch/snapshot.json',parliamentPage:'/parliament-watch/',
 }:{
  pricesPage:'https://defenceeconomist.github.io/defence-supplier-prices/',
  suppliers:'https://defenceeconomist.github.io/stockmonitor/assets/dashboard.json',supplierPage:'https://defenceeconomist.github.io/stockmonitor/',
  dpeRoot:'https://defenceeconomist.github.io/dpeindex/',dpePage:'https://defenceeconomist.github.io/dpeindex/',
  parliament:'https://raw.githubusercontent.com/defenceeconomist/parliament-watch/main/dist/snapshot.json',
  parliamentPage:'https://github.com/defenceeconomist/parliament-watch/tree/main/dist',
 };
}
export function moduleLinks() {
 const urls=moduleUrls();return {macro:macroRoot(),suppliers:urls.supplierPage,dpe:urls.dpePage,parliament:urls.parliamentPage,prices:urls.pricesPage,explorer:urls.pricesPage+'explorer.html'};
}
async function loadParliament(options) { return parliament(await readJson(moduleUrls().parliament,options)); }

export function parseCsv(text, required = []) {
 const rows=[];let row=[],field='',quoted=false;
 text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){
   if(quoted && text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;
  }else if(!quoted && (c===',' || c==='\n' || c==='\r')){
   row.push(field);field='';
   if(c!==','){if(row.some(v=>v.trim()))rows.push(row);row=[];if(c==='\r' && text[i+1]==='\n')i++;}
  }else field+=c;
 }
 if(quoted)throw new Error('Unterminated CSV field.');
 row.push(field);if(row.some(v=>v.trim()))rows.push(row);
 const columns=rows.shift();
 if(!columns || required.some(key=>!columns.includes(key)))throw new Error('CSV format changed.');
 return rows.map(values=>{
  if(values.length!==columns.length)throw new Error('CSV row format changed.');
  return Object.fromEntries(columns.map((key,i)=>[key,values[i]]));
 });
}
export function monitoring({milestones,series,observations,sources}) {
 const stages={started:'Started',in_delivery:'In delivery',completed:'Completed',changed:'Changed'};
 const coverage={available:'Available',partial:'Partial',proxy_only:'Proxy only',gap:'Data gap'};
 const bySeries=new Map(series.map(r=>[r.id,r]));
 if(series.some(r=>!Object.hasOwn(coverage,r.coverage_status)) || observations.some(r=>!bySeries.has(r.series_id)))throw new Error('Monitoring data format changed.');
 // A single implementation event may be linked to several strategy actions.
 const events=new Map();
 for(const r of milestones){
  if(!date(r.milestone_date) || !r.title || !r.action_id || !Object.hasOwn(stages,r.implementation_stage))continue;
  const key=JSON.stringify([r.milestone_date,r.title,r.source_url]);
  if(!events.has(key))events.set(key,{title:r.title,date:r.milestone_date,stage:stages[r.implementation_stage],url:'/dis-toc/monitoring.html?action='+encodeURIComponent(r.action_id)});
 }
 const recentMilestones=[...events.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,3);
 // Retain the latest scalar observation per series; publication dates rank releases,
 // while period dates choose the latest observation within each series.
 const latest=new Map();
 const history=new Map();
 for(const r of observations){
  const definition=bySeries.get(r.series_id);
  if(r.dimension || !r.value?.trim() || !Number.isFinite(Number(r.value)) || !date(r.period_end) || !date(r.published_date) || definition.coverage_status==='gap' || definition.evidence_role==='context')continue;
  if(!history.has(r.series_id))history.set(r.series_id,[]);
  history.get(r.series_id).push(r);
  const old=latest.get(r.series_id);
  if(!old || r.period_end>old.period_end || (r.period_end===old.period_end && r.published_date>old.published_date))latest.set(r.series_id,r);
 }
 const metrics=[...latest.values()].sort((a,b)=>Date.parse(b.published_date)-Date.parse(a.published_date)||Date.parse(b.period_end)-Date.parse(a.period_end)).slice(0,3).map(r=>{
  const definition=bySeries.get(r.series_id);
  const previous=history.get(r.series_id).filter(p=>p.period_end<r.period_end).sort((a,b)=>b.period_end.localeCompare(a.period_end)||b.published_date.localeCompare(a.published_date))[0];
  const delta=previous?Number(r.value)-Number(previous.value):null;
  const trend=previous?{previousValue:Number(previous.value),previousPeriod:previous.reference_period,delta,percent:Number(previous.value)!==0?delta/Math.abs(Number(previous.value))*100:null}:null;
  return {trend,title:definition.label,value:Number(r.value),unit:definition.unit,period:r.reference_period,published:r.published_date,coverage:coverage[definition.coverage_status],url:'/dis-toc/implementation-measures.html#'+encodeURIComponent(definition.measure_id)};
 });
 const reviews=sources.map(r=>date(r.last_checked)).filter(Boolean).sort((a,b)=>Date.parse(b)-Date.parse(a));
 return {milestones:recentMilestones,metrics,sourceDate:reviews[0]??null,warnings:[]};
}
const monitoringFiles={
 milestones:['editable/monitoring_milestones.csv',['action_id','milestone_date','title','implementation_stage','source_url']],
 series:['editable/implementation_measure_series.csv',['id','measure_id','label','unit','coverage_status','evidence_role']],
 observations:['editable/implementation_measure_observations.csv',['series_id','reference_period','period_end','dimension','value','published_date']],
 sources:['editable/implementation_measure_sources.csv',['last_checked']]
};
export async function loadMonitoring(options) {
 const entries=await Promise.all(Object.entries(monitoringFiles).map(async([key,[path,columns]])=>[key,parseCsv(await readResponse('/dis-toc/data/'+path,options,response=>response.text()),columns)]));
 return monitoring(Object.fromEntries(entries));
}
async function readResponse(url, {fetcher = fetch, timeout = 12000, cache = 'no-store'} = {}, decode) {
 const controller = new AbortController();
 const timer=setTimeout(()=>controller.abort(),timeout);
 try { const response=await fetcher(url,{signal:controller.signal,cache}); if(!response.ok) throw new Error(`Request failed (${response.status}).`); return await decode(response); } finally {clearTimeout(timer);}
}
export async function readJson(url, options) {
 return readResponse(url,options,response=>response.json());
}

export function prices(data) {
 if (!Array.isArray(data?.series)) throw new Error('Price snapshot format changed.');
 const sectors = new Map();
 for (const series of data.series) {
  const kind = series?.measure;
  if (kind !== 'Equipment input' && kind !== 'Equipment output') continue;
  const {category, latest_observation: period, latest_source_value: rawValue} = series;
  if (typeof category !== 'string' || !category.trim()) continue;
  if (!sectors.has(category)) sectors.set(category, {category});
  const value = typeof rawValue === 'string' && rawValue.trim() ? Number(rawValue) : rawValue;
  if (series.source_frequency !== 'M' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || !Number.isFinite(value)) continue;
  sectors.get(category)[kind === 'Equipment input' ? 'input' : 'output'] = {period, value};
 }
 const rows = [...sectors.values()];
 if (!rows.some(row => row.input || row.output)) throw new Error('No monthly equipment price readings.');
 return {rows, sourceDate: date(data.snapshot), warnings: []};
}
const defenceStatisticsSeries = [
 {group:'expenditure', chart:'8821084856cdd4a2', variant:'3966cc51604b196a', label:'MOD defence spending (nominal)', sourceUnit:'£ million', unit:'GBP million'},
 {group:'personnel', chart:'655b95f46169c3a9', variant:'3b3c81f4a9fc499a', label:'UK Forces personnel', sourceUnit:'people', unit:'count'},
 {group:'expenditure', chart:'b4eee1014e844923', variant:'6f5d1dea29ce29dd', label:'UK defence export orders won', sourceUnit:'£ billion', unit:'GBP billion'},
];

export function defenceStatistics(data) {
 const sourceDate = date(data?.snapshot);
 if (!sourceDate || !Array.isArray(data.groups)) throw new Error('Defence statistics snapshot format changed.');
 const rows = defenceStatisticsSeries.map(({group,chart,variant,label,sourceUnit,unit}) => {
  const charts = data.groups.find(item => item.id === group)?.charts;
  const variants = charts?.find(item => item.id === chart)?.variants;
  const series = variants?.find(item => item.id === variant && item.unit === sourceUnit);
  const point = series?.points.findLast(item => item.status === 'Reported' && Number.isFinite(item.value));
  if (!point?.period) return {label,value:null};
  const source = typeof point.source === 'string' && point.source.startsWith('https://www.gov.uk/') ? point.source : null;
  return {label,value:point.value,unit,period:point.period,source};
 });
 if (rows.every(row => row.value === null)) throw new Error('No reviewed defence statistics readings.');
 return {rows, sourceDate, warnings: []};
}

export async function loadDefenceStatistics(options) {
 const base = '/defence-statistics/';
 const page = await readResponse(base,options,response=>response.text());
 // Dashboard releases fingerprint the application and its data in the same directory.
 const asset = page.match(/\bsrc=["']\.\/(assets\/[0-9a-f]{16})\/app\.js["']/)?.[1];
 if (!asset) throw new Error('Defence statistics release assets could not be found.');
 return defenceStatistics(await readJson(base+asset+'/data.json',{...options,cache:'force-cache'}));
}

const evaluationColumns = ['evaluation_id','source_title','country','source_report_date','review_date','selection_status','uk_mod_relevance'];

export function evaluations(rows) {
 const reviewed = rows.filter(row=>row.selection_status==='Include' && /^EVAL-\d+$/.test(row.evaluation_id)
  && row.source_title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(row.review_date) && date(row.review_date));
 reviewed.sort((a,b)=>b.review_date.localeCompare(a.review_date)
  || b.source_report_date.localeCompare(a.source_report_date) || a.evaluation_id.localeCompare(b.evaluation_id));
 const seen = new Set();
 const entries = [];
 for (const row of reviewed) {
  if (seen.has(row.evaluation_id)) continue;
  seen.add(row.evaluation_id);
  entries.push({
   title:row.source_title, country:row.country, reportDate:row.source_report_date,
   reviewed:row.review_date, relevance:row.uk_mod_relevance.trim(),
   url:'/evaluation-database/evaluation.html?'+new URLSearchParams({id:row.evaluation_id}),
  });
  if (entries.length === 3) break;
 }
 return {entries,sourceDate:entries[0]?.reviewed??null,warnings:[]};
}

export async function loadEvaluations(options) {
 const csv = await readResponse('/evaluation-database/evaluation_summaries.csv',options,response=>response.text());
 return evaluations(parseCsv(csv,evaluationColumns));
}

export function knowledgeArticles(data) {
 if (!Array.isArray(data?.articles)) throw new Error('Knowledge Base article format changed.');
 const articlePath = /^defenceeconomics\/notes\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.html$/i;
 const entries = data.articles.filter(article =>
  typeof article?.title === 'string' && article.title.trim() &&
  article.section === 'Defence Economics' &&
  typeof article.path === 'string' && articlePath.test(article.path) &&
  typeof article.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(article.date) &&
  date(article.date) && new Date(article.date).toISOString().slice(0,10) === article.date
 ).sort((a,b)=>b.date.localeCompare(a.date) || a.path.localeCompare(b.path));
 const seen = new Set();
 const articles = [];
 for (const {title,section,date,path,description} of entries) {
  if (seen.has(path)) continue;
  seen.add(path);
  articles.push({title,section,date,url:'/knowledgebase/'+path,
   description:typeof description === 'string' ? description : ''});
  if (articles.length === 3) break;
 }
 return {articles,sourceDate:articles[0]?.date??null,warnings:[]};
}

export async function loadKnowledgeArticles(options) {
 return knowledgeArticles(await readJson('/knowledgebase/data/latest-articles.json',options));
}

export function priceSummary(data) {
 const sourceDate=date(data?.snapshot), expectedAfter=date(data?.expectedAfter);
 if(!Array.isArray(data?.series)||!sourceDate)throw new Error('Missing price snapshot.');
 const quarter=data.quarters?.at(-1);
 if(!/^\d{4}Q[1-4]$/.test(quarter))throw new Error('Invalid chart quarter.');
 const indices=data.series.filter(s=>s.measure==='Equipment output' && s.latest_chart_quarter===quarter && Number.isFinite(s.values?.at(-1)))
  .map(s=>({category:s.category, value:s.values.at(-1)}));
 if(!indices.length)throw new Error('No quarterly equipment data.');
 return {sourceDate,expectedAfter,count:data.series.length,quarter,indices};
}
export const loaders = {
 macro:async options=>macroSummary(await readJson(macroRoot()+'summary.json',options)),
 prices:async options=>priceSummary(await readJson(moduleUrls().pricesPage+'data.json',options)),
 suppliers:async options=>suppliers(await readJson(moduleUrls().suppliers,options)),
 journal:loadJournal,
 parliament:loadParliament,
};
export async function refreshPanel(previous, loader, now = () => new Date().toISOString()) {
 try {return {data:await loader(),retrievedAt:now(),failed:false};} catch {return {...previous,failed:true};}
}

function latestYear(years) {
 const year=Math.max(...years);
 if (!Number.isInteger(year)) throw new Error('Missing reference year.');
 return year;
}
function topFive(rows) {
 const ranked=rows.filter(row=>typeof row.name==='string' && row.name.trim() && Number.isFinite(row.value) && row.value>0)
  .sort((a,b)=>b.value-a.value || a.name.localeCompare(b.name,'en-GB')).slice(0,5);
 if (!ranked.length) throw new Error('No qualifying observations.');
 return ranked;
}
export function militarySpending(data) {
 const year=latestYear(data.years);
 const index=data.years.indexOf(year);
 const rows=Object.values(data.countries).map(country=>{
  const [value,flag]=country.series?.usd?.[index]??[];
  return {name:country.name,value,flag};
 });
 return {year,rows:topFive(rows)};
}
export function armsTrade(response, year) {
 const data=response?.data;
 if (data?.year!==year || data.start!==year || !Array.isArray(data.nodes)) throw new Error('Missing annual arms trade network.');
 const exports=topFive(data.nodes.map(node=>({name:node.name,value:node.exports})));
 const imports=topFive(data.nodes.map(node=>({name:node.name,value:node.imports})));
 return {year,exports,imports};
}
export function conflictDeaths(data) {
 const year=latestYear(data.years);
 const rows=data.countries.map(country=>({name:country.name,value:country.annual.find(([observed])=>observed===year)?.[1]}));
 return {year,rows:topFive(rows)};
}
export function migrationFlows(data) {
 if (!Number.isInteger(data?.year) || data.basis!=='previous residence' || !Array.isArray(data.top)) throw new Error('Migration summary format changed.');
 const rows=data.top.filter(({origin,destination})=>typeof origin==='string' && origin.trim() &&
  typeof destination==='string' && destination.trim() && origin!==destination)
  .map(({origin,destination,value})=>({name:origin+' → '+destination,value}));
 return {year:data.year,rows:topFive(rows)};
}

const atlasLoaders = {
 spending:async options=>militarySpending(await readJson('/atlas-spending/data/sipri.json',options)),
 arms:async options=>{
  const [series,world]=await Promise.all([
   readJson('/atlas-arms-trade/data/transfers.json',options),
   readJson('/atlas-arms-trade/data/world.json',options)
  ]);
  const year=latestYear(Object.keys(series).map(Number));
  const nodes=new Map(world.features.map(({properties:{id,name}})=>[id,{name,exports:0,imports:0}]));
  for(const [from,to,tiv] of series[year]){
   nodes.get(from).exports+=tiv;
   nodes.get(to).imports+=tiv;
  }
  return armsTrade({data:{year,start:year,nodes:[...nodes.values()]}},year);
 },
 conflict:async options=>conflictDeaths(await readJson('/atlas-conflict/data/fatalities.json',options)),
 migration:async options=>migrationFlows(await readJson('/atlas-migration/country-flow-summary.json',options)),
};
export async function refreshAtlas(previous = {}, options, now) {
 const entries=await Promise.all(Object.entries(atlasLoaders).map(async([key,load])=>
  [key,await refreshPanel(previous[key],()=>load(options),now)]));
 return Object.fromEntries(entries);
}
