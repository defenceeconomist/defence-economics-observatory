/**
 * @fileoverview DOM construction helpers shared by dashboard views.
 */

/**
 * Creates an HTML element and applies optional class and text content.
 *
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tagName HTML tag to create.
 * @param {?string} [className] CSS class string to assign.
 * @param {*} [text] Text content; omitted values leave the element empty.
 * @returns {HTMLElementTagNameMap[K]} The newly created element.
 */
export function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
