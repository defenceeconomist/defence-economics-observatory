import { spendingValues } from './model.mjs';

const byId = id => document.getElementById(id);
const yearInput = byId('year');
const metricInput = byId('metric');
const compareInput = byId('compare');
const countryInput = byId('country');
const note = byId('measure-note');
const countryContext = byId('country-context');
const mapTab = byId('map-tab');
const dataTab = byId('data-tab');
const mapPanel = byId('workspace');
const dataPanel = byId('data-panel');
const sortButtons = [...dataPanel.querySelectorAll('[data-sort]')];

const unavailable = '#aebdc6';
const spendingBands = [
  [0, '0', '#f7faf9'], [100, 'Under 100m', '#d6eeea'],
  [1000, '100m–<1bn', '#a0d5ca'], [10000, '1–<10bn', '#60af9e'],
  [50000, '10–<50bn', '#2d8b7c'], [100000, '50–<100bn', '#236758'],
  [Infinity, '100bn or more', '#123f38'],
];
const gdpBands = [
  [0, '0%', '#f7faf9'], [.01, 'Under 1%', '#d6eeea'], [.02, '1–<2%', '#a0d5ca'],
  [.03, '2–<3%', '#60af9e'], [.05, '3–<5%', '#2d8b7c'],
  [.1, '5–<10%', '#236758'], [Infinity, '10% or more', '#123f38'],
];
const measures = {
  usd: { title: 'Current US$', basis: 'current US dollars', currency: 'US$' },
  real: { title: 'Constant 2024 US$', basis: 'constant 2024 US dollars', currency: 'US$' },
  ppp: { title: 'GDP PPP · 2024 Intl$', basis: '2024 international dollars', currency: 'Intl$' },
  gdp: { title: 'Share of GDP' },
};
const changeColours = ['#315b9b', '#6c9bcc', '#b8d2e9', '#f4f3ed', '#f2c3ae', '#d58063', '#9f4336'];
const spendingChangeLevels = [-10, -3, -.5, .5, 3, 10];
const gdpChangeLevels = [-2, -.5, -.1, .1, .5, 2];
const formatNumber = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const formatPercent = new Intl.NumberFormat('en-GB', {
  style: 'percent', maximumFractionDigits: 2,
});
const formatSigned = new Intl.NumberFormat('en-GB', {
  signDisplay: 'exceptZero', maximumFractionDigits: 2,
});
const flags = { estimate: 'SIPRI estimate', uncertain: 'Highly uncertain in SIPRI data' };

function levelText(metric, amount) {
  if (amount === null) return 'No data';
  if (metric === 'gdp') return amount > 0 && amount < .0001 ? 'Under 0.01%' : formatPercent.format(amount);
  const { currency } = measures[metric];
  if (amount >= 1000) return `${currency}${formatNumber.format(amount / 1000)}bn`;
  if (amount === 0) return `${currency}0`;
  if (amount < .01) return `Under ${currency}0.01m`;
  return `${currency}${formatNumber.format(amount)}m`;
}

function changeText(metric, value) {
  return value === null ? 'No comparable data' : `${formatSigned.format(value)}${metric === 'gdp' ? ' pp' : '%'}`;
}

async function readJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json();
}

function legendItem(text, colour) {
  const item = document.createElement('li');
  const swatch = document.createElement('span');
  swatch.className = 'swatch';
  swatch.style.background = colour;
  swatch.setAttribute('aria-hidden', 'true');
  item.append(swatch, text);
  return item;
}

