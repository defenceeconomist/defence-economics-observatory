/**
 * @fileoverview Renders dashboard navigation controls, element-type filters,
 * breadcrumbs, parent navigation, and minimized sidebar state.
 */

import { OVERVIEW } from "./config.js";
import { createElement } from "./dom.js";
import { stripOutcomePrefix } from "./model.js";
import { formatCount } from "./utils.js";

/** @typedef {import("./types.js").ControlsView} ControlsView */
/** @typedef {import("./types.js").DashboardActions} DashboardActions */
/** @typedef {import("./types.js").DashboardElements} DashboardElements */
/** @typedef {import("./types.js").DashboardModel} DashboardModel */
/** @typedef {import("./types.js").DashboardSnapshot} DashboardSnapshot */
/** @typedef {import("./types.js").HierarchyRow} HierarchyRow */

/**
 * Creates the controller-facing controls view.
 *
 * @param {Object} options View dependencies.
 * @param {DashboardElements} options.elements Dashboard DOM elements.
 * @param {DashboardModel} options.model Dashboard query model.
 * @param {DashboardActions} options.actions Controller callbacks.
 * @returns {Readonly<ControlsView>} Controls rendering and event API.
 */
export function createControlsView({ elements, model, actions }) {
  /**
   * Appends a strand option when its destination exists.
   *
   * @param {HTMLSelectElement|HTMLOptGroupElement} parent Option container.
   * @param {?string} strandId Destination strand identifier.
   * @param {string} label User-facing option text.
   * @returns {void}
   */
  function appendStateOption(parent, strandId, label) {
    if (!strandId || !model.hasStrand(strandId)) return;
    const option = createElement("option", null, label);
    option.value = strandId;
    parent.append(option);
  }

  /**
   * Appends a labelled group of hierarchy destinations.
   *
   * @param {string} label Group label.
   * @param {Array<HierarchyRow>} rows Hierarchy rows exposed as options.
   * @param {string} labelPrefix Prefix identifying the hierarchy level.
   * @returns {void}
   */
  function appendStateGroup(label, rows, labelPrefix) {
    if (!rows.length) return;
    const group = createElement("optgroup");
    group.label = label;
    rows.forEach(function (row) {
      appendStateOption(group, row.strandId, labelPrefix + " " + row.paragraphId + " — " + stripOutcomePrefix(row.label));
    });
    elements.strandSelect.append(group);
  }

  /**
   * Rebuilds the strand selector for the active hierarchy path.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function renderStrandSelector(snapshot) {
    elements.strandSelect.replaceChildren();
    appendStateOption(elements.strandSelect, OVERVIEW.strandId, "Strategy overview");
    const path = snapshot.strand.breadcrumbIds || [];
    const activeChapterId = path[1] || null;
    const rows = model.data.hierarchy || [];
    appendStateGroup("Level 1 — Chapters", rows.filter(function (row) { return row.kind === "chapter"; }), "Chapter");
    appendStateGroup("Level 2 — Outcomes in current chapter", rows.filter(function (row) {
      return row.kind === "outcome" && row.chapterId === activeChapterId;
    }), "Outcome");
    elements.strandSelect.value = snapshot.strandId;
    elements.strandSummary.textContent = formatCount(snapshot.strand.nodes.length, "element", "elements") + " / " +
      formatCount(snapshot.strand.edges.length, "link", "links") + " — choose a sibling or move between levels";
  }

  /**
   * Rebuilds filter buttons for node types present in the active strand.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function renderTypeFilters(snapshot) {
    const counts = snapshot.strand.nodes.reduce(function (totals, node) {
      totals[node.type] = (totals[node.type] || 0) + 1;
      return totals;
    }, Object.create(null));
    elements.typeFilters.replaceChildren();

    model.data.meta.elementTypes.forEach(function (type) {
      if (!counts[type.id]) return;
      const button = createElement("button", "type-filter" + (snapshot.activeTypes.has(type.id) ? " is-active" : ""));
      button.type = "button";
      button.dataset.type = type.id;
      button.style.setProperty("--swatch-fill", type.color);
      button.style.setProperty("--swatch-stroke", type.stroke);
      const swatch = createElement("span", "type-filter-swatch");
      const label = createElement("span", null, type.label);
      const count = createElement("span", "type-filter-count", String(counts[type.id] || 0));
      button.append(swatch, label, count);
      button.addEventListener("click", function () { actions.toggleType(type.id); });
      elements.typeFilters.append(button);
    });
  }

  /**
   * Renders clickable, current, and unavailable hierarchy breadcrumbs.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function renderBreadcrumbs(snapshot) {
    const list = createElement("ol", "breadcrumb-list");
    model.getBreadcrumbs(snapshot.strand).forEach(function (breadcrumb, index) {
      const item = createElement("li", "breadcrumb-item");
      if (index > 0) item.append(createElement("span", "breadcrumb-separator", ">"));

      if (breadcrumb.current) {
        const current = createElement("span", "breadcrumb-current");
        current.setAttribute("aria-current", "page");
        current.append(
          createElement("span", "breadcrumb-code", breadcrumb.code),
          createElement("span", "breadcrumb-label", breadcrumb.label),
        );
        current.title = breadcrumb.code + ": " + breadcrumb.label;
        item.append(current);
      } else if (breadcrumb.target) {
        const button = createElement("button", "breadcrumb-button");
        button.type = "button";
        button.title = "Open " + breadcrumb.code + ": " + breadcrumb.label;
        button.append(
          createElement("span", "breadcrumb-code", breadcrumb.code),
          createElement("span", "breadcrumb-label", breadcrumb.label),
        );
        button.addEventListener("click", function () {
          actions.openStrand(breadcrumb.target.strandId, breadcrumb.target.selectedNodeId, "back");
        });
        item.append(button);
      } else {
        const disabled = createElement("span", "breadcrumb-disabled");
        disabled.title = breadcrumb.code + ": no graph state available";
        disabled.append(
          createElement("span", "breadcrumb-code", breadcrumb.code),
          createElement("span", "breadcrumb-label", breadcrumb.label),
        );
        item.append(disabled);
      }
      list.append(item);
    });
    elements.breadcrumbs.replaceChildren(list);
  }

  /**
   * Updates the parent-navigation button for the active strand.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function renderParentState(snapshot) {
    const parentNode = model.getParentNode(snapshot.strand);
    elements.goParent.hidden = !parentNode;
    elements.goParent.disabled = !parentNode;
    if (parentNode) {
      elements.goParent.title = "Back to " + parentNode.label;
      elements.goParent.setAttribute("aria-label", "Back to " + parentNode.label);
    }
  }

  /**
   * Applies minimized sidebar classes and accessibility attributes.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function renderSidebarState(snapshot) {
    elements.appLayout.classList.toggle("is-sidebar-minimized", snapshot.sidebarMinimized);
    elements.topBarActions.hidden = snapshot.sidebarMinimized;
    elements.toggleSidebar.classList.toggle("is-active", snapshot.sidebarMinimized);
    elements.toggleSidebar.setAttribute("aria-expanded", String(!snapshot.sidebarMinimized));
    elements.toggleSidebar.setAttribute("aria-label", snapshot.sidebarMinimized ? "Show controls" : "Hide controls");
    elements.toggleSidebar.setAttribute("title", snapshot.sidebarMinimized ? "Show controls" : "Hide controls");
  }

  /**
   * Renders every dynamic dashboard control.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function render(snapshot) {
    renderSidebarState(snapshot);
    renderStrandSelector(snapshot);
    renderTypeFilters(snapshot);
    renderParentState(snapshot);
    renderBreadcrumbs(snapshot);
  }

  /** Installs the controls view's persistent DOM event handlers. @returns {void} */
  function attachEvents() {
    elements.strandSelect.addEventListener("change", function () {
      actions.openStrand(elements.strandSelect.value, null, "forward");
    });
    elements.goParent.addEventListener("click", actions.goToParent);
    elements.toggleSidebar.addEventListener("click", actions.toggleSidebar);
  }

  return Object.freeze({ render: render, renderSidebarState: renderSidebarState, attachEvents: attachEvents });
}
