import {catalogue,categories,filterCatalogue} from './catalogue.js?v=20261221-1';
import {loaders,refreshAtlas,refreshPanel} from './feeds.js?v=20261221-1';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=value=>value==null?'Unavailable':value.toLocaleString('en-GB');
const date=value=>value?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'}).format(new Date(value)):'Unavailable';
const time=value=>value?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value)):'Unavailable';
for (const section of document.querySelectorAll('[data-catalogue]')) {
 const items = catalogue.filter(item => item.group === section.dataset.catalogue);
 const search = section.querySelector('input');
 const filters = section.querySelector('.filters');
 const count = section.querySelector('[role="status"]');
 const clear = section.querySelector('.result-line button');
 const results = section.querySelector('.catalogue');
 const all = 'All resources';
 let category = all;

 function renderCatalogue() {
  const matches = filterCatalogue(items, search.value, category);
  count.textContent = `${matches.length} of ${items.length} resources`;
  clear.hidden = !search.value && category === all;
  results.innerHTML = matches.length?matches.map(item=>`<article class="resource"><span class="resource-type">${esc(item.type)} · ${esc(item.category)}</span><h3><a href="${esc(item.url)}">${esc(item.title)}</a></h3><p>${esc(item.description)}</p>${item.availability ? `<p class="warning">${esc(item.availability)}</p>` : ''}<div class="resource-bottom"><a href="${esc(item.url)}">Open ${esc(item.title)}</a>${item.links.map(link=>`<a href="${esc(link.url)}">${esc(link.title)}</a>`).join('')}</div></article>`).join(''):'<div class="empty"><h3>No matching resources</h3><p>Try another topic or clear the filters to see all resources.</p></div>';
  for (const button of filters.children) {
   button.setAttribute('aria-pressed', String(button.textContent === category));
  }
 }

 const groupCategories = categories.filter(label => items.some(item => item.category === label));
 for (const label of [all, ...groupCategories]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', () => {
   category = label;
   renderCatalogue();
  });
  filters.append(button);
 }
 search.addEventListener('input', renderCatalogue);
 clear.addEventListener('click', () => {
  category = all;
  search.value = '';
  renderCatalogue();
  search.focus();
 });
 renderCatalogue();
}
const row=(label,value)=>`<div class="data-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
const metric=(value,label)=>`<div class="metric">${esc(value)}</div><p class="metric-label">${esc(label)}</p>`;
function metricValue(value,unit){
 const formatted=value.toLocaleString('en-GB',{maximumFractionDigits:3});
 if(unit==='GBP million')return value>=1000?'£'+(value/1000).toLocaleString('en-GB',{maximumFractionDigits:3})+'bn':'£'+formatted+'m';
 if(unit==='GBP billion')return '£'+formatted+'bn';
 if(unit==='percent')return formatted+'%';
 return formatted+(unit && unit!=='count'?' '+unit:'');
}
function metricTrend(m){
 if(!m.trend)return '';
 const {delta,percent,previousValue,previousPeriod}=m.trend;
 const magnitude=m.unit==='percent'?Math.abs(delta):percent==null?Math.abs(delta):Math.abs(percent);
 const change=delta===0?'No change':(delta>0?'↑ Up ':'↓ Down ')+(m.unit==='percent'?magnitude.toLocaleString('en-GB',{maximumFractionDigits:2})+' percentage points':percent==null?metricValue(magnitude,m.unit):magnitude.toLocaleString('en-GB',{maximumFractionDigits:1})+'%');
 return `<p class="feed-trend">${esc(change)} vs ${esc(previousPeriod)} (${esc(metricValue(previousValue,m.unit))})</p>`;
}
function renderPrices({rows}) {
 const periods = new Set(rows.flatMap(row => [row.input, row.output].filter(Boolean).map(reading => reading.period)));
 const month = period => new Intl.DateTimeFormat('en-GB', {month:'short', year:'numeric', timeZone:'UTC'}).format(new Date(period+'-01T00:00:00Z'));
 const commonPeriod = periods.size === 1 ? month([...periods][0]) : '';
 function cell(reading) {
  if (!reading) return '<td>Unavailable</td>';
  return `<td>${reading.value.toFixed(1)}${commonPeriod ? '' : `<small>${month(reading.period)}</small>`}</td>`;
 }
 return `<table class="price-table"><caption>UK producer price indices · 2015 = 100${commonPeriod ? ' · '+commonPeriod : ''}</caption><thead><tr><th scope="col">Industry</th><th scope="col">Materials and fuels input</th><th scope="col">Factory-gate output</th></tr></thead><tbody>${rows.map(row => `<tr><th scope="row">${esc(row.category)}</th>${cell(row.input)}${cell(row.output)}</tr>`).join('')}</tbody></table><p class="caveat">ONS industry indices include civilian production. MOD contract prices can differ.</p>`;
}
function renderEvaluations({entries}) {
 if (!entries.length) return '<p class="placeholder">No dated, reviewed entries available.</p>';
 const items = entries.map(entry=>`<li>
  ${entry.url?`<a href="${esc(entry.url)}">${esc(entry.title)}</a>`:`<strong>${esc(entry.title)}</strong>`}
  <p class="feed-meta">${esc(entry.country)} · Report ${esc(entry.reportDate || 'date unavailable')} · Reviewed ${date(entry.reviewed)}</p>
  <p class="evaluation-relevance"><strong>MOD relevance</strong> ${esc(entry.relevance || 'Relevance note unavailable.')}</p>
 </li>`).join('');
 return '<h4 class="small-heading">LATEST ADDITIONS</h4>'+`<ul class="strategy-feed">${items}</ul>`
  +'<p class="caveat">Ordered by library review date, with newer reports first when review dates match. The library does not record when entries were added.</p>';
}
function renderKnowledgeArticles({articles}) {
 if (!articles.length) return '<p class="placeholder">No dated defence economics articles available.</p>';
 return `<ul class="strategy-feed">${articles.map(article=>`<li>
  <a href="${esc(article.url)}">${esc(article.title)}</a>
  <p class="feed-meta">${esc(article.section)} · <time datetime="${esc(article.date)}">${date(article.date+'T12:00:00Z')}</time></p>
  ${article.description ? `<p class="article-excerpt">${esc(article.description)}</p>` : ''}
 </li>`).join('')}</ul>`;
}
const renderers={
 knowledge:renderKnowledgeArticles,
 evaluations:renderEvaluations,
 statistics:({rows})=>`<ul class="statistics-grid">${rows.map(item=>`<li><h4>${esc(item.label)}</h4><p class="statistics-value">${item.value===null?'Unavailable':esc(metricValue(item.value,item.unit))}</p>${item.period?`<p class="feed-meta">${esc(item.period)}</p>`:''}${item.source?`<a href="${esc(item.source)}" aria-label="MOD release for ${esc(item.label)}">MOD release</a>`:''}</li>`).join('')}</ul>`,
 prices:renderPrices,
 monitoring:d=>'<p class="small-heading">LATEST EVIDENCED MILESTONES</p>'+(d.milestones.length?`<ul class="strategy-feed">${d.milestones.map(m=>`<li><p class="feed-meta">${date(m.date)} · ${esc(m.stage)}</p><a href="${esc(m.url)}">${esc(m.title)}</a></li>`).join('')}</ul>`:'<p class="placeholder">No dated milestones recorded.</p>')+'<p class="small-heading">LATEST METRIC RELEASES</p>'+(d.metrics.length?`<ul class="strategy-feed">${d.metrics.map(m=>`<li><a href="${esc(m.url)}">${esc(m.title)}</a><div class="feed-value">${esc(metricValue(m.value,m.unit))}<span>${esc(m.period)}</span></div>${metricTrend(m)}<p class="feed-meta">Published ${date(m.published)} · ${esc(m.coverage)}</p></li>`).join('')}</ul>`:'<p class="placeholder">No numeric observations recorded.</p>')+'<p class="caveat">Milestones show recorded implementation events. Metrics are ordered by publication date; trends compare the preceding recorded period within the same series. Reference periods and evidence qualifications are shown separately.</p>',
 suppliers:d=>metric(num(d.count),'suppliers in the published directory')+row('MOD spending period',d.period??'Unavailable')+`<p class="small-heading">LARGEST WEEKLY MOVES · TOP 50</p><p class="caveat">${date(d.start)} – ${date(d.end)} · adjusted share-price returns</p>`+(d.movers.length?`<ul class="movers">${d.movers.map(m=>`<li><span>${esc(m.name)}<br><small>${date(m.start)} – ${date(m.end)}</small></span><strong class="${m.change<0?'negative':'positive'}">${m.change>0?'+':''}${m.change.toFixed(2)}%</strong></li>`).join('')}</ul>`:'<p class="placeholder">Weekly moves unavailable.</p>')+'<p class="caveat">Ranked by absolute percentage change among the top 50 by MOD payments. Firms without published weekly returns are excluded.</p>',
 journal:d=>metric(num(d.count),'articles in the journal index')+row('Latest indexed issue',d.latest??'Unavailable')+'<p class="small-heading">LATEST INDEXED ARTICLES</p>'+(d.articles.length?`<ul class="strategy-feed">${d.articles.map(a=>`<li><a href="${esc(a.url)}">${esc(a.title)}</a>${a.authors?`<p class="feed-meta">${esc(a.authors)}</p>`:''}<p class="feed-meta">Volume ${esc(a.volume)} · issue ${esc(a.issue)}${a.year?' · '+esc(a.year):''}${a.pages?' · pp. '+esc(a.pages):''}</p></li>`).join('')}</ul>`:'<p class="placeholder">No indexed articles available.</p>')+'<p class="caveat">Newest indexed issues first, in issue order. Individual indexing dates are unavailable. Coverage reflects the indexed bibliography.</p>',

};
const atlasModules={
 spending:{title:'Military spending',basis:'Current US dollars · SIPRI'},
 arms:{title:'Arms trade',url:'/defence-atlas/arms-trade/',basis:'Million SIPRI TIV · deliveries between states'},
 conflict:{title:'Conflict',basis:'Estimated direct deaths from organised violence · UCDP'},
 migration:{title:'Migrant flows',basis:'Estimated moves by previous residence · Gaskin & Abel'},
};
const rounded=value=>value.toLocaleString('en-GB',{maximumFractionDigits:0});
const usd=value=>value>=1000?'US$'+(value/1000).toLocaleString('en-GB',{maximumFractionDigits:1})+'bn':'US$'+rounded(value)+'m';
function atlasRanking(rows, format) {
 return `<ol class="atlas-ranking">${rows.map(item=>`<li><div><span>${esc(item.name)}${item.flag==='estimate'?'<small>SIPRI estimate</small>':item.flag==='uncertain'?'<small>Highly uncertain</small>':''}</span><strong>${esc(format(item.value))}</strong></div></li>`).join('')}</ol>`;
}
let atlasStates={};
function renderAtlas() {
 const status=$('state-atlas');
 const states=Object.values(atlasStates);
 const shown=states.filter(state=>state.data).length;
 const failed=states.some(state=>state.failed);
 status.textContent=shown===0?'Unavailable':states.every(state=>state.failed)?'Saved in this page':failed?'Partial refresh':'Snapshot';
 status.classList.toggle('failed',failed);
 $('content-atlas').innerHTML=`<div class="atlas-grid">${Object.entries(atlasModules).map(([key,meta])=>{
  const state=atlasStates[key];
  const data=state.data;
  const ranking=!data?'<p class="placeholder">Rankings unavailable.</p>':key==='arms'
   ?'<h5>Top exporters</h5>'+atlasRanking(data.exports,rounded)+'<h5>Top importers</h5>'+atlasRanking(data.imports,rounded)
   :atlasRanking(data.rows,key==='spending'?usd:rounded);
  const freshness=state.failed && data?`<p class="warning">Refresh failed. Showing the snapshot checked at ${time(state.retrievedAt)}.</p>`:'';
  const title=esc(meta.title);
  const heading=meta.url?`<a href="${esc(meta.url)}">${title}</a>`:title;
  return `<section class="atlas-module"><h4>${heading}</h4><p class="feed-meta">${data?`${esc(data.year)} · `:''}${esc(meta.basis)}</p>${ranking}${freshness}</section>`;
 }).join('')}</div><p class="timestamp">Checked: ${time(new Date().toISOString())}</p>`;
}
const states={};let running=false;let lastRefresh=0;
function renderPanel(key){
 const state=states[key],status=$(`state-${key}`);
 status.textContent=state.failed?(state.data?'Saved in this page':'Unavailable'):'Snapshot';status.classList.toggle('failed',state.failed);
 const sourceLabel={prices:'snapshot',statistics:'snapshot',monitoring:'reviewed (latest measure source)',journal:'synced',evaluations:'reviewed',knowledge:'latest publication'}[key]??'generated';
 $(`content-${key}`).innerHTML=state.data?renderers[key](state.data)+state.data.warnings.map(w=>`<p class="warning">${esc(w)}</p>`).join('')+`<p class="timestamp">Source ${sourceLabel}: ${date(state.data.sourceDate)}<br>Checked: ${time(state.retrievedAt)}</p>`+(state.failed?'<p class="warning">Refresh failed. Showing the last successful snapshot loaded in this page.</p>':''):'<p class="placeholder">This summary could not be loaded. Follow the source link below or refresh the summaries.</p>';
}
async function refresh(){
 if(running)return;running=true;$('refresh').disabled=true;$('refresh').textContent='Refreshing…';
 const refreshSummaries=Object.entries(loaders).map(async([key,loader])=>{
  states[key]=await refreshPanel(states[key],loader);renderPanel(key);
 });
 const refreshRankings=refreshAtlas(atlasStates).then(next=>{atlasStates=next;renderAtlas();});
 try{await Promise.all([...refreshSummaries,refreshRankings]);lastRefresh=Date.now();}
 finally{running=false;$('refresh').disabled=false;$('refresh').textContent='Refresh summaries';}
}
$('refresh').addEventListener('click',refresh);
setInterval(()=>{if(!document.hidden)refresh();},300000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden && Date.now()-lastRefresh>=300000)refresh();});
refresh();