function initialise(snapshot, geometry, ppp) {
  const { years, countries } = snapshot;
  for (const [code, country] of Object.entries(countries)) {
    country.priceLevel = ppp?.levels[code];
  }
  metricInput.querySelector('option[value="ppp"]').disabled = !ppp;
  for (const year of years.toReversed()) yearInput.add(new Option(year, year));
  const byName = Object.entries(countries).sort(([, a], [, b]) => a.name.localeCompare(b.name, 'en-GB'));
  for (const [code, {name}] of byName) countryInput.add(new Option(name, code));
  const featureNames = new Map(geometry.features.map(({properties}) => [properties.id, properties.name]));
  [yearInput, metricInput, countryInput].forEach(control => { control.disabled = false; });

  mapPanel.hidden = false;
  const map = L.map('map', {
    minZoom: 0, maxZoom: 8, zoomSnap: .25,
    maxBounds: [[-85, -200], [85, 200]], maxBoundsViscosity: 1,
  });
  const reset = () => map.fitBounds([[-57, -178], [82, 178]], {padding: [12, 12], animate: false});
  reset();
  let selected = '';
  let sortColumn = 'usd';
  let ascending = false;
  const layers = L.geoJSON(geometry, {
    onEachFeature(feature, layer) {
      const code = feature.properties.id;
      layer.on('click', () => selectCountry(code));
    },
  }).addTo(map);
  byId('reset').addEventListener('click', reset);

  function activateTab(tab) {
    const showMap = tab === mapTab;
    mapPanel.hidden = !showMap;
    dataPanel.hidden = showMap;
    for (const candidate of [mapTab, dataTab]) {
      candidate.setAttribute('aria-selected', candidate === tab);
      candidate.tabIndex = candidate === tab ? 0 : -1;
    }
    renderNote();
    if (showMap) map.invalidateSize();
  }

  for (const tab of [mapTab, dataTab]) {
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? mapTab : event.key === 'End' ? dataTab
        : tab === mapTab ? dataTab : mapTab;
      activateTab(next);
      next.focus();
    });
  }

  for (const button of sortButtons) {
    button.addEventListener('click', () => {
      const column = button.dataset.sort;
      ascending = sortColumn === column ? !ascending : column === 'name';
      sortColumn = column;
      renderTable();
    });
  }

  function monetaryMeasure() {
    return metricInput.value === 'gdp' ? 'usd' : metricInput.value;
  }

  function renderTable() {
    const year = Number(yearInput.value);
    const index = years.indexOf(year);
    const compare = compareInput.checked;
    byId('table-caption').textContent = compare
      ? `Military spending changes by country, ${year - 1}–${year}`
      : `Military spending by country, ${year}`;
    const spendingMetric = monetaryMeasure();
    byId('spending-column').textContent = compare
      ? 'Real spending change' : measures[spendingMetric].title;
    byId('gdp-column').textContent = compare ? 'Change in GDP share' : 'Share of GDP';
    for (const button of sortButtons) {
      const active = button.dataset.sort === sortColumn;
      const heading = button.closest('th');
      if (active) heading.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
      else heading.removeAttribute('aria-sort');
      button.querySelector('.sort-icon').textContent = active ? (ascending ? '↑' : '↓') : '↕';
    }

    const rows = byName.map(([, country]) => ({
      name: country.name,
      usd: spendingValues(country, index, spendingMetric, compare).value,
      gdp: spendingValues(country, index, 'gdp', compare).value,
    }));
    const direction = ascending ? 1 : -1;
    rows.sort((a, b) => {
      const byCountry = a.name.localeCompare(b.name, 'en-GB');
      if (sortColumn === 'name') return byCountry * direction;
      const left = a[sortColumn];
      const right = b[sortColumn];
      if (left === right) return byCountry;
      if (left === null) return 1;
      if (right === null) return -1;
      return (left - right) * direction;
    });

    const body = rows.map(row => {
      const tr = document.createElement('tr');
      const country = document.createElement('th');
      country.scope = 'row';
      country.textContent = row.name;
      tr.append(country);
      for (const metric of ['usd', 'gdp']) {
        const value = row[metric];
        const cell = tr.insertCell();
        cell.classList.toggle('no-data', value === null);
        const displayMetric = metric === 'usd' ? spendingMetric : metric;
        cell.textContent = compare ? changeText(displayMetric, value) : levelText(displayMetric, value);
      }
      return tr;
    });
    byId('country-rows').replaceChildren(...body);
    dataPanel.scrollTop = 0;
  }

  function renderNote() {
    const year = Number(yearInput.value);
    const metric = metricInput.value;
    const compare = compareInput.checked;
    const showData = !dataPanel.hidden;
    const activeMeasure = showData ? monetaryMeasure() : metric;
    const basis = measures[activeMeasure].basis;
    const comparisonBasis = activeMeasure === 'usd' ? measures.real.basis : basis;
    let description;
    if (activeMeasure === 'gdp') {
      description = compare
        ? `Change in GDP share from ${year - 1} to ${year}, in percentage points.`
        : `Military spending as a share of GDP in ${year}.`;
    } else if (compare) {
      description = `Real percentage change from ${year - 1} to ${year}, using ${comparisonBasis}.`;
      if (showData) description += ' GDP share changes are in percentage points.';
    } else {
      description = `Military spending in ${year}, in ${basis}${showData ? ' and as a share of GDP' : ''}.`;
    }
    if (activeMeasure === 'ppp') description += ' GDP-wide PPP estimates at 2024 prices.';
    byId('ppp-source').hidden = activeMeasure !== 'ppp';
    note.textContent = description + (compareInput.disabled ? ' The previous year is outside this extract.' : '');
  }

  function selectCountry(code) {
    selected = code;
    countryInput.value = countries[code] ? code : '';
    if (code) byId('map-info').open = true;
    renderMap();
  }

  function renderMap() {
    const year = Number(yearInput.value);
    const index = years.indexOf(year);
    const metric = metricInput.value;
    const compare = compareInput.checked;
    const thresholds = metric === 'gdp' ? gdpChangeLevels : spendingChangeLevels;
    const bands = metric === 'gdp' ? gdpBands : spendingBands;
    const unit = metric === 'gdp' ? 'pp' : '%';
    const labels = [
      `Below ${thresholds[0]}${unit}`, ...thresholds.slice(1).map((edge, i) =>
        `${thresholds[i]} to <${edge}${unit}`),
      `${thresholds.at(-1)}${unit} or more`,
    ];
    const title = compare ? `${year - 1}–${year} change` : measures[metric].title;
    byId('legend-title').textContent = title;
    const items = compare ? labels.map((label, i) => legendItem(label, changeColours[i]))
      : bands.map(([, label, colour]) => legendItem(label, colour));
    byId('bands').replaceChildren(...items, legendItem(compare ? 'No comparable data' : 'No data', unavailable));

    layers.eachLayer(layer => {
      const {id, name} = layer.feature.properties;
      const {value} = spendingValues(countries[id], index, metric, compare);
      let fillColor = unavailable;
      if (value !== null) {
        if (compare) {
          const band = thresholds.findIndex(edge => value < edge);
          fillColor = changeColours[band === -1 ? thresholds.length : band];
        } else {
          fillColor = bands.find(([edge]) => value === 0 ? edge === 0 : value < edge)[2];
        }
      }
      layer.setStyle({fillColor, fillOpacity: .96, color: id === selected ? '#122330' : '#57717a', weight: id === selected ? 2 : .6});
      const label = document.createElement('span');
      const valueText = compare ? changeText(metric, value) : levelText(metric, value);
      label.textContent = `${countries[id]?.name ?? name} · ${valueText}`;
      // Bind once and replace content when the year or measure changes.
      if (layer.getTooltip()) layer.setTooltipContent(label);
      else layer.bindTooltip(label, {sticky: true});
    });

    byId('country-details').toggleAttribute('data-selected', Boolean(selected));
    if (!selected) {
      byId('country-name').textContent = 'Country details';
      byId('country-value').textContent = 'Select a country on the map or from the list.';
      countryContext.hidden = true;
      return;
    }
    const {current, prior, currentFlag, priorFlag, value} = spendingValues(countries[selected], index, metric, compare);
    byId('country-name').textContent = countries[selected]?.name ?? featureNames.get(selected);
    byId('country-value').textContent = compare ? changeText(metric, value) : levelText(metric, value);
    let context = flags[currentFlag] ?? '';
    if (metric === 'ppp' && !countries[selected]?.priceLevel && countries[selected]?.series.real) {
      context = 'The World Bank has no 2024 GDP price level for this country.';
    } else if (compare) {
      const qualifier = flag => flag ? ` (${flags[flag]})` : '';
      const comparisonMetric = metric === 'usd' ? 'real' : metric;
      const unit = measures[comparisonMetric].basis;
      const basis = unit ? ` · ${unit}` : '';
      context = `${year - 1} · ${levelText(metric, prior)}${qualifier(priorFlag)} → ${year} · ${levelText(metric, current)}${qualifier(currentFlag)}${basis}`;
      if (metric !== 'gdp' && prior === 0) context += '. Percentage change is undefined from a zero baseline.';
    }
    countryContext.textContent = context;
    countryContext.hidden = !context;
  }

  function render() {
    compareInput.disabled = !years.includes(Number(yearInput.value) - 1);
    if (compareInput.disabled) compareInput.checked = false;
    renderNote();
    renderMap();
    renderTable();
  }

  [yearInput, compareInput, metricInput].forEach(control => control.addEventListener('change', render));
  countryInput.addEventListener('change', () => selectCountry(countryInput.value));
  render();
  dataTab.disabled = false;
}

Promise.all([
  readJson('./data/sipri.json'),
  readJson('./data/world.json'),
  readJson('./data/ppp.json').catch(error => {
    console.warn('GDP price levels are unavailable.', error);
    return null;
  }),
])
  .then(([snapshot, geometry, ppp]) => initialise(snapshot, geometry, ppp))
  .catch(error => {
    note.textContent = 'The map could not load. Refresh the page to try again.';
    console.error(error);
  });
