/**
 * @fileoverview D3/SVG graph renderer for dashboard strands, including edge
 * routing, selection highlighting, hierarchy transitions, zooming, and fit.
 */

import { VIEW_CONFIG } from "./config.js";
import { nodeCode, nodeDisplayLines } from "./model.js";
import { clamp } from "./utils.js";

/** @typedef {import("./types.js").D3Api} D3Api */
/** @typedef {import("./types.js").DashboardActions} DashboardActions */
/** @typedef {import("./types.js").DashboardEdge} DashboardEdge */
/** @typedef {import("./types.js").DashboardElements} DashboardElements */
/** @typedef {import("./types.js").DashboardModel} DashboardModel */
/** @typedef {import("./types.js").DashboardNode} DashboardNode */
/** @typedef {import("./types.js").DashboardSnapshot} DashboardSnapshot */
/** @typedef {import("./types.js").DashboardStrand} DashboardStrand */
/** @typedef {import("./types.js").GraphView} GraphView */

/**
 * Tests whether a node leads to one or more nested graph states.
 *
 * @param {?DashboardNode} node Node to inspect.
 * @returns {boolean} Whether child strands are available.
 */
function hasChildStrands(node) {
  return Boolean(node && node.childStrandIds && node.childStrandIds.length);
}

/**
 * Identifies outcome theory-of-change strands by their five causal element types.
 *
 * @param {?DashboardStrand} strand Strand to inspect.
 * @returns {boolean} Whether vertical outcome-chain edge routing is required.
 */
function isTheoryOfChangeStrand(strand) {
  return Boolean(strand && strand.nodes.some(function (node) {
    return ["activity", "input", "output", "impact", "assumption"].includes(node.type);
  }));
}

/**
 * Finds the intersection of a centre-to-centre line with a rectangular node.
 *
 * @param {DashboardNode} fromNode Rectangle whose boundary is required.
 * @param {DashboardNode} toNode Node defining the line direction.
 * @returns {{x: number, y: number}} Boundary point in SVG user units.
 */
function nodeBoundaryPoint(fromNode, toNode) {
  const from = fromNode.layout;
  const to = toNode.layout;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (!dx && !dy) return { x: from.x, y: from.y };

  const scale = Math.min(
    Math.abs(dx) ? from.width / 2 / Math.abs(dx) : Number.POSITIVE_INFINITY,
    Math.abs(dy) ? from.height / 2 / Math.abs(dy) : Number.POSITIVE_INFINITY,
  );
  return { x: from.x + dx * scale, y: from.y + dy * scale };
}

/**
 * Creates the controller-facing SVG graph view.
 *
 * @param {Object} options View dependencies.
 * @param {D3Api} options.d3 D3 browser API.
 * @param {DashboardElements} options.elements Dashboard DOM elements.
 * @param {DashboardModel} options.model Dashboard query model.
 * @param {DashboardActions} options.actions Controller callbacks.
 * @returns {Readonly<GraphView>} Graph setup, rendering, fit, and zoom API.
 */
