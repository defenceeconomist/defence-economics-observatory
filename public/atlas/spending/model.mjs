export function observation(country, index, metric) {
  const underlying = metric === 'ppp' ? 'real' : metric;
  const point = country?.series?.[underlying]?.[index] ?? null;
  if (metric !== 'ppp' || point === null) return point;
  const { priceLevel } = country;
  return priceLevel > 0 ? [point[0] * 100 / priceLevel, point[1]] : null;
}

export function yearChange(metric, current, prior) {
  if (current === null || prior === null) return null;
  if (metric === 'gdp') return (current - prior) * 100;
  return prior === 0 ? null : (current / prior - 1) * 100;
}

export function spendingValues(country, index, metric, compare) {
  const underlying = compare && metric === 'usd' ? 'real' : metric;
  const [current, currentFlag] = observation(country, index, underlying) ?? [null, null];
  const [prior, priorFlag] = observation(country, index - 1, underlying) ?? [null, null];
  return { current, prior, currentFlag, priorFlag, value: compare ? yearChange(metric, current, prior) : current };
}
