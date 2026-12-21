/**
 * @fileoverview Renders selected-node details, graph connections, hierarchy
 * navigation, source text, and draggable information-panel positioning.
 */

import { createElement } from "./dom.js";
import {
  nodeCode,
  sourcePagesText,
  stripIntermediateOutcomePrefix,
} from "./model.js";
import { clamp } from "./utils.js";

/** @typedef {import("./types.js").DashboardActions} DashboardActions */
/** @typedef {import("./types.js").DashboardElements} DashboardElements */
/** @typedef {import("./types.js").DashboardModel} DashboardModel */
/** @typedef {import("./types.js").DashboardNode} DashboardNode */
/** @typedef {import("./types.js").DashboardSnapshot} DashboardSnapshot */
/** @typedef {import("./types.js").DashboardStrand} DashboardStrand */
/** @typedef {import("./types.js").ExtractRecord} ExtractRecord */
/** @typedef {import("./types.js").InfoPanelView} InfoPanelView */
/** @typedef {import("./types.js").PanelPosition} PanelPosition */

/**
 * Creates the controller-facing information-panel view.
 *
 * @param {Object} options View dependencies.
 * @param {DashboardElements} options.elements Dashboard DOM elements.
 * @param {DashboardModel} options.model Dashboard query model.
 * @param {DashboardActions} options.actions Controller callbacks.
 * @returns {Readonly<InfoPanelView>} Panel rendering, positioning, and event API.
 */
