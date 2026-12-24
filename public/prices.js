export function pricePanel(data,esc,date) {
 const quarter = data.quarter.replace(/(\d{4})Q(\d)/, 'Q$2 $1');
 const rows = data.indices.map(({category,value}) =>
  `<div class="data-row"><span>${esc(category)}</span><strong>${value.toFixed(1)}</strong></div>`).join('');
 return `<p class="metric">${data.count}</p>
  <p class="metric-label">UK price and labour series, with international comparisons</p>
  <p class="small-heading">FACTORY-GATE PRICES · ${quarter} · 2015 = 100</p>
  ${rows}
  ${data.expectedAfter ? `<p class="price-update">Next update expected after ${date(data.expectedAfter)}</p>` : ''}`;
}
