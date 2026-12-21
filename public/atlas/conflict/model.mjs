export const legendBands = [
  { minimum: null, label: 'No data', color: '#182935' },
  { minimum: 0, label: '0 recorded', color: '#40586a' },
  { minimum: 1, label: '1–99', color: '#f7d395' },
  { minimum: 100, label: '100–999', color: '#f3a263' },
  { minimum: 1000, label: '1,000–9,999', color: '#ed744f' },
  { minimum: 10000, label: '10,000+', color: '#d8484e' },
];

export function bandFor(value) {
  return value == null ? legendBands[0] : legendBands.findLast(({ minimum }) => value >= minimum);
}

export const changeBands = [
  { label: '1,000+ fewer', color: '#3888bd' },
  { label: '1–999 fewer', color: '#8bc6e8' },
  { label: 'Unchanged', color: '#40586a' },
  { label: '1–999 more', color: '#f3a263' },
  { label: '1,000+ more', color: '#d8484e' },
  { label: 'No comparison', color: '#182935' },
];

export function changeBandFor(change) {
  if (change == null) return changeBands[5];
  if (change <= -1000) return changeBands[0];
  if (change < 0) return changeBands[1];
  if (change === 0) return changeBands[2];
  return changeBands[change < 1000 ? 3 : 4];
}

export function previousYearRows(snapshot, year) {
  return snapshot.years.includes(year - 1) ? yearRows(snapshot, year - 1) : null;
}

export function comparablePrior(row, prior) {
  // A date-gated boundary can mark a transition from a historical state.
  return prior && row.id === prior.id && row.mapId === prior.mapId ? prior : null;
}

export function yearRows(snapshot, year) {
  return snapshot.countries.flatMap(country => {
    const annual = country.annual.find(([observedYear]) => observedYear === year);
    if (!annual) return [];
    const [, best, low, high, civilians] = annual;
    const mapId = year >= (country.mapFrom ?? year) ? country.mapId : null;
    return [{
      id: country.id, name: country.name, mapId, best, low, high, civilians,
      inconsistent: low > best || best > high,
    }];
  }).sort((a, b) => b.best - a.best || a.name.localeCompare(b.name, 'en'));
}

export function worldwide(rows) {
  return rows.reduce((totals, row) => {
    totals.best += row.best;
    totals.low += row.low;
    totals.high += row.high;
    totals.civilians += row.civilians;
    totals.affected += Number(row.best > 0);
    totals.inconsistent ||= row.inconsistent;
    return totals;
  }, { best: 0, low: 0, high: 0, civilians: 0, affected: 0, inconsistent: false });
}
