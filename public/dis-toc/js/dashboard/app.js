/**
 * @fileoverview Dashboard application controller. It resolves required DOM
 * elements, loads and normalizes data, owns mutable UI state, wires views to
 * controller actions, and coordinates full or partial renders.
 */

import { DATA_URLS, HELP_COOKIE, OVERVIEW } from "./config.js";
import { createControlsView } from "./controls-view.js";
import { actionDetailStrandsFromRows, applyOutcomeTextOverrides, dashboardDataFromRows, extractedRecordsFromRows, loadCsv } from "./data.js";
import { createGraphView } from "./graph-view.js";
import { createInfoPanelView } from "./info-panel-view.js";
import { createDashboardModel, normaliseDashboardData } from "./model.js";

/** @typedef {import("./types.js").DashboardActions} DashboardActions */
/** @typedef {import("./types.js").DashboardElements} DashboardElements */
/** @typedef {import("./types.js").DashboardNode} DashboardNode */
/** @typedef {import("./types.js").DashboardSnapshot} DashboardSnapshot */
/** @typedef {import("./types.js").DashboardState} DashboardState */

/**
 * Finds a required element by identifier.
 *
 * @param {string} id Element identifier without `#`.
 * @returns {HTMLElement} The matching element.
 * @throws {Error} If the dashboard markup does not contain the element.
 */
function requiredElement(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error("Dashboard element #" + id + " was not found.");
  return element;
}

/**
 * Finds a required element using a CSS selector.
 *
 * @param {string} selector CSS selector for the element.
 * @returns {Element} The matching element.
 * @throws {Error} If the dashboard markup does not contain the element.
 */
function requiredSelector(selector) {
  const element = document.querySelector(selector);
  if (!element) throw new Error("Dashboard element " + selector + " was not found.");
  return element;
}

/**
 * Resolves and freezes the complete DOM contract required by the dashboard.
 *
 * @returns {Readonly<DashboardElements>} Required dashboard elements.
 * @throws {Error} If any required element is missing.
 */
function dashboardElements() {
  return Object.freeze({
    appLayout: requiredElement("app-layout"),
    topBarActions: requiredSelector(".top-bar-actions"),
    mapStage: requiredElement("map-stage"),
    mapSvg: requiredElement("map-svg"),
    toggleSidebar: requiredElement("toggle-sidebar"),
    strandSelect: requiredElement("strand-select"),
    typeFilters: requiredElement("type-filters"),
    strandSummary: requiredElement("strand-summary"),
    infoPanel: requiredElement("info-panel"),
    infoPanelHeader: requiredSelector(".info-panel-header"),
    infoBody: requiredElement("info-body"),
    clearSelection: requiredElement("clear-selection"),
    toggleInfoPanel: requiredElement("toggle-info-panel"),
    status: requiredElement("map-status"),
    breadcrumbs: requiredElement("breadcrumbs"),
    zoomIn: requiredElement("zoom-in"),
    zoomOut: requiredElement("zoom-out"),
    fitView: requiredElement("fit-view"),
    goParent: requiredElement("go-parent"),
    sourceTextModal: requiredElement("source-text-modal"),
    sourceTextTitle: requiredElement("source-text-title"),
    sourceTextBody: requiredElement("source-text-body"),
    closeSourceText: requiredElement("close-source-text"),
    openDashboardHelp: requiredElement("open-dashboard-help"),
    dashboardHelpModal: requiredElement("dashboard-help-modal"),
    closeDashboardHelp: requiredElement("close-dashboard-help"),
    dashboardHelpDone: requiredElement("dashboard-help-done"),
    dashboardHelpDismiss: requiredElement("dashboard-help-dismiss"),
  });
}

/**
 * Initializes the dashboard in the current document.
 *
 * The function installs static UI handlers, loads all data sources, constructs
 * the model and views, applies URL-selected state, and performs the first
 * render. Data failures are reported in the status element; missing required
 * markup rejects before the guarded loading phase.
 *
 * @returns {Promise<void>} Resolves after initialization or handled failure.
 * @throws {Error} If required dashboard markup is missing.
 */
