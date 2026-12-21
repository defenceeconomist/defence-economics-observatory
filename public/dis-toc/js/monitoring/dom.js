/** @fileoverview Small, report-agnostic DOM and formatting helpers. */

/**
 * Creates an element with optional class names and text content.
 *
 * Text is assigned through `textContent`; report data is never interpreted as
 * HTML.
 *
 * @param {string} tag HTML tag name.
 * @param {string} [className] Space-separated class names.
 * @param {string|number} [value] Text content.
 * @returns {HTMLElement} Newly created element.
 */
export function createElement(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = String(value);
  return element;
}

/**
 * Returns a grouped collection or a fresh empty array.
 *
 * @template T
 * @param {Map<string, Array<T>>} map Grouped records.
 * @param {string} id Group key.
 * @returns {Array<T>} Existing group or an empty array.
 */
export function listFor(map, id) {
  return map.get(id) || [];
}

/**
 * Formats a validated ISO date without allowing local time zones to shift it.
 *
 * @param {string} value Date in `YYYY-MM-DD` form.
 * @returns {string} Human-readable British date.
 */
export function formatDate(value) {
  const date = new Date(value + "T12:00:00Z");
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(date);
}
