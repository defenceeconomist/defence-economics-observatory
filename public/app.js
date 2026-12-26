import {pricePanel} from './prices.js?v=20261226-3';
import {loaders,moduleLinks,refreshPanel} from './adapters.js?v=20261226-3';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=value=>value==null?'Unavailable':Number(value).toLocaleString('en-GB');
const date=value=>value?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value)):'Unavailable';
const checked=value=>value?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value)):'Unavailable';
const links=moduleLinks();
$('link-macro').href=links.macro;
$('link-macro-rankings').href=links.macro+'#rankings';
for(const [key,url] of Object.entries({suppliers:links.suppliers,journal:links.dpe,parliament:links.parliament,prices:links.prices,explorer:links.explorer})) {
 const link=$(`link-${key}`); if(link) link.href=url;
}
function moneyMove(move) {
 const change=Number(move.change)||0;
 return `<li><span>${esc(move.name)}<br><small>${date(move.start)} – ${date(move.end)}</small></span><strong class="${change<0?'negative':'positive'}">${change>0?'+':''}${change.toFixed(2)}%</strong></li>`;
}
const macroCountry=$('macro-country');
function macroPanel(data) {
 const country=data.countries.find(row=>row.code===macroCountry.value)??data.countries.find(row=>row.code==='GBR');
 const choices=data.countries.map(row=>new Option(row.name,row.code));
 macroCountry.replaceChildren(...choices);
 macroCountry.value=country.code;
 macroCountry.disabled=false;
 const url=links.macro+'?'+new URLSearchParams({country:country.code,metric:'burden',year:data.year})+'#overview';
 $('link-macro').href=url;
 const annual=(k,type='percent')=>{
  const value=country[k];
  if(value==null)return '<span class="macro-gap">No data</span>';
  const amount=type==='percent'?value.toFixed(2)+'%':value.toLocaleString('en-GB',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',notation:'compact',maximumFractionDigits:2});
  const flag=country[k+'Flag'];
  return esc(amount)+(flag?` <small>${esc(flag)}</small>`:'');
 };
 const quote=(row,digits)=>`<strong>$${row[1].toFixed(digits)}</strong><small>${date(row[0])}</small>`;
 const fact=(key,label)=>`<a class="macro-fact" href="${esc(url.replace('metric=burden','metric='+key))}"><span>${label}</span><strong>${annual(key,key==='spend'?'money':'percent')}</strong></a>`;
 return `<div class="macro-body">
  <a class="macro-map" href="${esc(url)}" aria-label="Open the military spending map for ${esc(country.name)}">
    <img loading="lazy" width="720" height="292" src="${esc(links.macro)}preview.svg?v=${data.sourceDate}" alt="World map of military expenditure as a share of GDP">
    <span>Military spending · ${data.year}</span>
    <span class="macro-legend">&lt;1% <i></i> ≥5% of GDP</span>
  </a>
  <div class="macro-stats"><h4>${esc(country.name)} · ${data.year}</h4>
   <div class="macro-values">${fact('burden','Military share of GDP')}${fact('spend','Military spending · USD')}${fact('growth','Real GDP growth')}${fact('inflation','Inflation')}</div>
  </div>
  <div class="macro-quotes"><h4><a href="${esc(links.macro)}#markets">Markets</a></h4>
   <div><span>Brent crude · per barrel</span>${quote(data.brent,2)}</div>
   <div><span>Sterling · USD per £1</span>${quote(data.sterling,4)}</div>
  </div>
 </div>
 <p class="macro-note">SIPRI via Defence Atlas · World Bank · US EIA · Frankfurter</p>
 ${data.retained?'<p class="warning">Some indicators use retained observations. Check the dates in Defence Macro.</p>':''}`;
}

const renderers={
 macro:macroPanel,
 prices:data=>pricePanel(data,esc,date),
 suppliers:data=>`<p class="metric">${number(data.count)}</p><p class="metric-label">suppliers in the published directory</p><div class="data-row"><span>MOD spending period</span><strong>${esc(data.period??'Unavailable')}</strong></div><p class="small-heading">LARGEST WEEKLY PRICE MOVES</p>${data.movers.length?`<ul class="movers">${data.movers.map(moneyMove).join('')}</ul>`:'<p class="placeholder">Weekly price moves unavailable.</p>'}`,
 journal:data=>`<p class="metric">${number(data.count)}</p><p class="metric-label">indexed articles</p><div class="data-row"><span>Coverage</span><strong>${number(data.volumes)} volumes · ${number(data.issues)} issues</strong></div><div class="data-row"><span>Latest issue</span><strong>${esc(data.latest??'Unavailable')}</strong></div><p class="small-heading">LATEST ARTICLES</p>${data.articles.length?`<ul class="strategy-feed">${data.articles.map(article=>`<li><a href="${esc(article.url)}">${esc(article.title)}</a>${article.authors?`<p class="feed-meta">${esc(article.authors)}</p>`:''}<p class="feed-meta">Volume ${esc(article.volume)} · issue ${esc(article.issue)}${article.year?' · '+esc(article.year):''}</p></li>`).join('')}</ul>`:'<p class="placeholder">No recent articles available.</p>'}`,
 parliament:data=>`<p class="metric">${number(data.members)}</p><p class="metric-label">Commons members in the published snapshot</p><div class="data-row"><span>Written questions indexed</span><strong>${number(data.questions)}</strong></div>`,
};
function render(key,state) {
 const status=$(`state-${key}`),content=$(`content-${key}`);
 const stale=key==='macro'&&state.data&&(state.data.retained||Date.now()-Date.parse(state.data.sourceDate)>3*86400000);
 status.textContent=stale?'Stale':state.failed?(state.data?'Stale':'Unavailable'):'Loaded';
 status.classList.toggle('failed',state.failed||!!stale);
 content.innerHTML=state.data?`${renderers[key](state.data)}<p class="timestamp">Source updated ${date(state.data.sourceDate)} · Checked ${checked(state.retrievedAt)}</p>${state.failed?'<p class="warning">Refresh failed; showing the previous response.</p>':''}`:'<p class="placeholder">The module JSON could not be loaded. Use the module link below or try again.</p>';
}
const states={};
macroCountry.addEventListener('change',()=>render('macro',states.macro));
let running=false;
async function refresh(){
 if(running)return;running=true;$('refresh').disabled=true;$('refresh').textContent='Refreshing…';
 try {
  await Promise.all(Object.entries(loaders).map(async([key,loader])=>{states[key]=await refreshPanel(states[key],loader);render(key,states[key]);}));
 } finally {running=false;$('refresh').disabled=false;$('refresh').textContent='Refresh data';}
}
$('refresh').addEventListener('click',refresh);
setInterval(()=>{if(!document.hidden)refresh();},300000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
refresh();