export async function initialiseDashboard() {
  const elements = dashboardElements();
  /** @type {DashboardState} */
  const state = {
    model: null,
    extracted: new Map(),
    strandId: OVERVIEW.strandId,
    selectedNodeId: null,
    selectedEdgeId: null,
    activeTypes: new Set(),
    resizeTimer: null,
    infoPanelMinimized: true,
    infoPanelPosition: null,
    infoPanelDrag: null,
    sidebarMinimized: false,
    transitionDirection: null,
  };
  let graphView = null;
  let infoPanelView = null;
  let controlsView = null;
  let dashboardHelpReturnFocus = null;

  /**
   * Displays an application status message.
   *
   * @param {string} message Message shown to the user.
   * @param {boolean} [isError=false] Whether to apply error styling.
   * @returns {void}
   */
  function showStatus(message, isError) {
    elements.status.hidden = false;
    elements.status.textContent = message;
    elements.status.classList.toggle("is-error", Boolean(isError));
  }

  /** Hides the application status message. @returns {void} */
  function hideStatus() {
    elements.status.hidden = true;
  }

  /**
   * Resolves the active strand, falling back through the model if necessary.
   *
   * @returns {import("./types.js").DashboardStrand} Current strand.
   */
  function currentStrand() {
    return state.model.getStrand(state.strandId);
  }

  /**
   * Captures the controller state consumed by the views.
   *
   * Sets and maps remain shared with controller state and are read-only by
   * convention within views.
   *
   * @returns {DashboardSnapshot} Current view state.
   */
  function snapshot() {
    return {
      strand: currentStrand(),
      strandId: state.strandId,
      selectedNodeId: state.selectedNodeId,
      selectedEdgeId: state.selectedEdgeId,
      activeTypes: state.activeTypes,
      extracted: state.extracted,
      infoPanelMinimized: state.infoPanelMinimized,
      infoPanelPosition: state.infoPanelPosition,
      infoPanelDrag: state.infoPanelDrag,
      sidebarMinimized: state.sidebarMinimized,
      transitionDirection: state.transitionDirection,
    };
  }

  /**
   * Reconciles selection with active filters and renders every view.
   *
   * @param {boolean} shouldFit Whether to fit the graph on the next frame.
   * @returns {void}
   */
  function renderAll(shouldFit) {
    const strand = currentStrand();
    if (state.selectedNodeId) {
      const selected = state.model.getNode(strand, state.selectedNodeId);
      if (!selected || !state.activeTypes.has(selected.type)) state.selectedNodeId = null;
    }
    if (state.selectedEdgeId) {
      const selectedEdge = state.model.getEdge(strand, state.selectedEdgeId);
      const visibleNodeIds = state.model.getVisibleNodeIds(strand, state.activeTypes);
      if (!selectedEdge || !visibleNodeIds.has(selectedEdge.source) || !visibleNodeIds.has(selectedEdge.target)) state.selectedEdgeId = null;
    }

    const viewState = snapshot();
    state.transitionDirection = null;
    controlsView.render(viewState);
    graphView.render(viewState);
    infoPanelView.render(viewState);
    if (shouldFit) window.requestAnimationFrame(function () { graphView.fit(currentStrand()); });
  }

  /**
   * Navigates to a graph strand and optionally selects a node there.
   *
   * @param {string} strandId Destination strand identifier.
   * @param {?string} [selectedNodeId] Node selected after navigation.
   * @param {?string} [direction] Transition direction, normally `forward` or `back`.
   * @param {?string} [selectedNodeType] Type to make visible before selection.
   * @returns {void}
   */
  function openStrand(strandId, selectedNodeId, direction, selectedNodeType) {
    if (!state.model.hasStrand(strandId)) return;
    state.strandId = strandId;
    state.selectedNodeId = selectedNodeId || null;
    state.selectedEdgeId = null;
    state.transitionDirection = direction || null;
    if (selectedNodeType) state.activeTypes.add(selectedNodeType);
    if (selectedNodeId && direction !== "back") state.infoPanelMinimized = false;
    renderAll(true);
  }

  /**
   * Selects a node in the active strand.
   *
   * @param {DashboardNode} node Node to select.
   * @param {boolean} revealInfoPanel Whether to expand the information panel.
   * @returns {void}
   */
  function selectNode(node, revealInfoPanel) {
    state.selectedNodeId = node.id;
    state.selectedEdgeId = null;
    if (revealInfoPanel) state.infoPanelMinimized = false;
    renderAll(false);
  }

  /** Selects a causal relationship and reveals its evidence. */
  function selectEdge(edge) {
    state.selectedNodeId = null;
    state.selectedEdgeId = edge.id;
    state.infoPanelMinimized = false;
    renderAll(false);
  }

  /** Clears the current node selection and rerenders, if needed. @returns {void} */
  function clearSelection() {
    if (!state.selectedNodeId && !state.selectedEdgeId) return;
    state.selectedNodeId = null;
    state.selectedEdgeId = null;
    renderAll(false);
  }

  /** Navigates from the active strand to its parent graph state. @returns {void} */
  function goToParent() {
    const parentNode = state.model.getParentNode(currentStrand());
    if (parentNode) openStrand(parentNode.strandId, parentNode.id, "back");
  }

  /**
   * Follows a node's hierarchy navigation, or selects a leaf node.
   *
   * @param {?DashboardNode} node Node activated for drill navigation.
   * @returns {void}
   */
  function drillNode(node) {
    if (node && node.isTopNode && state.model.getParentNode(currentStrand())) {
      goToParent();
      return;
    }
    const childStrands = state.model.getChildStrands(node);
    if (childStrands.length) openStrand(childStrands[0].id, null, "forward");
    else selectNode(node, false);
  }

  /**
   * Toggles one element type in the active graph filter.
   *
   * @param {string} typeId Element-type identifier.
   * @returns {void}
   */
  function toggleType(typeId) {
    if (state.activeTypes.has(typeId)) state.activeTypes.delete(typeId);
    else state.activeTypes.add(typeId);
    renderAll(false);
  }

  /**
   * Applies a partial state update requested by a view.
   *
   * @param {Partial<DashboardState>} patch State properties to replace.
   * @returns {void}
   */
  function updatePanelState(patch) {
    Object.assign(state, patch);
  }

  /**
   * Tests whether the browser cookie suppresses introductory help.
   *
   * @returns {boolean} Whether help should remain hidden automatically.
   */
  function hasHelpSuppressionCookie() {
    return document.cookie.split(";").some(function (part) {
      return part.trim() === HELP_COOKIE.name + "=1";
    });
  }

  /** Persists or clears the help-suppression cookie from the checkbox. @returns {void} */
  function saveHelpPreference() {
    if (elements.dashboardHelpDismiss.checked) {
      document.cookie = HELP_COOKIE.name + "=1; Max-Age=" + HELP_COOKIE.maxAge + "; Path=/; SameSite=Lax";
    } else {
      document.cookie = HELP_COOKIE.name + "=; Max-Age=0; Path=/; SameSite=Lax";
    }
  }

  /**
   * Opens the help dialog and records where focus should return.
   *
   * @param {?Element} [trigger] Element that initiated the dialog.
   * @returns {void}
   */
  function openDashboardHelp(trigger) {
    if (elements.dashboardHelpModal.open) return;
    dashboardHelpReturnFocus = trigger || document.activeElement;
    elements.dashboardHelpDismiss.checked = hasHelpSuppressionCookie();
    elements.dashboardHelpModal.showModal();
    elements.closeDashboardHelp.focus();
  }

  /** Saves the help preference and closes the help dialog. @returns {void} */
  function closeDashboardHelp() {
    saveHelpPreference();
    elements.dashboardHelpModal.close();
  }

  /** Installs event handlers for controls available before data loads. @returns {void} */
  function attachStaticEvents() {
    elements.openDashboardHelp.addEventListener("click", function () { openDashboardHelp(elements.openDashboardHelp); });
    elements.closeDashboardHelp.addEventListener("click", closeDashboardHelp);
    elements.dashboardHelpDone.addEventListener("click", closeDashboardHelp);
    elements.dashboardHelpModal.addEventListener("cancel", saveHelpPreference);
    elements.dashboardHelpModal.addEventListener("close", function () {
      if (dashboardHelpReturnFocus && typeof dashboardHelpReturnFocus.focus === "function") dashboardHelpReturnFocus.focus();
      dashboardHelpReturnFocus = null;
    });
  }

  /** Installs handlers that delegate to initialized dashboard views. @returns {void} */
  function attachViewEvents() {
    controlsView.attachEvents();
    infoPanelView.attachEvents(snapshot);
    elements.zoomIn.addEventListener("click", function () { graphView.zoomBy(1.18); });
    elements.zoomOut.addEventListener("click", function () { graphView.zoomBy(0.85); });
    elements.fitView.addEventListener("click", function () { graphView.fit(currentStrand()); });
    elements.clearSelection.addEventListener("click", clearSelection);
    elements.toggleInfoPanel.addEventListener("click", function () {
      state.infoPanelMinimized = !state.infoPanelMinimized;
      infoPanelView.render(snapshot());
    });
    window.addEventListener("resize", function () {
      clearTimeout(state.resizeTimer);
      state.resizeTimer = window.setTimeout(function () {
        infoPanelView.applyPosition(snapshot());
        graphView.fit(currentStrand());
      }, 160);
    });
  }

  attachStaticEvents();
  if (!hasHelpSuppressionCookie()) openDashboardHelp(elements.openDashboardHelp);
  const d3Instance = globalThis.d3;
  if (!d3Instance) {
    showStatus("D3 could not load. Check the vendored script path.", true);
    return;
  }

  try {
    const entries = await Promise.all(Object.entries(DATA_URLS).map(async function ([key, url]) {
      if (key !== "graph") return [key, await loadCsv(url, d3Instance)];
      const response = await fetch(url);
      if (!response.ok) throw new Error(url + " returned HTTP " + response.status);
      return [key, await response.json()];
    }));
    const loaded = Object.fromEntries(entries);
    state.extracted = extractedRecordsFromRows(loaded.extracted, loaded.attributes, d3Instance);
    const rawData = applyOutcomeTextOverrides(
      dashboardDataFromRows(loaded.graph, loaded.nodes, loaded.edges, loaded.mapping, loaded.attributes, d3Instance),
      loaded.outcomeText
    );
    [3, 4, 5, 6, 7, 8].forEach(function (chapter) {
      rawData.strands = rawData.strands.concat(actionDetailStrandsFromRows(
        loaded["chapter" + chapter + "ActionNodes"],
        loaded["chapter" + chapter + "ActionEdges"],
        d3Instance
      ));
    });
    const data = normaliseDashboardData(rawData);
    state.model = createDashboardModel(data);
    state.strandId = state.model.hasStrand(state.strandId) ? state.strandId : data.strands[0].id;

    const query = new URLSearchParams(window.location.search);
    const requestedAction = query.get("action");
    const requestedOutcome = query.get("outcome");
    if (requestedAction) {
      const target = state.model.resolveActionTarget(requestedAction);
      if (target) {
        state.strandId = target.strandId;
        state.selectedNodeId = target.selectedNodeId;
        state.infoPanelMinimized = false;
      }
    } else if (requestedOutcome) {
      const strand = data.strands.find(function (item) {
        return item.outcomeId === requestedOutcome || item.outcome_id === requestedOutcome || item.canonicalId === requestedOutcome;
      });
      if (strand) state.strandId = strand.id;
    }

    state.activeTypes = new Set(data.meta.elementTypes.map(function (type) { return type.id; }));
    /** @type {DashboardActions} */
    const actions = {
      openStrand: openStrand,
      selectNode: function (node) { selectNode(node, false); },
      selectEdge: selectEdge,
      selectConnectedNode: function (node) { selectNode(node, true); },
      clearSelection: clearSelection,
      drillNode: drillNode,
      goToParent: goToParent,
      toggleType: toggleType,
      updatePanelState: updatePanelState,
      toggleSidebar: function () {
        state.sidebarMinimized = !state.sidebarMinimized;
        controlsView.renderSidebarState(snapshot());
        window.requestAnimationFrame(function () { graphView.fit(currentStrand()); });
      },
    };
    graphView = createGraphView({ d3: d3Instance, elements: elements, model: state.model, actions: actions });
    infoPanelView = createInfoPanelView({ elements: elements, model: state.model, actions: actions });
    controlsView = createControlsView({ elements: elements, model: state.model, actions: actions });
    graphView.setup();
    attachViewEvents();
    hideStatus();
    renderAll(true);
  } catch (error) {
    console.error(error);
    showStatus("Could not load the theory of change dashboard data.", true);
  }
}
