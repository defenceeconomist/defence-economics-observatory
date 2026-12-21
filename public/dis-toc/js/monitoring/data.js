/** @fileoverview CSV loading for the monitoring report. */

import { DATA_URLS } from "./config.js";

/** @typedef {import("./types.js").CsvRow} CsvRow */
/** @typedef {import("./types.js").D3CsvApi} D3CsvApi */
/** @typedef {import("./types.js").MonitoringRows} MonitoringRows */

/**
 * Fetches one CSV file and converts non-empty records to objects.
 *
 * Empty fields are normalized to empty strings, matching the public CSV data
 * contract and keeping downstream validation explicit.
 *
 * @param {string} url Repository-relative CSV URL.
 * @param {D3CsvApi} d3Api D3 parser supplied by the vendored browser global.
 * @returns {Promise<Array<CsvRow>>} Parsed records.
 * @throws {Error} When the request fails or the CSV has no header row.
 */
export async function loadCsv(url, d3Api) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + " returned HTTP " + response.status);
  const table = d3Api.csvParseRows(await response.text());
  if (!table.length) throw new Error(url + " is empty");
  const columns = table[0];
  return table.slice(1).filter(function (row) {
    return row.some(function (value) { return value.trim(); });
  }).map(function (values) {
    const row = {};
    columns.forEach(function (column, index) { row[column] = values[index] || ""; });
    return row;
  });
}

/**
 * Loads every report dataset while retaining its semantic key.
 *
 * @param {D3CsvApi} d3Api D3 parser supplied by the vendored browser global.
 * @returns {Promise<MonitoringRows>} Dataset rows keyed like {@link DATA_URLS}.
 */
export async function loadMonitoringRows(d3Api) {
  const entries = await Promise.all(Object.entries(DATA_URLS).map(async function ([key, url]) {
    return [key, await loadCsv(url, d3Api)];
  }));
  return Object.fromEntries(entries);
}
