import {
  bandFor, changeBandFor, changeBands, comparablePrior, legendBands,
  previousYearRows, worldwide, yearRows,
} from './model.mjs';

const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-GB');
const format = value => number.format(value);
const signed = new Intl.NumberFormat('en-GB', { signDisplay: 'exceptZero' });
const percent = new Intl.NumberFormat('en-GB', {
  style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero',
});
const [mapTab, dataTab] = [byId('map-tab'), byId('data-tab')];
const yearInput = byId('year');
const compareInput = byId('compare-year');
const search = byId('country-search');
const countryDetail = byId('country-detail');

let snapshot;
let map;
let hasWorldView = false;
let layers;
const layersById = new Map();
let rows = [];
let rowsByMapId = new Map();
let priorRowsById = null;
let comparisonRequested = false;
let selectedFeature;
let previouslyFocused;

function element(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function activateTab(tab, focus = false) {
  for (const candidate of [mapTab, dataTab]) {
    const active = candidate === tab;
    candidate.setAttribute('aria-selected', String(active));
    candidate.tabIndex = active ? 0 : -1;
    byId(candidate.getAttribute('aria-controls')).hidden = !active;
  }
  if (focus) tab.focus();
  if (tab === mapTab && map) {
    map.invalidateSize({ pan: false });
    if (!hasWorldView) resetMap();
  }
}

for (const tab of [mapTab, dataTab]) {
  tab.addEventListener('click', () => activateTab(tab));
  tab.addEventListener('keydown', event => {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    const next = key === 'Home' ? mapTab : key === 'End' ? dataTab
      : tab === mapTab ? dataTab : mapTab;
    activateTab(next, true);
  });
}

function rangeText({ low, high, inconsistent }) {
  return inconsistent
    ? `Published low: ${format(low)} · Published high: ${format(high)}`
    : `Low–high: ${format(low)}–${format(high)}`;
}

function comparisonText(current, previous, withPercent = false) {
  const year = Number(yearInput.value) - 1;
  if (previous == null) return `No comparable ${year} estimate`;
  const difference = current - previous;
  const relative = withPercent && previous > 0 ? ` (${percent.format(difference / previous)})` : '';
  return `${signed.format(difference)}${relative} vs ${year} (${format(previous)})`;
}

function renderTable() {
  const query = search.value.trim().toLocaleLowerCase('en-GB');
  const visible = rows.filter(row => row.name.toLocaleLowerCase('en-GB').includes(query));
  const result = visible.length === 1 ? '1 country' : `${visible.length} countries`;
  byId('result-count').textContent = visible.length ? result : 'No matching countries.';
  const tableRows = visible.map(row => {
    const tr = document.createElement('tr');
    const label = document.createElement('th');
    label.scope = 'row';
    const layer = layersById.get(row.mapId);
    if (layer && map) {
      const button = element('button', row.name, 'country-link');
      button.type = 'button';
      button.setAttribute('aria-label', `Show ${row.name} on the map`);
      button.addEventListener('click', () => {
        activateTab(mapTab);
        resetMap();
        showDetail(layer.feature, layer);
      });
      label.append(button);
    } else {
      label.textContent = row.name;
    }
    if (!row.mapId) label.append(element('span', 'No matching map boundary', 'secondary'));

    const figure = element('td', format(row.best));
    const uncertainty = row.inconsistent ? ' (source estimates out of order)' : '';
    figure.append(
      element('span', rangeText(row) + uncertainty, 'secondary'),
      element('span', `Identified civilians: ${format(row.civilians)}`, 'secondary'),
    );
    if (priorRowsById) {
      const prior = comparablePrior(row, priorRowsById.get(row.id));
      figure.append(element('span', comparisonText(row.best, prior?.best, true), 'secondary comparison'));
    }

    tr.append(label, figure);
    return tr;
  });
  byId('country-rows').replaceChildren(...tableRows);
}

function updateYear() {
  const year = Number(yearInput.value);
  const previousRows = previousYearRows(snapshot, year);
  compareInput.disabled = previousRows === null;
  const status = byId('comparison-status');
  status.hidden = previousRows !== null;
  status.textContent = previousRows === null ? `No ${year - 1} data` : '';
  const compare = previousRows !== null && comparisonRequested;
  compareInput.checked = compare;
  priorRowsById = compare ? new Map(previousRows.map(row => [row.id, row])) : null;
  rows = yearRows(snapshot, year);
  rowsByMapId = new Map(rows.filter(row => row.mapId).map(row => [row.mapId, row]));
  const totals = worldwide(rows);
  byId('data-heading').textContent = `Worldwide estimates · ${year}`;
  byId('total-best').textContent = format(totals.best);
  byId('total-range').textContent = rangeText({
    ...totals,
    inconsistent: totals.low > totals.best || totals.best > totals.high,
  });
  byId('total-civilians').textContent = format(totals.civilians);
  byId('countries-affected').textContent = format(totals.affected);
  const priorTotals = compare ? worldwide(previousRows) : null;
  for (const key of ['best', 'civilians', 'affected']) {
    const output = byId(`change-${key}`);
    output.hidden = !compare;
    output.textContent = compare ? comparisonText(totals[key], priorTotals[key], key !== 'affected') : '';
  }
  byId('range-note').hidden = !totals.inconsistent;
  renderLegend();
  if (layers) layers.setStyle(styleFor);
  renderTable();
  if (selectedFeature) renderDetail();
}

function styleFor(feature) {
  const selected = selectedFeature?.properties.id === feature.properties.id;
  const row = rowsByMapId.get(feature.properties.id);
  const prior = row && priorRowsById && comparablePrior(row, priorRowsById.get(row.id));
  const band = priorRowsById ? changeBandFor(prior ? row.best - prior.best : null) : bandFor(row?.best);
  return {
    fillColor: band.color,
    fillOpacity: 1,
    color: selected ? '#fff3db' : '#99adba',
    weight: selected ? 2.25 : 0.65,
    opacity: selected ? 1 : 0.72,
  };
}

function renderDetail() {
  const { id, name } = selectedFeature.properties;
  const row = rowsByMapId.get(id);
  const heading = element('h2', name);
  heading.id = 'country-heading';
  heading.tabIndex = -1;
  if (!row) {
    byId('country-content').replaceChildren(heading, element(
      'p',
      snapshot ? `No matching UCDP country-year record for ${yearInput.value}.` : 'Annual data is unavailable.',
      'secondary',
    ));
    return;
  }
  const identity = row.name === name ? yearInput.value : `${yearInput.value} · UCDP: ${row.name}`;
  const content = [
    heading,
    element('p', identity, 'secondary'),
    element('p', `${format(row.best)} estimated direct deaths`, 'primary'),
    element('p', rangeText(row), 'secondary'),
    element('p', `${format(row.civilians)} identified civilian deaths`, 'secondary'),
  ];
  if (priorRowsById) {
    const prior = comparablePrior(row, priorRowsById.get(row.id));
    content.push(element('p', comparisonText(row.best, prior?.best, true), 'secondary comparison'));
  }
  if (row.inconsistent) {
    content.push(element('p', 'UCDP’s published estimates are out of order.', 'secondary'));
  }
  byId('country-content').replaceChildren(...content);
}

function showDetail(feature, layer) {
  if (countryDetail.hidden) previouslyFocused = document.activeElement;
  selectedFeature = feature;
  layers.setStyle(styleFor);
  layer.bringToFront();
  renderDetail();
  countryDetail.hidden = false;
  byId('country-heading').focus({ preventScroll: true });
}

function closeDetail() {
  countryDetail.hidden = true;
  selectedFeature = null;
  layers?.setStyle(styleFor);
  const target = previouslyFocused && byId('map-panel').contains(previouslyFocused)
    ? previouslyFocused : byId('map');
  target.focus({ preventScroll: true });
}

function resetMap() {
  map.fitBounds([[-57, -180], [81, 180]], { padding: [16, 12], animate: false });
  hasWorldView = true;
}

function renderLegend() {
  const compare = Boolean(priorRowsById);
  const year = Number(yearInput.value);
  byId('legend').classList.toggle('is-comparing', compare);
  byId('legend-title').textContent = compare ? `Change in deaths · ${year} vs ${year - 1}` : 'Estimated direct deaths';
  byId('legend-bands').replaceChildren(...(compare ? changeBands : legendBands).map(band => {
    const item = element('li', band.label);
    const swatch = element('span', '', 'swatch');
    swatch.style.backgroundColor = band.color;
    swatch.setAttribute('aria-hidden', 'true');
    item.prepend(swatch);
    return item;
  }));
}

function initMap(geometry) {
  const L = window.L;
  map = L.map('map', {
    attributionControl: false,
    zoomControl: false,
    zoomSnap: 0,
    minZoom: 0,
    maxZoom: 7,
    maxBounds: [[-85, -190], [85, 190]],
    maxBoundsViscosity: 1,
  });
  // The same geometry is served locally at every zoom level.
  layers = L.geoJSON(geometry, {
    style: styleFor,
    onEachFeature(feature, layer) {
      layersById.set(feature.properties.id, layer);
      layer.on('click', () => showDetail(feature, layer));
    },
  }).addTo(map);
  renderLegend();
  byId('map-controls').hidden = false;
  byId('legend').hidden = false;
  byId('map-status').hidden = true;
  map.on('zoomend', () => {
    byId('zoom-in').disabled = map.getZoom() >= map.getMaxZoom();
    byId('zoom-out').disabled = map.getZoom() <= map.getMinZoom();
  });
  if (!byId('map-panel').hidden) resetMap();
  if (snapshot) renderTable();
  new ResizeObserver(() => {
    if (!byId('map-panel').hidden) map.invalidateSize({ pan: false });
  }).observe(byId('map'));
}

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status}).`);
  return response.json();
}

yearInput.addEventListener('change', updateYear);
compareInput.addEventListener('change', () => {
  comparisonRequested = compareInput.checked;
  updateYear();
});
search.addEventListener('input', renderTable);
byId('zoom-in').addEventListener('click', () => map.zoomIn());
byId('zoom-out').addEventListener('click', () => map.zoomOut());
byId('reset-map').addEventListener('click', resetMap);
byId('close-country').addEventListener('click', closeDetail);
byId('map-panel').addEventListener('keydown', event => {
  if (event.key === 'Escape' && !countryDetail.hidden) closeDetail();
});

loadJson('./data/fatalities.json').then(data => {
  snapshot = data;
  const first = data.years[0];
  const last = data.years.at(-1);
  yearInput.replaceChildren(...data.years.toReversed().map(year => element('option', String(year))));
  yearInput.value = String(last);
  yearInput.disabled = false;
  byId('release').textContent = `UCDP ${data.version} · ${first}–${last}`;
  byId('codebook').href = data.codebook;
  updateYear();
  byId('data-status').hidden = true;
  byId('statistics').hidden = false;
}).catch(error => {
  console.error(error);
  const alert = byId('load-error');
  alert.textContent = 'The annual fatality estimates could not be loaded. Reload the page to retry.';
  alert.hidden = false;
  byId('data-status').hidden = true;
});

loadJson('./data/world.json').then(initMap).catch(error => {
  console.error(error);
  byId('map-status').textContent = 'The world map could not be loaded. The Data tab is available.';
});
