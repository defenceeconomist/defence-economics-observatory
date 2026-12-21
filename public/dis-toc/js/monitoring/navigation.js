/** @fileoverview URL deep-linking and sticky table-of-contents behaviour. */

/**
 * Opens and focuses the action requested by the `action` query parameter.
 *
 * @param {Map<string, Object>} actionById Valid report actions by identifier.
 * @returns {void}
 */
export function focusActionDeepLink(actionById) {
  const requested = new URLSearchParams(window.location.search).get("action");
  if (!requested || !actionById.has(requested)) return;
  const target = document.getElementById(requested);
  if (!target) return;
  const disclosure = target.querySelector(".action-more");
  if (!(disclosure instanceof HTMLDetailsElement)) return;
  disclosure.open = true;
  target.scrollIntoView({ block: "start" });
  const summary = disclosure.querySelector("summary");
  if (summary instanceof HTMLElement) summary.focus({ preventScroll: true });
}

/**
 * Synchronizes the report table of contents with scroll position.
 *
 * Scroll and resize work is coalesced through `requestAnimationFrame`, and the
 * active link is exposed with `aria-current` for assistive technology.
 *
 * @param {Element|null} toc Table-of-contents root, when present.
 * @returns {void}
 */
export function initialiseTableOfContents(toc) {
  if (!toc) return;
  const items = [...toc.querySelectorAll('ol a[href^="#"]')].map(function (link) {
    return {
      link: link,
      target: document.getElementById(decodeURIComponent(link.hash.slice(1))),
    };
  }).filter(function (item) { return item.target; });
  if (!items.length) return;

  let activeId = "";
  let updateScheduled = false;

  function setActive(item) {
    if (!item || item.target.id === activeId) return;
    activeId = item.target.id;
    items.forEach(function (candidate) {
      if (candidate === item) candidate.link.setAttribute("aria-current", "location");
      else candidate.link.removeAttribute("aria-current");
    });
    if (window.matchMedia("(max-width: 1450px)").matches) {
      item.link.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }

  function updateActiveItem() {
    updateScheduled = false;
    const stickyTop = window.matchMedia("(max-width: 1450px)").matches
      ? toc.getBoundingClientRect().height
      : 0;
    const threshold = stickyTop + 32;
    let current = items[0];
    items.forEach(function (item) {
      if (item.target.getBoundingClientRect().top <= threshold) current = item;
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      current = items[items.length - 1];
    }
    setActive(current);
  }

  function scheduleUpdate() {
    if (updateScheduled) return;
    updateScheduled = true;
    window.requestAnimationFrame(updateActiveItem);
  }

  items.forEach(function (item) {
    item.link.addEventListener("click", function () { setActive(item); });
  });
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  updateActiveItem();
}