export function createInfoPanelView({ elements, model, actions }) {
  /**
   * Creates compact upstream-path and direct-successor counts.
   *
   * @param {number} pathCount Number of upstream nodes.
   * @param {number} successorCount Number of direct successor nodes.
   * @returns {HTMLDivElement} Statistics container.
   */
  function createConnectionStats(pathCount, successorCount) {
    const stats = createElement("div", "connection-stats");
    [["Path", pathCount], ["Successors", successorCount]].forEach(function (item) {
      const stat = createElement("div", "connection-stat");
      stat.append(createElement("span", null, item[0]), createElement("strong", null, String(item[1])));
      stats.append(stat);
    });
    return stats;
  }

  /**
   * Creates the heading and metadata summary for a selected node.
   *
   * @param {DashboardNode} node Selected node.
   * @returns {HTMLElement} Summary section.
   */
  function createSelectedSummary(node) {
    const summary = createElement("section", "selected-summary");
    const title = createElement("h2", null, node.label);
    title.id = "info-title";
    summary.append(createElement("span", "element-code", nodeCode(node) || node.typeLabel), title);
    const inputRole = node.inputRole ? "Input role: " + node.inputRole.replace(/_/g, " ") : "";
    const metadata = [node.typeLabel, inputRole, node.paragraphId, sourcePagesText(node.sourcePages)].filter(Boolean);
    if (metadata.length) summary.append(createElement("p", "info-meta", metadata.join(" / ")));
    return summary;
  }

  /**
   * Creates a source-evidence section when evidence text exists.
   *
   * @param {?DashboardNode} node Selected node.
   * @returns {?HTMLElement} Evidence section, or `null` when unavailable.
   */
  function createSourceEvidenceSection(node) {
    if (!node || !node.sourceEvidence) return null;
    const section = createElement("section", "connected-section");
    const header = createElement("div", "connected-section-header");
    const title = node.type === "assumption" ? "Analytical assumption" : "Source Evidence";
    header.append(createElement("h3", null, title), createElement("span", "connection-count", "1"));
    section.append(header, createElement("p", "info-empty", node.sourceEvidence));
    return section;
  }

  /**
   * Finds the most specific extracted source-text record for a strand.
   *
   * @param {?DashboardStrand} strand Active strand.
   * @param {Map<string, ExtractRecord>} extracted Extract records by canonical identifier.
   * @returns {?ExtractRecord} First matching record in specificity order.
   */
  function currentExtract(strand, extracted, node) {
    const ids = node ? [node.sourceRecordId, node.actionId, node.outcomeId, node.chapterId].filter(Boolean) :
      strand ? [strand.canonicalId, strand.outcomeId, strand.chapterId].filter(Boolean) : [];
    for (const id of ids) {
      if (extracted.has(id)) return extracted.get(id);
    }
    return null;
  }

  /**
   * Truncates source text at a word boundary and appends an ellipsis.
   *
   * @param {*} value Source value converted to text.
   * @param {number} limit Maximum preferred character count.
   * @returns {string} Original or truncated text.
   */
  function truncateSourceText(value, limit) {
    const text = String(value || "").trim();
    if (text.length <= limit) return text;
    return text.slice(0, limit + 1).replace(/\s+\S*$/, "").trim() + "…";
  }

  /**
   * Populates and opens the full source-text dialog.
   *
   * @param {?ExtractRecord} record Record to display.
   * @returns {void}
   */
  function openSourceTextModal(record) {
    if (!record || !record.text) return;
    elements.sourceTextTitle.textContent = [record.paragraph_id, record.label].filter(Boolean).join(" — ");
    elements.sourceTextBody.textContent = record.text;
    elements.sourceTextModal.showModal();
  }

  /**
   * Creates an excerpt and dialog trigger for an extracted source record.
   *
   * @param {?ExtractRecord} record Extracted source record.
   * @returns {?HTMLElement} Preview section, or `null` without text.
   */
  function createExtractPreview(record) {
    if (!record || !record.text) return null;
    const section = createElement("section", "source-text-preview");
    section.append(
      createElement("h3", null, "Source text"),
      createElement("p", "info-meta", [record.paragraph_id, sourcePagesText(record.source_pages)].filter(Boolean).join(" / ")),
      createElement("p", "info-empty source-text-excerpt", truncateSourceText(record.text, 360)),
    );
    const button = createElement("button", "view-full-text", "Read full text");
    button.type = "button";
    button.addEventListener("click", function () { openSourceTextModal(record); });
    section.append(button);
    return section;
  }

  /** Creates a summary for a selected causal relationship. */
  function createEdgeSummary(edge, strand) {
    const source = model.getNode(strand, edge.source);
    const target = model.getNode(strand, edge.target);
    const inferred = edge.evidenceBasis === "analytical_inference";
    const summary = createElement("section", "selected-summary");
    const title = createElement("h2", null, (source ? source.label : edge.source) + " → " + (target ? target.label : edge.target));
    title.id = "info-title";
    summary.append(createElement("span", "element-code" + (inferred ? " evidence-inferred" : ""), inferred ? "Analytical inference" : "Source-explicit link"), title);
    const metadata = [edge.paragraphId, edge.actionId].filter(Boolean);
    if (metadata.length) summary.append(createElement("p", "info-meta", metadata.join(" / ")));
    return summary;
  }

  /** Creates the evidence or rationale for a selected relationship. */
  function createEdgeEvidenceSection(edge) {
    const section = createElement("section", "connected-section");
    const header = createElement("div", "connected-section-header");
    const inferred = edge.evidenceBasis === "analytical_inference";
    header.append(createElement("h3", null, inferred ? "Analytical rationale" : "Supporting quotation"), createElement("span", "connection-count", "1"));
    section.append(header, createElement("p", "info-empty", inferred ? edge.analyticalRationale : edge.sourceEvidence));
    return section;
  }

  /**
   * Creates parent and child strand navigation for the active context.
   *
   * @param {DashboardStrand} strand Active strand.
   * @param {?DashboardNode} selected Selected node, if any.
   * @returns {?HTMLElement} Navigation section, or `null` without destinations.
   */
  function createNestedNavigation(strand, selected) {
    const navigation = [];
    const parentNode = model.getParentNode(strand);
    if (parentNode) {
      const parentStrand = model.getStrand(parentNode.strandId);
      navigation.push({
        code: nodeCode(parentNode) || "Back",
        title: "Back to " + (parentStrand ? parentStrand.title : "parent map"),
        detail: parentNode.label,
        className: "nested-button nested-parent",
        activate: function () { actions.openStrand(parentNode.strandId, parentNode.id, "back"); },
      });
    }
    const childStrands = selected && selected.isActionSummaryCard ? [] : model.getChildStrands(selected);
    childStrands.forEach(function (childStrand) {
      navigation.push({
        code: childStrand.strandType === "action_detail" ? "Open detailed ToC" : "Open",
        title: childStrand.title,
        detail: "Nested state for " + (nodeCode(selected) || selected.label),
        className: "nested-button nested-child",
        activate: function () { actions.openStrand(childStrand.id, null, "forward"); },
      });
    });
    if (!navigation.length) return null;

    const section = createElement("section", "nested-section");
    const header = createElement("div", "connected-section-header");
    header.append(createElement("h3", null, "Navigation"), createElement("span", "connection-count", String(navigation.length)));
    const list = createElement("div", "nested-list");
    navigation.forEach(function (item) {
      const button = createElement("button", item.className);
      button.type = "button";
      button.append(
        createElement("span", "connected-code", item.code),
        createElement("strong", null, item.title),
        createElement("span", "nested-detail", item.detail),
      );
      button.addEventListener("click", item.activate);
      list.append(button);
    });
    section.append(header, list);
    return section;
  }

  /**
   * Creates navigation choices for intermediate outcomes below a policy
   * outcome, disabling records that have no resolvable graph state.
   *
   * @param {DashboardNode} policyOutcomeNode Top-layer policy outcome.
   * @returns {HTMLElement} Intermediate-outcome navigation section.
   */
  function createIntermediateOutcomeNavigation(policyOutcomeNode) {
    const outcomes = model.intermediateOutcomeRows(policyOutcomeNode);
    const section = createElement("section", "nested-section");
    const header = createElement("div", "connected-section-header");
    header.append(createElement("h3", null, "Intermediate outcomes"), createElement("span", "connection-count", String(outcomes.length)));
    const list = createElement("div", "nested-list");

    if (!outcomes.length) {
      list.append(createElement("div", "empty-list", "No intermediate outcomes found for this policy outcome"));
    } else {
      outcomes.forEach(function (outcome) {
        const target = model.resolveIntermediateOutcomeTarget(policyOutcomeNode, outcome);
        const button = createElement("button", "nested-button nested-child");
        button.type = "button";
        button.disabled = !target;
        button.append(
          createElement("span", "connected-code", outcome.id),
          createElement("strong", null, stripIntermediateOutcomePrefix(outcome.label) || outcome.id),
          createElement("span", "nested-detail", target ? target.detail : "No graph state available"),
        );
        if (target) {
          button.addEventListener("click", function () {
            actions.openStrand(target.strandId, target.selectedNodeId, "forward", target.selectedNodeType);
          });
        }
        list.append(button);
      });
    }
    section.append(header, list);
    return section;
  }

  /**
   * Creates a selectable list of related graph nodes.
   *
   * @param {string} title Section heading.
   * @param {Array<DashboardNode>} nodes Related nodes.
   * @param {string} emptyText Message used when no related nodes exist.
   * @returns {HTMLElement} Connected-node section.
   */
  function createConnectedSection(title, nodes, emptyText) {
    const section = createElement("section", "connected-section");
    const header = createElement("div", "connected-section-header");
    header.append(createElement("h3", null, title), createElement("span", "connection-count", String(nodes.length)));
    const list = createElement("div", "connected-list");
    if (!nodes.length) {
      list.append(createElement("div", "empty-list", emptyText));
    } else {
      nodes.forEach(function (node) {
        const button = createElement("button", "connected-button");
        button.type = "button";
        button.append(createElement("span", "connected-code", nodeCode(node) || node.typeLabel), createElement("strong", null, node.label));
        button.addEventListener("click", function () { actions.selectConnectedNode(node); });
        list.append(button);
      });
    }
    section.append(header, list);
    return section;
  }

  /**
   * Constrains a requested floating-panel rectangle to the map stage.
   *
   * @param {Partial<PanelPosition> & {x: number, y: number}} position Requested position.
   * @returns {PanelPosition} Position and size constrained to visible bounds.
   */
  function clampPosition(position) {
    const stageRect = elements.mapStage.getBoundingClientRect();
    const panelWidth = elements.infoPanel.offsetWidth || 320;
    const panelHeight = elements.infoPanel.offsetHeight || 360;
    const margin = 12;
    return {
      x: clamp(position.x, margin, Math.max(margin, stageRect.width - panelWidth - margin)),
      y: clamp(position.y, margin, Math.max(margin, stageRect.height - panelHeight - margin)),
      width: position.width || panelWidth,
      height: Math.min(position.height || panelHeight, Math.max(180, stageRect.height - margin * 2)),
    };
  }

  /**
   * Applies or clears inline floating-panel coordinates from a snapshot.
   * Clamped positions are written back through the controller action.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function applyPosition(snapshot) {
    const position = snapshot.infoPanelPosition;
    if (!position) {
      ["left", "top", "right", "bottom", "height"].forEach(function (name) { elements.infoPanel.style[name] = ""; });
      return;
    }
    if (snapshot.infoPanelMinimized) return;
    const clamped = clampPosition(position);
    actions.updatePanelState({ infoPanelPosition: clamped });
    elements.infoPanel.style.left = clamped.x + "px";
    elements.infoPanel.style.top = clamped.y + "px";
    elements.infoPanel.style.right = "auto";
    elements.infoPanel.style.bottom = "auto";
    elements.infoPanel.style.height = clamped.height + "px";
  }

  /**
   * Starts pointer-driven panel dragging when the header background is pressed.
   *
   * @param {PointerEvent} event Pointer-down event.
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function beginDrag(event, snapshot) {
    if (snapshot.infoPanelMinimized || event.button !== 0 || event.target.closest("button")) return;
    const stageRect = elements.mapStage.getBoundingClientRect();
    const panelRect = elements.infoPanel.getBoundingClientRect();
    const position = clampPosition({
      x: panelRect.left - stageRect.left,
      y: panelRect.top - stageRect.top,
      width: panelRect.width,
      height: panelRect.height,
    });
    actions.updatePanelState({
      infoPanelPosition: position,
      infoPanelDrag: {
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startX: position.x,
        startY: position.y,
        width: position.width,
        height: position.height,
      },
    });
    applyPosition(Object.assign({}, snapshot, { infoPanelPosition: position }));
    elements.infoPanel.classList.add("is-dragging");
    elements.infoPanelHeader.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  /**
   * Updates the panel position for the active drag pointer.
   *
   * @param {PointerEvent} event Pointer-move event.
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function moveDrag(event, snapshot) {
    const drag = snapshot.infoPanelDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const position = clampPosition({
      x: drag.startX + event.clientX - drag.startClientX,
      y: drag.startY + event.clientY - drag.startClientY,
      width: drag.width,
      height: drag.height,
    });
    actions.updatePanelState({ infoPanelPosition: position });
    applyPosition(Object.assign({}, snapshot, { infoPanelPosition: position }));
    event.preventDefault();
  }

  /**
   * Releases pointer capture and clears the active panel drag.
   *
   * @param {PointerEvent} event Pointer-up or pointer-cancel event.
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function endDrag(event, snapshot) {
    const drag = snapshot.infoPanelDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (elements.infoPanelHeader.hasPointerCapture(event.pointerId)) elements.infoPanelHeader.releasePointerCapture(event.pointerId);
    actions.updatePanelState({ infoPanelDrag: null });
    elements.infoPanel.classList.remove("is-dragging");
  }

  /**
   * Rebuilds panel content for either the active strand or selected node and
   * synchronizes minimized and positioned state.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function render(snapshot) {
    const strand = snapshot.strand;
    const selected = snapshot.selectedNodeId ? model.getNode(strand, snapshot.selectedNodeId) : null;
    const selectedEdge = snapshot.selectedEdgeId ? model.getEdge(strand, snapshot.selectedEdgeId) : null;
    elements.infoBody.replaceChildren();
    elements.infoPanel.classList.toggle("is-minimized", snapshot.infoPanelMinimized);
    elements.toggleInfoPanel.classList.toggle("is-active", !snapshot.infoPanelMinimized);
    elements.toggleInfoPanel.textContent = "i";
    elements.toggleInfoPanel.setAttribute("aria-expanded", String(!snapshot.infoPanelMinimized));
    elements.toggleInfoPanel.setAttribute("aria-label", snapshot.infoPanelMinimized ? "Open information panel" : "Hide information panel");
    elements.toggleInfoPanel.setAttribute("title", snapshot.infoPanelMinimized ? "Open information panel" : "Hide information panel");
    applyPosition(snapshot);

    if (!selected && !selectedEdge) {
      const emptyCard = createElement("section", "info-empty-card");
      emptyCard.append(
        createElement("h2", null, strand.title),
        createElement("p", "info-empty", strand.summary || strand.fullText || "Select a node to view its path, direct successors, and nested states."),
      );
      elements.infoBody.append(emptyCard);
      const extractPreview = createExtractPreview(currentExtract(strand, snapshot.extracted, null));
      const nestedNavigation = createNestedNavigation(strand, selected);
      if (extractPreview) elements.infoBody.append(extractPreview);
      if (nestedNavigation) elements.infoBody.append(nestedNavigation);
      elements.clearSelection.disabled = true;
      return;
    }

    if (selectedEdge) {
      elements.clearSelection.disabled = false;
      elements.infoBody.append(createEdgeSummary(selectedEdge, strand), createEdgeEvidenceSection(selectedEdge));
      selectedEdge.sourceRecordIds.forEach(function (recordId) {
        const preview = createExtractPreview(snapshot.extracted.get(recordId));
        if (preview) elements.infoBody.append(preview);
      });
      return;
    }

    elements.clearSelection.disabled = false;
    if (model.isTopLayerPolicyOutcome(strand, selected)) {
      elements.infoBody.append(createSelectedSummary(selected), createIntermediateOutcomeNavigation(selected));
      return;
    }

    const visibleNodeIds = model.getVisibleNodeIds(strand, snapshot.activeTypes);
    const visibleEdges = model.getVisibleEdges(strand, visibleNodeIds);
    const context = model.getSelectedContext(selected.id, visibleNodeIds, visibleEdges);
    const pathNodes = model.getContextNodes(strand, context.pathNodeIds, selected.id);
    const successorNodes = model.getContextNodes(strand, context.successorNodeIds);
    const sections = [
      createSelectedSummary(selected),
      createNestedNavigation(strand, selected),
      createSourceEvidenceSection(selected),
      createExtractPreview(currentExtract(strand, snapshot.extracted, selected)),
      createConnectionStats(pathNodes.length, successorNodes.length),
      createConnectedSection("Path to selected", pathNodes, "No upstream path elements"),
      createConnectedSection("Direct successors", successorNodes, "No direct successors"),
    ].filter(Boolean);

    if (selected.label && strand.fullText && selected.localId === strand.canonicalId) {
      const section = createElement("section", "connected-section");
      const header = createElement("div", "connected-section-header");
      header.append(createElement("h3", null, "Full text"), createElement("span", "connection-count", "1"));
      section.append(header, createElement("p", "info-empty", strand.fullText));
      sections.push(section);
    }
    elements.infoBody.append.apply(elements.infoBody, sections);
  }

  /**
   * Installs pointer-drag and source-dialog event handlers.
   *
   * @param {function(): DashboardSnapshot} getSnapshot Supplies current state to pointer events.
   * @returns {void}
   */
  function attachEvents(getSnapshot) {
    elements.infoPanelHeader.addEventListener("pointerdown", function (event) { beginDrag(event, getSnapshot()); });
    elements.infoPanelHeader.addEventListener("pointermove", function (event) { moveDrag(event, getSnapshot()); });
    elements.infoPanelHeader.addEventListener("pointerup", function (event) { endDrag(event, getSnapshot()); });
    elements.infoPanelHeader.addEventListener("pointercancel", function (event) { endDrag(event, getSnapshot()); });
    elements.closeSourceText.addEventListener("click", function () { elements.sourceTextModal.close(); });
    elements.sourceTextModal.addEventListener("click", function (event) {
      if (event.target === elements.sourceTextModal) elements.sourceTextModal.close();
    });
  }

  return Object.freeze({ render: render, applyPosition: applyPosition, attachEvents: attachEvents });
}
