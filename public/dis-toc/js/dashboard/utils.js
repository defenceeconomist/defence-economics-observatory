/**
 * @fileoverview Small, side-effect-free formatting and collection helpers.
 */

/**
 * Constrains a number to an inclusive range.
 *
 * @param {number} value Value to constrain.
 * @param {number} min Inclusive lower bound.
 * @param {number} max Inclusive upper bound.
 * @returns {number} The constrained value.
 */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Formats a localized integer count with the appropriate noun form.
 *
 * @param {number} value Count to format.
 * @param {string} singular Noun used when `value` is one.
 * @param {string} plural Noun used for every other value.
 * @returns {string} An en-GB count label.
 */
export function formatCount(value, singular, plural) {
  return value.toLocaleString("en-GB") + " " + (value === 1 ? singular : plural);
}

/**
 * Removes null, identifier-less, and duplicate records while preserving the
 * first occurrence of each identifier.
 *
 * @template T
 * @param {Array<?(T & {id: string})>} items Records to filter.
 * @returns {Array<T & {id: string}>} Unique valid records in input order.
 */
export function uniqueById(items) {
  const seen = new Set();
  return items.filter(function (item) {
    if (!item || !item.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

/**
 * Wraps a label at word boundaries and optionally truncates excess lines.
 *
 * @param {*} value Value converted to label text.
 * @param {number} maxChars Preferred maximum characters per line.
 * @param {number} [maxLines] Maximum returned lines before ellipsis.
 * @returns {Array<string>} At least one display line.
 */
export function wrapLabel(value, maxChars, maxLines) {
  const words = String(value || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines = [];
  let current = "";

  words.forEach(function (word) {
    if (!current) {
      current = word;
    } else if ((current + " " + word).length <= maxChars) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  });
  if (current) lines.push(current);
  if (!lines.length) return [""];

  if (maxLines && lines.length > maxLines) {
    const truncated = lines.slice(0, maxLines);
    truncated[maxLines - 1] = truncated[maxLines - 1].replace(/[.,;:!?]$/, "") + "...";
    return truncated;
  }
  return lines;
}