export function createGraphView({ d3, elements, model, actions }) {
  let svg = null;
  let viewport = null;
  let zoomBehavior = null;
  let clickTimer = null;
  let touchPointer = null;
  let lastTap = null;
  let lastTouchInteractionAt = 0;
  let suppressClickUntil = 0;
  const activeTouchPointers = new Set();

  /** Cancels a deferred single-click selection. @returns {void} */
  function cancelPendingSelection() {
    clearTimeout(clickTimer);
    clickTimer = null;
  }

  /**
   * Defers selection so a double click can take precedence.
   *
   * @param {DashboardNode} node Node scheduled for selection.
   * @returns {void}
   */
  function scheduleSelection(node, delay) {
    cancelPendingSelection();
    clickTimer = window.setTimeout(function () {
      clickTimer = null;
      actions.selectNode(node);
    }, delay || VIEW_CONFIG.clickDelay);
  }

  /**
   * Resolves a touch target to either a graph node or unpainted SVG space.
   * Edges and controls are deliberately excluded from double-tap navigation.
   *
   * @param {EventTarget|null} eventTarget Pointer-event target.
   * @returns {?{key: string, kind: "node"|"background", node: ?DashboardNode}}
   */
  function doubleTapTarget(eventTarget) {
    if (!(eventTarget instanceof Element)) return null;
    const nodeElement = eventTarget.closest(".graph-node");
    if (nodeElement && elements.mapSvg.contains(nodeElement)) {
      const node = d3.select(nodeElement).datum();
      return node ? { key: "node:" + node.id, kind: "node", node: node } : null;
    }
    if (eventTarget === elements.mapSvg) return { key: "background", kind: "background", node: null };
    return null;
  }

  /** Returns the screen-space distance between two pointer positions. */
  function pointerDistance(first, second) {
    return Math.hypot(second.x - first.x, second.y - first.y);
  }

  /** Returns whether compatibility click handling should be suppressed. */
  function suppressCompatibilityClick(event) {
    if (Date.now() >= suppressClickUntil) return false;
    suppressClickUntil = 0;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  /** Clears an active touch pointer after completion or cancellation. */
  function clearTouchPointer(pointerId) {
    activeTouchPointers.delete(pointerId);
    if (touchPointer && touchPointer.pointerId === pointerId) touchPointer = null;
  }

  /** Records the start of a possible single- or double-tap gesture. */
  function beginTouchTap(event) {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
    activeTouchPointers.add(event.pointerId);
    lastTouchInteractionAt = Date.now();
    if (activeTouchPointers.size > 1 || !event.isPrimary) {
      touchPointer = null;
      lastTap = null;
      cancelPendingSelection();
      return;
    }
    const target = doubleTapTarget(event.target);
    touchPointer = target ? {
      pointerId: event.pointerId,
      target: target,
      start: { x: event.clientX, y: event.clientY },
      moved: false,
    } : null;
    if (lastTap && target && lastTap.target.key === target.key && Date.now() - lastTap.time <= VIEW_CONFIG.doubleTapDelay) {
      cancelPendingSelection();
    }
  }

  /** Invalidates taps that become map pans. */
  function moveTouchTap(event) {
    if (!touchPointer || touchPointer.pointerId !== event.pointerId) return;
    const current = { x: event.clientX, y: event.clientY };
    if (pointerDistance(touchPointer.start, current) > VIEW_CONFIG.tapMoveTolerance) touchPointer.moved = true;
  }

  /** Activates node drilldown or parent navigation after a valid double tap. */
  function endTouchTap(event) {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
    lastTouchInteractionAt = Date.now();
    const pointer = touchPointer && touchPointer.pointerId === event.pointerId ? touchPointer : null;
    const wasOnlyPointer = activeTouchPointers.size === 1;
    clearTouchPointer(event.pointerId);
    if (!pointer || pointer.moved || !wasOnlyPointer) return;

    const position = { x: event.clientX, y: event.clientY };
    const now = Date.now();
    const matchesLastTap = lastTap
      && lastTap.target.key === pointer.target.key
      && now - lastTap.time <= VIEW_CONFIG.doubleTapDelay
      && pointerDistance(lastTap.position, position) <= VIEW_CONFIG.doubleTapDistance;
    if (!matchesLastTap) {
      lastTap = { target: pointer.target, time: now, position: position };
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    suppressClickUntil = now + VIEW_CONFIG.doubleTapDelay;
    lastTap = null;
    cancelPendingSelection();
    if (pointer.target.kind === "node") actions.drillNode(pointer.target.node);
    else actions.goToParent();
  }

  /** Cancels double-tap recognition when the browser cancels a pointer. */
  function cancelTouchTap(event) {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
    clearTouchPointer(event.pointerId);
    lastTap = null;
    cancelPendingSelection();
  }

  /**
   * Creates SVG marker definitions, viewport, zoom behaviour, and background
   * selection/navigation handlers. Must run before `render` or `fit`.
   *
   * @returns {void}
   */
  function setup() {
    svg = d3.select(elements.mapSvg);
    svg.selectAll("*").remove();

    const defs = svg.append("defs");
    [
      { id: "arrow-causal", fill: "#6b7280" },
      { id: "arrow-assumption", fill: "#777777" },
      { id: "arrow-enabling", fill: "#777777" },
    ].forEach(function (marker) {
      defs.append("marker")
        .attr("id", marker.id)
        .attr("viewBox", "0 -5 10 10")
        .attr("refX", 8)
        .attr("refY", 0)
        .attr("markerWidth", 7)
        .attr("markerHeight", 7)
        .attr("orient", "auto")
        .append("path")
        .attr("d", "M0,-5L10,0L0,5")
        .attr("fill", marker.fill);
    });

    viewport = svg.append("g").attr("class", "graph-viewport");
    zoomBehavior = d3.zoom()
      .scaleExtent([VIEW_CONFIG.minScale, VIEW_CONFIG.maxScale])
      .on("zoom", function (event) { viewport.attr("transform", event.transform); });
    svg.call(zoomBehavior).on("dblclick.zoom", null);
    elements.mapSvg.addEventListener("pointerdown", beginTouchTap);
    elements.mapSvg.addEventListener("pointermove", moveTouchTap);
    elements.mapSvg.addEventListener("pointerup", endTouchTap);
    elements.mapSvg.addEventListener("pointercancel", cancelTouchTap);
    svg.on("click", function (event) {
      if (!suppressCompatibilityClick(event)) actions.clearSelection();
    }).on("dblclick", function (event) {
      if (event.target !== svg.node()) return;
      event.preventDefault();
      cancelPendingSelection();
      actions.goToParent();
    });
  }

  /**
   * Resolves an edge to SVG path data using precomputed geometry when present,
   * otherwise routing between the source and target node boundaries.
   *
   * @param {DashboardEdge} edge Edge to route.
   * @param {DashboardStrand} strand Owning graph strand.
   * @returns {string} SVG path data, or an empty string for missing endpoints.
   */
  function edgePath(edge, strand) {
    if (edge.svgPath) return edge.svgPath;
    const line = d3.line()
      .x(function (point) { return point.x; })
      .y(function (point) { return point.y; })
      .curve(d3.curveBasis);
    if (edge.path && edge.path.length > 1) return line(edge.path);

    const source = model.getNode(strand, edge.source);
    const target = model.getNode(strand, edge.target);
    if (!source || !target) return "";
    const start = nodeBoundaryPoint(source, target);
    const end = nodeBoundaryPoint(target, source);
    if (isTheoryOfChangeStrand(strand)) {
      const midY = start.y + (end.y - start.y) / 2;
      return ["M", start.x, start.y, "C", start.x, midY, end.x, midY, end.x, end.y].join(" ");
    }
    const midX = start.x + (end.x - start.x) / 2;
    return ["M", start.x, start.y, "C", midX, start.y, midX, end.y, end.x, end.y].join(" ");
  }

  /**
   * Applies the short fade and directional CSS transition for navigation.
   *
   * @param {?string} direction Transition direction.
   * @returns {void}
   */
  function animateTransition(direction) {
    if (!direction || !viewport) return;
    elements.mapStage.classList.remove("is-transition-forward", "is-transition-back");
    elements.mapStage.classList.add("is-transitioning", "is-transition-" + direction);
    window.setTimeout(function () {
      elements.mapStage.classList.remove("is-transitioning", "is-transition-forward", "is-transition-back");
    }, 260);
    viewport.interrupt();
    viewport.attr("opacity", 0);
    viewport.transition().duration(230).ease(d3.easeCubicOut).attr("opacity", 1);
  }

  /**
   * Rebuilds visible edges and nodes for the current state and applies
   * selection, connectivity, accessibility, and interaction behaviour.
   *
   * @param {DashboardSnapshot} snapshot Current view state.
   * @returns {void}
   */
  function render({ strand, activeTypes, selectedNodeId, selectedEdgeId, transitionDirection }) {
    const isTheoryStrand = isTheoryOfChangeStrand(strand);
    const visibleNodeIds = model.getVisibleNodeIds(strand, activeTypes);
    const visibleEdges = model.getVisibleEdges(strand, visibleNodeIds);
    const context = model.getSelectedContext(selectedNodeId, visibleNodeIds, visibleEdges);
    const selectedEdge = selectedEdgeId ? model.getEdge(strand, selectedEdgeId) : null;
    viewport.selectAll("*").remove();

    if ((strand.strandType === "outcome_summary" || String(strand.id || "").startsWith("toc-outcome-")) && !strand.nodes.some(function (node) { return node.isActionSummaryCard; })) {
      const groupedNodes = d3.group(strand.nodes.filter(function (node) {
        return node.actionId && (node.type === "activity" || node.type === "output") && activeTypes.has(node.type);
      }), function (node) { return node.actionId; });
      const summaryGroups = Array.from(groupedNodes, function (entry) {
        const groupNodes = entry[1];
        const actionNode = groupNodes.find(function (node) { return node.type === "activity"; }) || groupNodes[0];
        const left = Math.min.apply(null, groupNodes.map(function (node) { return node.layout.x - node.layout.width / 2; })) - 24;
        const right = Math.max.apply(null, groupNodes.map(function (node) { return node.layout.x + node.layout.width / 2; })) + 24;
        const top = Math.min.apply(null, groupNodes.map(function (node) { return node.layout.y - node.layout.height / 2; })) - 42;
        const bottom = Math.max.apply(null, groupNodes.map(function (node) { return node.layout.y + node.layout.height / 2; })) + 24;
        return { id: entry[0], code: actionNode.paragraphId || "Action", x: left, y: top, width: right - left, height: bottom - top };
      });
      const groupLayer = viewport.append("g").attr("class", "summary-group-layer");
      const groups = groupLayer.selectAll("g.summary-action-group").data(summaryGroups, function (group) { return group.id; }).join("g").attr("class", "summary-action-group");
      groups.append("rect")
        .attr("x", function (group) { return group.x; })
        .attr("y", function (group) { return group.y; })
        .attr("width", function (group) { return group.width; })
        .attr("height", function (group) { return group.height; })
        .attr("rx", 12);
      groups.append("text")
        .attr("x", function (group) { return group.x + 16; })
        .attr("y", function (group) { return group.y + 22; })
        .text(function (group) { return "ACTION " + group.code; });
    }

    const edgeLayer = viewport.append("g").attr("class", "edge-layer");
    edgeLayer.selectAll("path")
      .data(visibleEdges, function (edge) { return edge.id; })
      .join("path")
      .attr("class", function (edge) {
        const kindClass = edge.kind === "assumption" ? "edge-assumption" : edge.kind === "enabling_input" ? "edge-enabling" : "edge-causal";
        const classes = ["graph-edge", kindClass];
        if (selectedEdge && edge.id === selectedEdge.id) {
          classes.push("is-selected", "is-highlighted");
        } else if (selectedEdge) {
          classes.push("is-dimmed");
        } else if (context.selectedId && context.connectedEdgeIds.has(edge.id)) {
          classes.push("is-highlighted");
          if (context.pathEdgeIds.has(edge.id)) classes.push("is-path-edge");
          if (context.successorEdgeIds.has(edge.id)) classes.push("is-successor-edge");
        } else if (context.selectedId) {
          classes.push("is-dimmed");
        }
        return classes.join(" ");
      })
      .attr("d", function (edge) { return edgePath(edge, strand); })
      .attr("stroke", function (edge) { return edge.color; })
      .attr("marker-end", function (edge) {
        return edge.kind === "assumption" ? "url(#arrow-assumption)" : edge.kind === "enabling_input" ? "url(#arrow-enabling)" : "url(#arrow-causal)";
      })
      .attr("role", isTheoryStrand ? "button" : null)
      .attr("tabindex", isTheoryStrand ? 0 : null)
      .attr("aria-label", function (edge) {
        if (!isTheoryStrand) return null;
        const source = model.getNode(strand, edge.source);
        const target = model.getNode(strand, edge.target);
        const basis = edge.evidenceBasis === "analytical_inference" ? "Analytical inference" : "Source-explicit causal link";
        return basis + " from " + (source ? source.label : edge.source) + " to " + (target ? target.label : edge.target) + ".";
      })
      .on("click", function (event, edge) {
        if (!isTheoryStrand) return;
        event.stopPropagation();
        actions.selectEdge(edge);
      })
      .on("keydown", function (event, edge) {
        if (!isTheoryStrand) return;
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        actions.selectEdge(edge);
      })
      .append("title").text(function (edge) {
        if (!isTheoryStrand) return "Hierarchy relationship";
        return edge.evidenceBasis === "analytical_inference" ? "Analytical inference — select for rationale" : "Source-explicit link — select for evidence";
      });

    const visibleNodes = strand.nodes.filter(function (node) { return activeTypes.has(node.type); });
    const nodeLayer = viewport.append("g").attr("class", "node-layer");
    const nodes = nodeLayer.selectAll("g")
      .data(visibleNodes, function (node) { return node.id; })
      .join("g")
      .attr("class", function (node) {
        const classes = ["graph-node", "node-" + node.type];
        if (node.id === context.selectedId) classes.push("is-selected");
        else if (selectedEdge && (node.id === selectedEdge.source || node.id === selectedEdge.target)) classes.push("is-connected");
        else if (selectedEdge) classes.push("is-dimmed");
        else if (context.selectedId && context.pathNodeIds.has(node.id)) classes.push("is-connected", "is-path");
        else if (context.selectedId && context.successorNodeIds.has(node.id)) classes.push("is-connected", "is-successor");
        else if (context.selectedId && context.connectedNodeIds.has(node.id)) classes.push("is-connected");
        else if (context.selectedId) classes.push("is-dimmed");
        if (hasChildStrands(node)) classes.push("has-child-strand");
        if (node.isTopNode) classes.push("is-top-node");
        if (node.isPublishedAction) classes.push("is-published-action");
        if (node.isActionSummaryCard) classes.push("is-action-summary-card");
        return classes.join(" ");
      })
      .attr("transform", function (node) { return "translate(" + node.layout.x + "," + node.layout.y + ")"; })
      .attr("role", "button")
      .attr("tabindex", 0)
      .attr("aria-label", function (node) {
        if (node.isTopNode && model.getParentNode(strand)) {
          return node.typeLabel + ": " + node.label + ". Double click or double tap returns to parent state.";
        }
        if (node.isActionSummaryCard) return "Action " + node.paragraphId + ": " + node.summaryTitle + ". Mechanism: " + node.summaryMechanism + " Contribution: " + node.summaryContribution + ". Double click or double tap for the detailed view.";
        return node.typeLabel + ": " + node.label + (hasChildStrands(node) ? ". Double click or double tap opens nested state." : "");
      })
      .style("--node-fill", function (node) { return node.fill; })
      .style("--node-stroke", function (node) { return node.stroke; })
      .on("click", function (event, node) {
        if (suppressCompatibilityClick(event)) return;
        event.stopPropagation();
        const isRecentTouch = Date.now() - lastTouchInteractionAt <= VIEW_CONFIG.doubleTapDelay;
        scheduleSelection(node, isRecentTouch ? VIEW_CONFIG.doubleTapDelay : VIEW_CONFIG.clickDelay);
      })
      .on("dblclick", function (event, node) {
        event.preventDefault();
        event.stopPropagation();
        cancelPendingSelection();
        actions.drillNode(node);
      })
      .on("keydown", function (event, node) {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (event.key === "Enter" && (event.shiftKey || event.metaKey || event.ctrlKey)) actions.drillNode(node);
        else actions.selectNode(node);
      });

    nodes.append("title").text(function (node) {
      if (node.isTopNode && model.getParentNode(strand)) return node.typeLabel + ": " + node.label + "\nDouble click or double tap to go up one level";
      return node.typeLabel + ": " + node.label;
    });
    nodes.append("rect")
      .attr("x", function (node) { return -node.layout.width / 2; })
      .attr("y", function (node) { return -node.layout.height / 2; })
      .attr("width", function (node) { return node.layout.width; })
      .attr("height", function (node) { return node.layout.height; })
      .attr("rx", function (node) { return node.isActionSummaryCard ? 12 : 5; })
      .attr("ry", function (node) { return node.isActionSummaryCard ? 12 : 5; });
    nodes.filter(hasChildStrands).append("circle")
      .attr("class", "drilldown-marker")
      .attr("cx", function (node) { return node.layout.width / 2 - 7; })
      .attr("cy", function (node) { return -node.layout.height / 2 + 7; })
      .attr("r", 4.2);

    nodes.filter(function (node) { return !node.isActionSummaryCard; }).append("text").each(function (node) {
      const text = d3.select(this);
      const lines = nodeDisplayLines(node);
      const firstY = -((lines.length - 1) * VIEW_CONFIG.lineHeight) / 2;
      lines.forEach(function (line, index) {
        text.append("tspan")
          .attr("x", 0)
          .attr("y", firstY + index * VIEW_CONFIG.lineHeight)
          .attr("class", index === 0 && nodeCode(node) ? "node-code" : null)
          .text(line);
      });
    });
    nodes.filter(function (node) { return node.isActionSummaryCard; }).append("text")
      .attr("class", "action-summary-card-copy")
      .each(function (node) {
        const text = d3.select(this);
        const left = -node.layout.width / 2 + 20;
        const top = -node.layout.height / 2;
        const codeY = top + 24;
        const titleY = top + 49;
        const mechanismHeadingY = titleY + node.summaryTitleLines.length * 18 + 11;
        const mechanismY = mechanismHeadingY + 19;
        const contributionHeadingY = mechanismY + node.summaryMechanismLines.length * 17 + 8;
        const contributionY = contributionHeadingY + 19;
        text.append("tspan").attr("x", left).attr("y", codeY).attr("class", "action-card-code").text("ACTION " + node.paragraphId);
        node.summaryTitleLines.forEach(function (line, index) {
          text.append("tspan").attr("x", left).attr("y", titleY + index * 18).attr("class", "action-card-title").text(line);
        });
        text.append("tspan").attr("x", left).attr("y", mechanismHeadingY).attr("class", "action-card-section").text("MECHANISM");
        node.summaryMechanismLines.forEach(function (line, index) {
          text.append("tspan").attr("x", left).attr("y", mechanismY + index * 17).attr("class", "action-card-body").text(line);
        });
        text.append("tspan").attr("x", left).attr("y", contributionHeadingY).attr("class", "action-card-section").text("CONTRIBUTION");
        node.summaryContributionLines.forEach(function (line, index) {
          text.append("tspan").attr("x", left).attr("y", contributionY + index * 17).attr("class", "action-card-body").text(line);
        });
      });
    animateTransition(transitionDirection);
  }

  /**
   * Animates the viewport to fit a strand within the visible SVG area.
   *
   * @param {DashboardStrand} strand Strand whose layout bounds should fit.
   * @returns {void}
   */
  function fit(strand) {
    if (!svg || !zoomBehavior) return;
    const rect = svg.node().getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const width = Math.max(rect.width - VIEW_CONFIG.fitPadding * 2, 120);
    const height = Math.max(rect.height - VIEW_CONFIG.fitPadding * 2, 120);
    const renderedBounds = viewport && viewport.node() && viewport.node().getBBox ? viewport.node().getBBox() : null;
    const hasRenderedBounds = renderedBounds && renderedBounds.width > 0 && renderedBounds.height > 0;
    const bounds = hasRenderedBounds ? renderedBounds : { x: 0, y: 0, width: strand.layout.width, height: strand.layout.height };
    const scale = clamp(Math.min(width / bounds.width, height / bounds.height), VIEW_CONFIG.minScale, VIEW_CONFIG.maxScale);
    const centreX = bounds.x + bounds.width / 2;
    const centreY = bounds.y + bounds.height / 2;
    const transform = d3.zoomIdentity
      .translate(rect.width / 2 - centreX * scale, rect.height / 2 - centreY * scale)
      .scale(scale);
    svg.transition().duration(220).call(zoomBehavior.transform, transform);
  }

  /**
   * Animates a relative zoom around D3's current zoom centre.
   *
   * @param {number} factor Multiplicative zoom factor.
   * @returns {void}
   */
  function zoomBy(factor) {
    if (svg && zoomBehavior) svg.transition().duration(160).call(zoomBehavior.scaleBy, factor);
  }

  return Object.freeze({ setup: setup, render: render, fit: fit, zoomBy: zoomBy });
}
