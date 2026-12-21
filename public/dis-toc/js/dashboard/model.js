/**
 * @fileoverview Normalizes source dashboard data, generates hierarchy graph
 * states and layouts, builds lookup indexes, and exposes graph-navigation and
 * selection-context queries to the controller and views.
 */

import {
  ACTION_LAYOUT,
  HIERARCHY_LAYOUT,
  OVERVIEW,
  OVERVIEW_TYPES,
  VIEW_CONFIG,
} from "./config.js";
import { formatCount, uniqueById, wrapLabel } from "./utils.js";

/** @typedef {import("./types.js").Breadcrumb} Breadcrumb */
/** @typedef {import("./types.js").BreadcrumbTarget} BreadcrumbTarget */
/** @typedef {import("./types.js").DashboardData} DashboardData */
/** @typedef {import("./types.js").DashboardEdge} DashboardEdge */
/** @typedef {import("./types.js").DashboardIndexes} DashboardIndexes */
/** @typedef {import("./types.js").DashboardModel} DashboardModel */
/** @typedef {import("./types.js").DashboardNode} DashboardNode */
/** @typedef {import("./types.js").DashboardStrand} DashboardStrand */
/** @typedef {import("./types.js").ElementType} ElementType */
/** @typedef {import("./types.js").HierarchyRow} HierarchyRow */
/** @typedef {import("./types.js").IntermediateOutcomeTarget} IntermediateOutcomeTarget */
/** @typedef {import("./types.js").NodeOptions} NodeOptions */
/** @typedef {import("./types.js").RawDashboardData} RawDashboardData */
/** @typedef {import("./types.js").RawHierarchy} RawHierarchy */
/** @typedef {import("./types.js").RawNode} RawNode */
/** @typedef {import("./types.js").RawStrand} RawStrand */
/** @typedef {import("./types.js").SelectedContext} SelectedContext */

/**
 * Normalizes source element-type keys and applies rendering defaults.
 *
 * @param {Object<string, *>} type Source element-type record.
 * @returns {ElementType} Camel-case element-type metadata.
 */
function toCamelType(type) {
  return {
    id: type.id,
    label: type.label,
    description: type.description || "",
    color: type.color || "#ffffff",
    stroke: type.stroke || "#4a4a4a",
  };
}

/**
 * Indexes element-type metadata by identifier.
 *
 * @param {Array<ElementType>} elementTypes Element types to index.
 * @returns {Map<string, ElementType>} Type metadata by identifier.
 */
function typeMap(elementTypes) {
  return new Map(elementTypes.map(function (type) { return [type.id, type]; }));
}

/**
 * Calculates node height from the number of rendered text lines.
 *
 * @param {Array<string>} lines Wrapped label lines, excluding display code.
 * @returns {number} Node height in SVG user units.
 */
function layoutHeightForLines(lines) {
  return Math.max(42, 18 + (lines.length + 1) * VIEW_CONFIG.lineHeight);
}

/**
 * Creates the globally unique identifier for a node in the overview strand.
 *
 * @param {string} id Canonical hierarchy identifier.
 * @returns {string} Overview node identifier.
 */
function overviewNodeId(id) {
  return OVERVIEW.nodePrefix + id;
}

/**
 * Derives the generated strand identifier for a chapter.
 *
 * @param {string} chapterId Canonical chapter identifier.
 * @returns {string} Chapter strand identifier.
 */
function chapterStrandId(chapterId) {
  return "toc-" + chapterId;
}

/**
 * Derives the generated strand identifier for an outcome.
 *
 * @param {string} outcomeId Canonical outcome identifier.
 * @returns {string} Outcome strand identifier.
 */
function outcomeStrandId(outcomeId) {
  return "toc-" + outcomeId;
}

/**
 * Creates a globally unique node identifier within a generated strand.
 *
 * @param {string} strandId Owning strand identifier.
 * @param {string} localId Node's local canonical identifier.
 * @returns {string} Namespaced node identifier.
 */
function nestedNodeId(strandId, localId) {
  return strandId + ":" + localId;
}

/**
 * Detects legacy/raw outcome-summary strands that are replaced by generated
 * hierarchy states during normalization.
 *
 * @param {?RawStrand} strand Source strand.
 * @returns {boolean} Whether the source strand should be omitted.
 */
function isRawOutcomeSummaryStrand(strand) {
  return Boolean(strand && (
    strand.strand_type === "outcome_summary" ||
    strand.strandType === "outcome_summary" ||
    (String(strand.id || "").startsWith("toc-outcome-") && !(strand.action_id || strand.actionId))
  ));
}

/**
 * Removes the conventional `Outcome:` prefix from a label.
 *
 * @param {*} label Label value.
 * @returns {string} Trimmed label without the prefix.
 */
export function stripOutcomePrefix(label) {
  return String(label || "").replace(/^Outcome:\s*/i, "").trim();
}

/**
 * Removes the conventional `Intermediate Outcome:` prefix from a label.
 *
 * @param {*} label Label value.
 * @returns {string} Trimmed label without the prefix.
 */
export function stripIntermediateOutcomePrefix(label) {
  return String(label || "").replace(/^Intermediate Outcome:\s*/i, "").trim();
}

/**
 * Removes a leading dotted paragraph number from a label.
 *
 * @param {*} label Label value.
 * @returns {string} Trimmed label without its paragraph prefix.
 */
function stripParagraphPrefix(label) {
  return String(label || "").replace(/^[0-9]+(?:\.[0-9]+)*\s+/, "").trim();
}

/**
 * Formats source page identifiers as panel metadata.
 *
 * @param {*} sourcePages Page identifiers.
 * @returns {string} Empty text for no pages, otherwise a localized page label.
 */
export function sourcePagesText(sourcePages) {
  if (!Array.isArray(sourcePages) || !sourcePages.length) return "";
  return "Source " + formatCount(sourcePages.length, "page", "pages") + ": " + sourcePages.join(", ");
}

/**
 * Constructs a normalized graph node with wrapped labels and field defaults.
 *
 * @param {NodeOptions} options Node content, provenance, and layout options.
 * @returns {DashboardNode} Normalized dashboard node.
 */
function makeNode(options) {
  const lines = wrapLabel(options.label, options.lineLength || 26, options.maxLines || 3);
  return {
    id: options.id,
    localId: options.localId || options.id,
    displayCode: options.displayCode || "",
    strandId: options.strandId,
    type: options.type,
    typeLabel: options.typeLabel,
    label: options.label,
    labelLines: lines,
    isTopNode: Boolean(options.isTopNode),
    childStrandIds: options.childStrandIds || [],
    layout: {
      x: options.x,
      y: options.y,
      width: options.width,
      height: options.height || layoutHeightForLines(lines),
    },
    fill: options.fill,
    stroke: options.stroke,
    style: options.style || "",
    paragraphId: options.paragraphId || "",
    actionId: options.actionId || "",
    outcomeId: options.outcomeId || "",
    chapterId: options.chapterId || "",
    sourceEvidence: options.sourceEvidence || "",
    sourceRecordId: options.sourceRecordId || "",
    isPublishedAction: Boolean(options.isPublishedAction),
    inputKey: options.inputKey || "",
    inputRole: options.inputRole || "",
    sourcePages: options.sourcePages || [],
    provenance: options.provenance || "",
    assertionStatus: options.assertionStatus || "not_applicable",
    evidenceStrength: options.evidenceStrength || "not_assessed",
    timeHorizon: options.timeHorizon || "not_specified_in_policy",
    owner: options.owner || "not_specified_in_policy",
    beneficiaries: options.beneficiaries || [],
    indicators: options.indicators || [],
    measurementStatus: options.measurementStatus || "not_assessed",
    evaluationPriority: options.evaluationPriority || "not_assessed",
    isActionSummaryCard: Boolean(options.isActionSummaryCard),
    summaryTitle: options.summaryTitle || "",
    summaryMechanism: options.summaryMechanism || "",
    summaryContribution: options.summaryContribution || "",
    summaryTitleLines: wrapLabel(options.summaryTitle || "", 41, 4),
    summaryMechanismLines: wrapLabel(options.summaryMechanism || "", 42, 3),
    summaryContributionLines: wrapLabel(options.summaryContribution || "", 42, 3),
  };
}

/**
 * Constructs a normalized directed graph edge.
 *
 * @param {string} id Globally unique edge identifier.
 * @param {string} source Source node identifier.
 * @param {string} target Target node identifier.
 * @param {?string} kind Relationship kind.
 * @param {?string} color Stroke colour.
 * @param {?string} sourceEvidence Evidence describing the relationship.
 * @param {?string} evidenceBasis Whether the relationship is source-explicit or analytical.
 * @param {?string} analyticalRationale Explanation for an analyst-introduced relationship.
 * @param {Array<string>} sourceRecordIds Extracted source records supporting the relationship.
 * @param {?string} actionId Published action associated with the relationship.
 * @param {?string} paragraphId Published section associated with the relationship.
 * @returns {DashboardEdge} Normalized dashboard edge.
 */
function makeEdge(id, source, target, kind, color, sourceEvidence, evidenceBasis, analyticalRationale, sourceRecordIds, actionId, paragraphId) {
  return {
    id: id,
    source: source,
    target: target,
    kind: kind || "causal",
    style: kind === "assumption" || kind === "enabling_input" ? "dotted" : "solid",
    color: color || "#6b7280",
    sourceEvidence: sourceEvidence || "",
    evidenceBasis: evidenceBasis || "source_explicit",
    analyticalRationale: analyticalRationale || "",
    sourceRecordIds: sourceRecordIds || [],
    actionId: actionId || "",
    paragraphId: paragraphId || "",
  };
}

/**
 * Flattens nested published hierarchy records into navigable lookup rows.
 * Already-flat hierarchy arrays are shallow-copied unchanged.
 *
 * @param {RawHierarchy|Array<HierarchyRow>} hierarchy Source hierarchy.
 * @param {Set<string>} detailStrandIds Detail strands that are actually loaded.
 * @returns {Array<HierarchyRow>} Flat rows in chapter/outcome/action order.
 */
function flattenActionHierarchy(hierarchy, detailStrandIds) {
  if (Array.isArray(hierarchy)) return hierarchy.slice();
  const rows = [];
  const chapters = hierarchy && Array.isArray(hierarchy.chapters) ? hierarchy.chapters : [];

  chapters.forEach(function (chapter) {
    const chapterStrand = chapterStrandId(chapter.id);
    rows.push({
      id: chapter.id,
      kind: "chapter",
      paragraph: chapter.paragraph_id,
      paragraphId: chapter.paragraph_id,
      label: chapter.label,
      strandId: chapterStrand,
      nodeId: overviewNodeId(chapter.id),
    });

    (chapter.outcomes || []).forEach(function (outcome) {
      const outcomeStrand = outcome.strand_id || outcome.strandId || outcomeStrandId(outcome.id);
      rows.push({
        id: outcome.id,
        kind: "outcome",
        paragraph: outcome.paragraph_id,
        paragraphId: outcome.paragraph_id,
        label: outcome.label,
        chapterId: chapter.id,
        parentId: chapter.id,
        strandId: outcomeStrand,
        nodeId: nestedNodeId(chapterStrand, outcome.id),
      });

      (outcome.actions || []).forEach(function (action) {
        const candidateDetailStrandId = "toc-" + action.id;
        const detailStrandId = detailStrandIds.has(candidateDetailStrandId) ? candidateDetailStrandId : "";
        rows.push({
          id: action.id,
          kind: "action",
          paragraph: action.paragraph_id,
          paragraphId: action.paragraph_id,
          label: action.label,
          chapterId: chapter.id,
          outcomeId: outcome.id,
          parentId: outcome.id,
          strandId: action.strand_id,
          detailStrandId: detailStrandId,
          nodeId: action.toc_node_id || action.tocNodeId || nestedNodeId(outcomeStrand, action.id),
        });
      });
    });
  });
  return rows;
}

/**
 * Builds hierarchy lookups used while generating strands and node links.
 *
 * @param {Array<HierarchyRow>} rows Flat hierarchy rows.
 * @returns {{byId: Map<string, HierarchyRow>, byStrandId: Map<string, HierarchyRow>}} Hierarchy indexes.
 */
function buildHierarchyLookups(rows) {
  const byId = new Map();
  const byStrandId = new Map();
  rows.forEach(function (row) {
    if (row.id) byId.set(row.id, row);
    if (row.strandId && (row.kind === "outcome" || !byStrandId.has(row.strandId))) byStrandId.set(row.strandId, row);
    if (row.detailStrandId) byStrandId.set(row.detailStrandId, row);
  });
  return { byId: byId, byStrandId: byStrandId };
}

/**
 * Calculates the vertical centre for a hierarchy row.
 *
 * @param {number} index Zero-based row index.
 * @returns {number} Vertical SVG coordinate.
 */
function hierarchyY(index) {
  return HIERARCHY_LAYOUT.marginY + index * HIERARCHY_LAYOUT.rowHeight;
}

/**
 * Selects a standard hierarchy canvas width from its displayed levels.
 *
 * @param {number} levels Number of hierarchy columns.
 * @returns {number} Canvas width in SVG user units.
 */
function hierarchyLayoutWidth(levels) {
  return levels >= 3 ? 1240 : 900;
}

/**
 * Vertically centres a hierarchy parent beside its children.
 *
 * @param {number} count Number of child rows.
 * @returns {number} Parent vertical coordinate.
 */
function hierarchyParentY(count) {
  if (count <= 1) return hierarchyY(0);
  return HIERARCHY_LAYOUT.marginY + ((count - 1) * HIERARCHY_LAYOUT.rowHeight) / 2;
}

/**
 * Calculates a hierarchy canvas height with a stable minimum.
 *
 * @param {number} count Number of child rows.
 * @returns {number} Canvas height in SVG user units.
 */
function hierarchyLayoutHeight(count) {
  return Math.max(460, HIERARCHY_LAYOUT.marginY * 2 + Math.max(1, count - 1) * HIERARCHY_LAYOUT.rowHeight);
}

/**
 * Resolves rendering metadata for a type, supplying neutral defaults when the
 * source legend does not define it.
 *
 * @param {Map<string, ElementType>} types Element types by identifier.
 * @param {string} id Requested type identifier.
 * @returns {ElementType|{label: string, color: string, stroke: string}} Type metadata.
 */
function typeFor(types, id) {
  return types.get(id) || { label: id, color: "#ffffff", stroke: "#4a4a4a" };
}

/**
 * Generates the whole-strategy overview strand and chapter drill-down nodes.
 *
 * @param {RawDashboardData} rawData Source dashboard data.
 * @param {Array<HierarchyRow>} rows Flat hierarchy rows.
 * @param {{byId: Map<string, HierarchyRow>, byStrandId: Map<string, HierarchyRow>}} lookups Hierarchy indexes.
 * @param {Array<ElementType>} elementTypes Available rendering types.
 * @returns {DashboardStrand} Generated overview strand.
 */
function buildOverviewStrand(rawData, rows, lookups, elementTypes) {
  const types = typeMap(elementTypes);
  const nodes = [];
  const edges = [];
  const chapters = rawData.hierarchy && Array.isArray(rawData.hierarchy.chapters) ? rawData.hierarchy.chapters : [];
  const strategyType = typeFor(types, "strategy");

  nodes.push(makeNode({
    id: overviewNodeId(OVERVIEW.canonicalId),
    localId: OVERVIEW.canonicalId,
    displayCode: "DIS 2025",
    strandId: OVERVIEW.strandId,
    type: "strategy",
    typeLabel: strategyType.label,
    label: "Defence Industrial Strategy 2025",
    x: HIERARCHY_LAYOUT.middleX,
    y: hierarchyParentY(chapters.length),
    width: 220,
    fill: strategyType.color,
    stroke: strategyType.stroke,
    isTopNode: true,
  }));

  chapters.forEach(function (chapter, index) {
    const row = lookups.byId.get(chapter.id);
    const chapterType = typeFor(types, "chapter");
    nodes.push(makeNode({
      id: overviewNodeId(chapter.id),
      localId: chapter.id,
      displayCode: chapter.paragraph_id,
      strandId: OVERVIEW.strandId,
      type: "chapter",
      typeLabel: chapterType.label,
      label: chapter.label,
      x: HIERARCHY_LAYOUT.childX,
      y: hierarchyY(index),
      width: 285,
      fill: chapterType.color,
      stroke: chapterType.stroke,
      childStrandIds: row && row.strandId ? [row.strandId] : [],
      paragraphId: chapter.paragraph_id,
    }));
    edges.push(makeEdge("dis:edge-" + edges.length, overviewNodeId(chapter.id), overviewNodeId(OVERVIEW.canonicalId)));
  });

  return {
    id: OVERVIEW.strandId,
    title: "Defence Industrial Strategy 2025 Overview",
    canonicalId: OVERVIEW.canonicalId,
    breadcrumbIds: [OVERVIEW.canonicalId],
    parentNodeId: null,
    summary: [
      formatCount(rawData.meta && rawData.meta.counts ? rawData.meta.counts.chapters : chapters.length, "chapter", "chapters"),
      formatCount(rawData.meta && rawData.meta.counts ? rawData.meta.counts.outcomes : rows.filter(function (row) { return row.kind === "outcome"; }).length, "outcome", "outcomes"),
      formatCount(rawData.meta && rawData.meta.counts ? rawData.meta.counts.actions : rows.filter(function (row) { return row.kind === "action"; }).length, "action", "actions"),
    ].join(" / "),
    nodes: nodes,
    edges: edges,
    layout: { width: hierarchyLayoutWidth(2), height: hierarchyLayoutHeight(chapters.length) },
  };
}

/**
 * Generates one hierarchy strand per chapter, linking outcomes to their
 * containing chapter.
 *
 * @param {RawDashboardData} rawData Source dashboard data.
 * @param {{byId: Map<string, HierarchyRow>, byStrandId: Map<string, HierarchyRow>}} lookups Hierarchy indexes.
 * @param {Array<ElementType>} elementTypes Available rendering types.
 * @returns {Array<DashboardStrand>} Generated chapter strands.
 */
function buildChapterStrands(rawData, lookups, elementTypes) {
  const types = typeMap(elementTypes);
  const chapters = rawData.hierarchy && Array.isArray(rawData.hierarchy.chapters) ? rawData.hierarchy.chapters : [];

  return chapters.map(function (chapter) {
    const strandId = chapterStrandId(chapter.id);
    const outcomes = chapter.outcomes || [];
    const chapterType = typeFor(types, "chapter");
    const nodes = [makeNode({
      id: nestedNodeId(strandId, chapter.id),
      localId: chapter.id,
      displayCode: chapter.paragraph_id,
      strandId: strandId,
      type: "chapter",
      typeLabel: chapterType.label,
      label: chapter.label,
      x: HIERARCHY_LAYOUT.parentX,
      y: hierarchyParentY(outcomes.length),
      width: 285,
      fill: chapterType.color,
      stroke: chapterType.stroke,
      paragraphId: chapter.paragraph_id,
      isTopNode: true,
    })];
    const edges = [];
    const outcomeType = typeFor(types, "policy-outcome");

    outcomes.forEach(function (outcome, index) {
      const row = lookups.byId.get(outcome.id);
      const nodeId = nestedNodeId(strandId, outcome.id);
      nodes.push(makeNode({
        id: nodeId,
        localId: outcome.id,
        displayCode: outcome.paragraph_id,
        strandId: strandId,
        type: "policy-outcome",
        typeLabel: outcomeType.label,
        label: stripOutcomePrefix(outcome.label),
        x: HIERARCHY_LAYOUT.middleX,
        y: hierarchyY(index),
        width: 320,
        fill: outcomeType.color,
        stroke: outcomeType.stroke,
        childStrandIds: row && row.strandId ? [row.strandId] : [],
        paragraphId: outcome.paragraph_id,
        outcomeId: outcome.id,
        chapterId: chapter.id,
        maxLines: 4,
      }));
      edges.push(makeEdge(strandId + ":edge-" + edges.length, nodeId, nestedNodeId(strandId, chapter.id)));
    });

    return {
      id: strandId,
      title: chapter.paragraph_id + " " + chapter.label,
      canonicalId: chapter.id,
      breadcrumbIds: [OVERVIEW.canonicalId, chapter.id],
      parentNodeId: overviewNodeId(chapter.id),
      summary: formatCount(outcomes.length, "outcome", "outcomes"),
      paragraphId: chapter.paragraph_id,
      nodes: nodes,
      edges: edges,
      layout: { width: hierarchyLayoutWidth(3), height: hierarchyLayoutHeight(outcomes.length) },
    };
  });
}

/**
 * Builds the canonical breadcrumb path for an outcome theory-of-change strand.
 *
 * @param {?HierarchyRow} row Hierarchy row associated with the strand.
 * @returns {Array<string>} Canonical identifiers from strategy to action.
 */
function outcomeTheoryBreadcrumbs(row) {
  if (!row) return [OVERVIEW.canonicalId];
  return [OVERVIEW.canonicalId, row.chapterId, row.outcomeId, row.id].filter(Boolean);
}

/**
 * Assigns outcome theory-of-change nodes to semantic rows and balanced columns.
 * Assumptions wrap across additional rows when necessary.
 *
 * @param {Array<RawNode>} rawNodes Source nodes in display order.
 * @returns {{positions: Map<string, {x: number, y: number, width: number}>, width: number, height: number}} Node positions and strand bounds.
 */
function buildOutcomeTheoryLayout(rawNodes) {
  const laneTypes = ["impact", "outcome", "output", "activity", "input"];
  const positions = new Map();
  const nodesByType = new Map();

  (rawNodes || []).forEach(function (node) {
    const type = node.type || "activity";
    if (!nodesByType.has(type)) nodesByType.set(type, []);
    nodesByType.get(type).push(node);
  });

  const maxCausalLaneCount = Math.max.apply(null, laneTypes.map(function (type) {
    return (nodesByType.get(type) || []).length;
  }).concat([1]));
  const assumptionNodes = nodesByType.get("assumption") || [];
  const assumptionColumnCount = Math.min(Math.max(assumptionNodes.length, 1), 5);
  const columnCount = Math.max(maxCausalLaneCount, assumptionColumnCount, 1);

  /**
   * Horizontally centres a populated row within the widest action row.
   *
   * @param {number} index Node index within the row.
   * @param {number} rowCount Number of nodes in the row.
   * @returns {number} Horizontal SVG coordinate.
   */
  function rowX(index, rowCount) {
    const fullRowWidth = (columnCount - 1) * ACTION_LAYOUT.columnGap;
    const currentRowWidth = (Math.max(rowCount, 1) - 1) * ACTION_LAYOUT.columnGap;
    return ACTION_LAYOUT.marginX + (fullRowWidth - currentRowWidth) / 2 + index * ACTION_LAYOUT.columnGap;
  }

  laneTypes.forEach(function (type) {
    const row = ACTION_LAYOUT.rows[type] || { y: 506, width: 230 };
    const nodes = nodesByType.get(type) || [];
    nodes.forEach(function (node, index) {
      positions.set(node.id, { x: rowX(index, nodes.length), y: row.y, width: row.width });
    });
  });

  const assumptionRow = ACTION_LAYOUT.rows.assumption;
  assumptionNodes.forEach(function (node, index) {
    const rowIndex = Math.floor(index / columnCount);
    const rowOffset = index % columnCount;
    const rowCount = Math.min(columnCount, assumptionNodes.length - rowIndex * columnCount);
    positions.set(node.id, {
      x: rowX(rowOffset, rowCount),
      y: assumptionRow.y + rowIndex * ACTION_LAYOUT.assumptionRowGap,
      width: assumptionRow.width,
    });
  });

  (rawNodes || []).forEach(function (node, index) {
    if (positions.has(node.id)) return;
    positions.set(node.id, {
      x: rowX(0, 1),
      y: assumptionRow.y + (Math.ceil(assumptionNodes.length / columnCount) + index) * ACTION_LAYOUT.assumptionRowGap,
      width: 230,
    });
  });

  let width = Math.max(820, ACTION_LAYOUT.marginX * 2 + (columnCount - 1) * ACTION_LAYOUT.columnGap);
  let height = 330;
  positions.forEach(function (position) {
    width = Math.max(width, position.x + position.width / 2 + 96);
    height = Math.max(height, position.y + 118);
  });
  return { positions: positions, width: width, height: height };
}

/**
 * Lays out an outcome summary as grouped action-to-output mini-paths feeding a
 * shared outcome and impact tier. This deliberately keeps summary strands
 * visually distinct from the richer action-detail theory-of-change layout.
 *
 * @param {Array<RawNode>} rawNodes Source nodes in display order.
 * @returns {{positions: Map<string, {x: number, y: number, width: number}>, width: number, height: number}} Node positions and strand bounds.
 */
function buildOutcomeSummaryLayout(rawNodes, strandId) {
  const positions = new Map();
  const nodes = rawNodes || [];
  const actionIds = [];
  const actionNodes = new Map();

  nodes.forEach(function (node) {
    const actionId = node.action_id || node.actionId || "";
    if (!actionId || (node.type !== "activity" && node.type !== "output")) return;
    if (!actionNodes.has(actionId)) {
      actionIds.push(actionId);
      actionNodes.set(actionId, []);
    }
    actionNodes.get(actionId).push(node);
  });

  if (actionIds.length) {
    const columns = Math.min(actionIds.length, 4);
    const groupGapX = 390;
    const groupGapY = 310;
    const canvasWidth = Math.max(900, 410 + (columns - 1) * groupGapX);
    const firstActionY = 430;
    const activityNodes = nodes.filter(function (node) { return node.type === "activity" && (node.action_id || node.actionId); });
    const maxTitleLines = Math.min(4, Math.max.apply(null, activityNodes.map(function (node) {
      return wrapLabel(node.label, 41).length;
    }).concat([1])));
    const cardHeight = 270 + Math.max(0, maxTitleLines - 2) * 18;

    function cardX(index, count) {
      const usedWidth = (Math.max(count, 1) - 1) * groupGapX;
      return (canvasWidth - usedWidth) / 2 + index * groupGapX;
    }

    const topRowX = actionIds.slice(0, columns).map(function (_, index) {
      return cardX(index, columns);
    });
    const gapX = topRowX.slice(0, -1).map(function (x, index) {
      return (x + topRowX[index + 1]) / 2;
    });
    const secondRowSlots = actionIds.length <= columns ? [] :
      actionIds.length - columns === 1 ? [gapX[Math.floor(gapX.length / 2)]] :
      actionIds.length - columns === 2 ? [gapX[0], gapX[gapX.length - 1]] : gapX;

    actionIds.forEach(function (actionId, index) {
      const rowIndex = Math.floor(index / columns);
      const columnIndex = index % columns;
      const rowCount = Math.min(columns, actionIds.length - rowIndex * columns);
      const x = rowIndex ? secondRowSlots[columnIndex] : cardX(columnIndex, rowCount);
      (actionNodes.get(actionId) || []).forEach(function (node) {
        positions.set(node.id, {
          x: x,
          y: firstActionY + rowIndex * groupGapY,
          width: 360,
          height: cardHeight,
        });
      });
    });

    const impacts = nodes.filter(function (node) { return node.type === "impact"; });
    impacts.forEach(function (node, index) {
      positions.set(node.id, { x: cardX(index, impacts.length), y: 72, width: 280 });
    });
    const outcomes = nodes.filter(function (node) { return node.type === "outcome"; });
    outcomes.forEach(function (node, index) {
      positions.set(node.id, { x: cardX(index, outcomes.length), y: 210, width: 360 });
    });
    return { positions: positions, width: canvasWidth, height: actionIds.length > columns ? 885 + (cardHeight - 250) / 2 : 585 + (cardHeight - 250) / 2 };
  }

  // Four groups per row keeps the action/output pairing legible while dense
  // outcomes wrap into a compact second row instead of one very wide canvas.
  const columns = Math.min(Math.max(actionIds.length, 1), 4);
  const groupGapX = 350;
  const groupGapY = 300;
  const marginX = 175;
  const firstOutputY = 370;
  const groupRows = Math.max(1, Math.ceil(actionIds.length / columns));
  const canvasWidth = Math.max(900, marginX * 2 + (columns - 1) * groupGapX);

  function centredX(index, count) {
    const usedWidth = (Math.max(count, 1) - 1) * groupGapX;
    return (canvasWidth - usedWidth) / 2 + index * groupGapX;
  }

  actionIds.forEach(function (actionId, index) {
    const rowIndex = Math.floor(index / columns);
    const columnIndex = index % columns;
    const rowCount = Math.min(columns, actionIds.length - rowIndex * columns);
    const x = centredX(columnIndex, rowCount);
    const outputY = firstOutputY + rowIndex * groupGapY;
    (actionNodes.get(actionId) || []).forEach(function (node) {
      positions.set(node.id, {
        x: x,
        y: node.type === "output" ? outputY : outputY + 130,
        width: node.type === "activity" ? 290 : 270,
      });
    });
  });

  const impacts = nodes.filter(function (node) { return node.type === "impact"; });
  impacts.forEach(function (node, index) {
    positions.set(node.id, { x: centredX(index, impacts.length), y: 82, width: 260 });
  });

  const outcomes = nodes.filter(function (node) { return node.type === "outcome"; });
  outcomes.forEach(function (node, index) {
    positions.set(node.id, { x: centredX(index, outcomes.length), y: 218, width: 330 });
  });

  const inputY = firstOutputY + (groupRows - 1) * groupGapY + 300;
  const inputs = nodes.filter(function (node) { return node.type === "input"; });
  const inputColumns = Math.min(Math.max(inputs.length, 1), 4);
  inputs.forEach(function (node, index) {
    const rowIndex = Math.floor(index / inputColumns);
    const columnIndex = index % inputColumns;
    const rowCount = Math.min(inputColumns, inputs.length - rowIndex * inputColumns);
    positions.set(node.id, {
      x: centredX(columnIndex, rowCount),
      y: inputY + rowIndex * 115,
      width: 245,
    });
  });

  // Preserve unusual outcome summaries (currently 7.2.2) that contain an
  // unowned activity/output pair rather than published action groups.
  nodes.forEach(function (node, index) {
    if (positions.has(node.id)) return;
    const row = ACTION_LAYOUT.rows[node.type] || ACTION_LAYOUT.rows.activity;
    positions.set(node.id, {
      x: canvasWidth / 2,
      y: node.type === "output" ? firstOutputY : node.type === "activity" ? firstOutputY + 130 : inputY + 140 + index * 95,
      width: row.width,
    });
  });

  let height = inputY + 125;
  positions.forEach(function (position) {
    height = Math.max(height, position.y + 105);
  });
  return { positions: positions, width: canvasWidth, height: height };
}

/**
 * Converts a source outcome strand and all its nodes and edges to the normalized
 * camel-case representation with generated layout geometry.
 *
 * @param {RawStrand} strand Source outcome theory-of-change strand.
 * @param {{byId: Map<string, HierarchyRow>, byStrandId: Map<string, HierarchyRow>}} lookups Hierarchy indexes.
 * @param {Array<ElementType>} elementTypes Available rendering types.
 * @returns {DashboardStrand} Normalized outcome theory-of-change strand.
 */
function normaliseOutcomeTheoryStrand(strand, lookups, elementTypes, actionCardSummaries) {
  const types = typeMap(elementTypes);
  const row = lookups.byStrandId.get(strand.id) || null;
  const isActionDetail = (strand.strand_type || strand.strandType) === "action_detail";
  const isOutcomeSummary = isRawOutcomeSummaryStrand(strand);
  const isActionCardSummary = isOutcomeSummary && strand.id !== "toc-outcome-7-2-2";
  const strandLayout = isOutcomeSummary ? buildOutcomeSummaryLayout(strand.nodes || [], strand.id) : buildOutcomeTheoryLayout(strand.nodes || []);
  let nodes = (strand.nodes || []).map(function (node) {
    const nodeType = typeFor(types, node.type);
    const localId = node.localId || node.local_id || node.id.split(":").pop();
    const position = strandLayout.positions.get(node.id) || { x: 150, y: 92, width: 230 };
    const actionId = node.action_id || node.actionId || "";
    const actionCard = actionCardSummaries && actionCardSummaries.get(actionId) || null;
    const paragraphId = node.paragraph_id || node.paragraphId || strand.paragraph_id || "";
    let displayCode = localId;
    if (actionId && node.type === "activity" && !isActionDetail) displayCode = "Published action · " + paragraphId;
    else if (actionId && node.type === "output" && !isActionDetail) displayCode = "Action " + paragraphId + " · Output";
    else if (!actionId && strand.id === "toc-outcome-7-2-2" && node.type === "activity") displayCode = "Outcome implementation activity";
    return makeNode({
      id: node.id,
      localId: localId,
      displayCode: displayCode,
      strandId: strand.id,
      type: node.type,
      typeLabel: node.typeLabel || node.type_label || nodeType.label,
      label: node.label,
      x: position.x,
      y: position.y,
      width: position.width,
      fill: nodeType.color,
      stroke: nodeType.stroke,
      paragraphId: paragraphId,
      actionId: actionId,
      outcomeId: node.outcome_id || node.outcomeId || strand.outcome_id || "",
      chapterId: node.chapter_id || node.chapterId || strand.chapter_id || "",
      sourceEvidence: node.source_evidence || node.sourceEvidence || "",
      sourceRecordId: node.source_record_id || node.sourceRecordId || "",
      isPublishedAction: Boolean(actionId && node.type === "activity" && !isActionDetail),
      inputKey: node.input_key || node.inputKey || "",
      inputRole: node.input_role || node.inputRole || "",
      sourcePages: strand.source_pages || strand.sourcePages || [],
      provenance: node.provenance || "",
      assertionStatus: node.assertion_status,
      evidenceStrength: node.evidence_strength,
      timeHorizon: node.time_horizon,
      owner: node.owner,
      beneficiaries: node.beneficiaries,
      indicators: node.indicators,
      measurementStatus: node.measurement_status,
      evaluationPriority: node.evaluation_priority,
      isActionSummaryCard: Boolean(isActionCardSummary && node.type === "activity" && actionCard),
      summaryTitle: isActionCardSummary && node.type === "activity" ? node.label : "",
      summaryMechanism: actionCard ? actionCard.mechanism : "",
      summaryContribution: actionCard ? actionCard.contribution : "",
      childStrandIds: isActionDetail ? [] : node.child_strand_ids || node.childStrandIds || (actionId && node.type === "activity" && (lookups.byId.get(actionId) || {}).detailStrandId ? [(lookups.byId.get(actionId) || {}).detailStrandId] : []),
      height: isActionCardSummary && node.type === "activity" ? position.height || 250 : undefined,
      lineLength: actionId ? 34 : 28,
      maxLines: actionId && node.type === "activity" ? 5 : 4,
    });
  });
  let edges = (strand.edges || []).map(function (edge, index) {
    return makeEdge(
      edge.id || strand.id + ":edge-" + String(index + 1).padStart(3, "0"),
      edge.source,
      edge.target,
      edge.kind,
      edge.kind === "assumption" || edge.kind === "enabling_input" ? "#777777" : "#6b7280",
      edge.source_evidence || edge.sourceEvidence || "",
      edge.evidence_basis || edge.evidenceBasis || "source_explicit",
      edge.analytical_rationale || edge.analyticalRationale || "",
      String(edge.source_record_ids || edge.sourceRecordIds || "").split("|").filter(Boolean),
      edge.action_id || edge.actionId || "",
      edge.paragraph_id || edge.paragraphId || "",
    );
  });

  if (isActionCardSummary) {
    const activityByAction = new Map(nodes.filter(function (node) {
      return node.type === "activity" && node.actionId;
    }).map(function (node) { return [node.actionId, node]; }));
    const nodeById = new Map(nodes.map(function (node) { return [node.id, node]; }));
    edges = edges.map(function (edge) {
      const source = nodeById.get(edge.source);
      const target = nodeById.get(edge.target);
      if (source && source.type === "output" && target && target.type === "outcome" && edge.actionId) {
        const activity = activityByAction.get(edge.actionId);
        if (!activity) return null;
        const summaryEdge = Object.assign({}, edge, { source: activity.id });
        if (activity.layout.y > 600) {
          const startY = activity.layout.y - activity.layout.height / 2;
          const endY = target.layout.y + target.layout.height / 2;
          summaryEdge.path = [
            { x: activity.layout.x, y: startY },
            { x: activity.layout.x, y: 258 },
            { x: target.layout.x, y: 258 },
            { x: target.layout.x, y: endY },
          ];
        }
        return summaryEdge;
      }
      if (source && source.type === "outcome" && target && target.type === "impact") return edge;
      return null;
    }).filter(Boolean);
    nodes = nodes.filter(function (node) {
      return node.isActionSummaryCard || node.type === "outcome" || node.type === "impact";
    });
  }

  return {
    id: strand.id,
    title: strand.title,
    strandType: strand.strand_type || strand.strandType || "",
    canonicalId: row ? row.id : strand.id,
    breadcrumbIds: outcomeTheoryBreadcrumbs(row),
    parentNodeId: row ? row.nodeId : null,
    summary: strand.summary || (row ? row.label : strand.title),
    fullText: strand.full_text || strand.fullText || "",
    paragraphId: strand.paragraph_id || strand.paragraphId || (row && row.paragraphId) || "",
    outcomeId: row && (row.outcomeId || row.id) || strand.outcome_id || strand.outcomeId || "",
    chapterId: row && row.chapterId || strand.chapter_id || strand.chapterId || "",
    sourcePages: strand.source_pages || strand.sourcePages || [],
    nodes: nodes,
    edges: edges,
    layout: { width: strandLayout.width, height: strandLayout.height },
  };
}

/**
 * Normalizes dashboard input and generates the overview, chapter, and outcome
 * states that surround source outcome strands. Data that already contains
 * normalized element types and strand layout is returned unchanged.
 *
 * @param {RawDashboardData|DashboardData} rawData Dashboard source data.
 * @returns {DashboardData} Fully normalized dashboard data.
 */
export function normaliseDashboardData(rawData) {
  if (rawData && rawData.meta && Array.isArray(rawData.meta.elementTypes) &&
      Array.isArray(rawData.strands) && rawData.strands[0] && rawData.strands[0].layout) {
    return rawData;
  }

  const sourceTypes = rawData && rawData.meta && (rawData.meta.element_types || rawData.meta.elementTypes) || [];
  const elementTypes = uniqueById(OVERVIEW_TYPES.concat(sourceTypes.map(toCamelType)));
  const detailStrandIds = new Set((rawData.strands || []).filter(function (strand) {
    return strand.strand_type === "action_detail" || strand.strandType === "action_detail";
  }).map(function (strand) { return strand.id; }));
  const hierarchyRows = flattenActionHierarchy(rawData.hierarchy || {}, detailStrandIds);
  const lookups = buildHierarchyLookups(hierarchyRows);
  const theoryStrands = (rawData.strands || []).filter(function (strand) {
    return isRawOutcomeSummaryStrand(strand) || strand.strand_type === "action_detail" || strand.strandType === "action_detail";
  });
  const actionCardSummaries = new Map((rawData.strands || []).filter(function (strand) {
    return strand.strand_type === "action_detail" || strand.strandType === "action_detail";
  }).map(function (strand) {
    return [strand.action_id || strand.actionId, {
      mechanism: strand.level3_summary || strand.level3Summary || strand.summary || "",
      contribution: strand.level3_contribution || strand.level3Contribution || "",
    }];
  }));
  const strands = [buildOverviewStrand(rawData, hierarchyRows, lookups, elementTypes)]
    .concat(buildChapterStrands(rawData, lookups, elementTypes))
    .concat(theoryStrands.map(function (strand) {
      return normaliseOutcomeTheoryStrand(strand, lookups, elementTypes, actionCardSummaries);
    }));

  return {
    meta: {
      title: rawData.meta && (rawData.meta.title || rawData.meta.source_title) || "Defence Industrial Strategy 2025 Theory of Change Dashboard",
      sourceTitle: rawData.meta && rawData.meta.source_title || "",
      sourceUrl: rawData.meta && rawData.meta.source_url || "",
      generatedDate: rawData.meta && (rawData.meta.generated_date || rawData.meta.generatedDate) || "",
      elementTypes: elementTypes,
      counts: rawData.meta && rawData.meta.counts || {},
      validation: rawData.meta && rawData.meta.validation || null,
    },
    hierarchy: hierarchyRows,
    strands: strands,
  };
}

/**
 * Chooses the short identifier rendered for a node.
 *
 * @param {?DashboardNode} node Node to inspect.
 * @returns {string} Display code, short local identifier, or empty string.
 */
export function nodeCode(node) {
  if (!node) return "";
  if (node.displayCode) return node.displayCode;
  return String(node.localId || "").length <= 28 ? node.localId : "";
}

/**
 * Combines a node's display code and wrapped label into SVG text lines.
 *
 * @param {DashboardNode} node Node to format.
 * @returns {Array<string>} Lines in top-to-bottom display order.
 */
export function nodeDisplayLines(node) {
  const lines = Array.isArray(node.labelLines) ? node.labelLines.slice() : [];
  const code = nodeCode(node);
  if (code) return [code].concat(lines);
  return lines.length ? lines : [node.label || node.localId || ""];
}

/**
 * Builds global and strand-local indexes for model queries.
 *
 * This function intentionally mutates each strand by attaching `nodesById`
 * and `edgesByNodeId` maps used during rendering and navigation.
 *
 * @param {DashboardData} data Normalized dashboard data.
 * @returns {DashboardIndexes} Global lookup indexes.
 */
function buildIndexes(data) {
  const strandsById = new Map();
  const strandsByCanonicalId = new Map();
  const hierarchyById = new Map();
  const nodesById = new Map();

  (data.hierarchy || []).forEach(function (row) {
    if (row.id) hierarchyById.set(row.id, row);
  });

  data.strands.forEach(function (strand) {
    strand.nodesById = new Map();
    strand.edgesById = new Map();
    strand.edgesByNodeId = new Map();
    strand.nodes.forEach(function (node) {
      strand.nodesById.set(node.id, node);
      nodesById.set(node.id, node);
    });
    strand.edges.forEach(function (edge) {
      strand.edgesById.set(edge.id, edge);
      if (!strand.edgesByNodeId.has(edge.source)) strand.edgesByNodeId.set(edge.source, []);
      if (!strand.edgesByNodeId.has(edge.target)) strand.edgesByNodeId.set(edge.target, []);
      strand.edgesByNodeId.get(edge.source).push(edge);
      strand.edgesByNodeId.get(edge.target).push(edge);
    });
    strandsById.set(strand.id, strand);
    if (strand.canonicalId) strandsByCanonicalId.set(strand.canonicalId, strand);
  });
  return { strandsById: strandsById, strandsByCanonicalId: strandsByCanonicalId, hierarchyById: hierarchyById, nodesById: nodesById };
}

/**
 * Counts underscore-delimited levels in a canonical hierarchy identifier.
 *
 * @param {?string} canonicalId Canonical hierarchy identifier.
 * @returns {number} Depth below the strategy overview.
 */
function canonicalDepth(canonicalId) {
  if (!canonicalId || canonicalId === OVERVIEW.canonicalId) return 0;
  return String(canonicalId).split("_").length;
}

/**
 * Expands a canonical identifier into every breadcrumb identifier from the
 * strategy root through the requested item.
 *
 * @param {?string} canonicalId Canonical hierarchy identifier.
 * @returns {Array<string>} Root-to-leaf canonical identifiers.
 */
function canonicalBreadcrumbIds(canonicalId) {
  if (!canonicalId || canonicalId === OVERVIEW.canonicalId) return [OVERVIEW.canonicalId];
  const parts = String(canonicalId).split("_");
  const ids = [OVERVIEW.canonicalId];
  for (let index = 1; index <= parts.length; index += 1) ids.push(parts.slice(0, index).join("_"));
  return ids;
}

/**
 * Expands a canonical identifier into its nearest-to-farthest ancestors and
 * the strategy root.
 *
 * @param {?string} canonicalId Canonical hierarchy identifier.
 * @returns {Array<string>} Ancestor canonical identifiers.
 */
function canonicalAncestors(canonicalId) {
  if (!canonicalId || canonicalId === OVERVIEW.canonicalId) return [];
  const parts = String(canonicalId).split("_");
  const ancestors = [];
  for (let index = parts.length - 1; index >= 1; index -= 1) ancestors.push(parts.slice(0, index).join("_"));
  ancestors.push(OVERVIEW.canonicalId);
  return ancestors;
}

/**
 * Creates the immutable public query facade over normalized dashboard data.
 * Model construction indexes data in place for efficient repeated queries.
 *
 * @param {DashboardData} data Normalized dashboard data.
 * @returns {Readonly<DashboardModel>} Dashboard query and navigation API.
 */
export function createDashboardModel(data) {
  const indexes = buildIndexes(data);

  /**
   * Resolves a strand, falling back to the first strand for unknown IDs.
   *
   * @param {string} strandId Requested strand identifier.
   * @returns {DashboardStrand} Matching or default strand.
   */
  function getStrand(strandId) {
    return indexes.strandsById.get(strandId) || data.strands[0];
  }

  /**
   * Finds a node by its globally unique identifier within a strand.
   *
   * @param {?DashboardStrand} strand Strand to search.
   * @param {string} nodeId Rendered-node identifier.
   * @returns {?DashboardNode} Matching node.
   */
  function getNode(strand, nodeId) {
    return strand && strand.nodesById.get(nodeId) || null;
  }

  /** Finds an edge by its globally unique identifier within a strand. */
  function getEdge(strand, edgeId) {
    return strand && strand.edgesById.get(edgeId) || null;
  }

  /** Resolves a published action to its canonical outcome strand and activity. */
  function resolveActionTarget(actionId) {
    const row = indexes.hierarchyById.get(actionId);
    if (!row || row.kind !== "action" || !row.strandId || !row.nodeId) return null;
    const strand = indexes.strandsById.get(row.strandId);
    if (!strand || !strand.nodesById.has(row.nodeId)) return null;
    return { strandId: row.strandId, selectedNodeId: row.nodeId, selectedNodeType: "activity" };
  }

  /**
   * Finds a node using its identifier local to a strand.
   *
   * @param {?DashboardStrand} strand Strand to search.
   * @param {string} localId Local node identifier.
   * @returns {?DashboardNode} Matching node.
   */
  function getNodeByLocalId(strand, localId) {
    return strand && strand.nodes.find(function (node) { return node.localId === localId; }) || null;
  }

  /**
   * Resolves either an exact intermediate-outcome node or the generic `IO`
   * node representing the requested ancestor in a descendant strand.
   *
   * @param {?DashboardStrand} strand Strand to search.
   * @param {string} outcomeId Canonical intermediate-outcome identifier.
   * @returns {?DashboardNode} Matching graph node.
   */
  function getIntermediateOutcomeNode(strand, outcomeId) {
    const exactNode = getNodeByLocalId(strand, outcomeId);
    if (exactNode) return exactNode;
    const matches = strand && strand.canonicalId &&
      (strand.canonicalId === outcomeId || strand.canonicalId.startsWith(outcomeId + "_"));
    return matches ? strand.nodes.find(function (node) { return node.localId === "IO"; }) || null : null;
  }

  /**
   * Resolves the node in a parent strand that opened the supplied strand.
   *
   * @param {?DashboardStrand} strand Active strand.
   * @returns {?DashboardNode} Parent graph node.
   */
  function getParentNode(strand) {
    return strand && strand.parentNodeId ? indexes.nodesById.get(strand.parentNodeId) || null : null;
  }

  /**
   * Resolves every available child strand linked from a node.
   *
   * @param {?DashboardNode} node Node to inspect.
   * @returns {Array<DashboardStrand>} Existing child strands in link order.
   */
  function getChildStrands(node) {
    return node && node.childStrandIds ? node.childStrandIds
      .map(function (id) { return indexes.strandsById.get(id) || null; })
      .filter(Boolean) : [];
  }

  /**
   * Chooses a human-readable breadcrumb label from hierarchy or strand data.
   *
   * @param {string} canonicalId Breadcrumb canonical identifier.
   * @param {?DashboardStrand} strand Current strand used as a final fallback.
   * @returns {string} Breadcrumb label.
   */
  function breadcrumbLabel(canonicalId, strand) {
    if (canonicalId === OVERVIEW.canonicalId) return "Defence Industrial Strategy 2025";
    const row = indexes.hierarchyById.get(canonicalId);
    if (row && row.label) return stripOutcomePrefix(stripIntermediateOutcomePrefix(row.label));
    const directStrand = indexes.strandsByCanonicalId.get(canonicalId);
    if (directStrand && directStrand.title) return stripParagraphPrefix(directStrand.title);
    if (strand && strand.canonicalId === canonicalId && strand.title) return stripParagraphPrefix(strand.title);
    return canonicalId;
  }

  /**
   * Chooses the compact code displayed for a breadcrumb.
   *
   * @param {string} canonicalId Breadcrumb canonical identifier.
   * @returns {string} Paragraph code or canonical identifier.
   */
  function breadcrumbCode(canonicalId) {
    if (canonicalId === OVERVIEW.canonicalId) return "DIS 2025";
    const row = indexes.hierarchyById.get(canonicalId);
    return row && (row.paragraphId || row.paragraph) || canonicalId;
  }

  /**
   * Searches progressively higher ancestor strands for a node representing a
   * canonical breadcrumb destination.
   *
   * @param {string} canonicalId Canonical destination identifier.
   * @returns {?BreadcrumbTarget} Resolved ancestor-strand target.
   */
  function findBreadcrumbTargetInAncestor(canonicalId) {
    for (const ancestorId of canonicalAncestors(canonicalId)) {
      const strand = indexes.strandsByCanonicalId.get(ancestorId);
      if (!strand) continue;
      const node = getNodeByLocalId(strand, canonicalId) || getIntermediateOutcomeNode(strand, canonicalId);
      if (node) return { strandId: strand.id, selectedNodeId: node.id };
    }
    return null;
  }

  /**
   * Resolves the best available graph state and selection for a breadcrumb.
   *
   * @param {string} canonicalId Canonical destination identifier.
   * @param {DashboardStrand} currentStrand Current strand.
   * @returns {?BreadcrumbTarget} Navigable target, or `null` if unavailable.
   */
  function resolveBreadcrumbTarget(canonicalId, currentStrand) {
    if (canonicalId === OVERVIEW.canonicalId) return { strandId: OVERVIEW.strandId, selectedNodeId: null };
    const directStrand = indexes.strandsByCanonicalId.get(canonicalId);
    if (directStrand) return { strandId: directStrand.id, selectedNodeId: null };
    const row = indexes.hierarchyById.get(canonicalId);
    if (row && row.nodeId) return { strandId: OVERVIEW.strandId, selectedNodeId: row.nodeId };
    const ancestorTarget = findBreadcrumbTargetInAncestor(canonicalId);
    if (ancestorTarget) return ancestorTarget;

    if (currentStrand && currentStrand.canonicalId && currentStrand.canonicalId.startsWith(canonicalId + "_")) {
      const currentNode = getIntermediateOutcomeNode(currentStrand, canonicalId) || getNodeByLocalId(currentStrand, canonicalId);
      if (currentNode) return { strandId: currentStrand.id, selectedNodeId: currentNode.id };
    }

    const descendant = data.strands.filter(function (strand) {
      return strand.canonicalId && strand.canonicalId.startsWith(canonicalId + "_");
    }).sort(function (left, right) {
      return canonicalDepth(left.canonicalId) - canonicalDepth(right.canonicalId) ||
        left.canonicalId.localeCompare(right.canonicalId, "en-GB", { numeric: true });
    })[0] || null;
    if (!descendant) return null;
    const node = getIntermediateOutcomeNode(descendant, canonicalId) || getNodeByLocalId(descendant, canonicalId);
    return { strandId: descendant.id, selectedNodeId: node ? node.id : null };
  }

  /**
   * Builds breadcrumb labels, codes, current-state flags, and navigation
   * targets for a strand.
   *
   * @param {DashboardStrand} strand Strand whose path should be described.
   * @returns {Array<Breadcrumb>} Root-to-current breadcrumbs.
   */
  function getBreadcrumbs(strand) {
    const ids = strand.breadcrumbIds || canonicalBreadcrumbIds(strand.canonicalId);
    return ids.map(function (id, index) {
      return {
        id: id,
        code: breadcrumbCode(id),
        label: breadcrumbLabel(id, strand),
        current: index === ids.length - 1,
        target: index === ids.length - 1 ? null : resolveBreadcrumbTarget(id, strand),
      };
    });
  }

  /**
   * Finds immediate intermediate outcomes below a top-layer policy outcome.
   *
   * @param {DashboardNode} policyOutcomeNode Policy outcome node.
   * @returns {Array<HierarchyRow>} Ordered immediate intermediate outcomes.
   */
  function intermediateOutcomeRows(policyOutcomeNode) {
    const prefix = policyOutcomeNode.localId + "_IO";
    return (data.hierarchy || []).filter(function (row) {
      return row.id && row.id.startsWith(prefix) && canonicalDepth(row.id) === 2;
    }).sort(function (left, right) {
      return left.id.localeCompare(right.id, "en-GB", { numeric: true });
    });
  }

  /**
   * Formats the canonical hierarchy traversed by an intermediate-outcome
   * navigation destination.
   *
   * @param {DashboardNode} policyOutcomeNode Starting policy outcome.
   * @param {HierarchyRow} row Intermediate-outcome row.
   * @param {?DashboardStrand} targetStrand Resolved destination strand.
   * @returns {string} Human-readable hierarchy path.
   */
  function intermediateOutcomePath(policyOutcomeNode, row, targetStrand) {
    const parts = [OVERVIEW.canonicalId, nodeCode(policyOutcomeNode) || policyOutcomeNode.localId, row.id];
    if (targetStrand && targetStrand.canonicalId && targetStrand.canonicalId !== row.id) parts.push(targetStrand.canonicalId);
    return "Path: " + parts.join(" > ");
  }

  /**
   * Resolves an intermediate outcome to the nearest graph state that can
   * represent it, preferring its policy strand, direct strand, then descendant.
   *
   * @param {DashboardNode} policyOutcomeNode Starting policy outcome.
   * @param {HierarchyRow} row Intermediate-outcome row.
   * @returns {?IntermediateOutcomeTarget} Resolved graph destination.
   */
  function resolveIntermediateOutcomeTarget(policyOutcomeNode, row) {
    const policyStrand = indexes.strandsByCanonicalId.get(policyOutcomeNode.localId);
    if (policyStrand) {
      const node = getIntermediateOutcomeNode(policyStrand, row.id);
      if (node) return { strandId: policyStrand.id, selectedNodeId: node.id, selectedNodeType: node.type, detail: intermediateOutcomePath(policyOutcomeNode, row, null) };
    }
    const directStrand = indexes.strandsByCanonicalId.get(row.id);
    if (directStrand) {
      const node = getIntermediateOutcomeNode(directStrand, row.id);
      return { strandId: directStrand.id, selectedNodeId: node ? node.id : null, selectedNodeType: node ? node.type : null, detail: intermediateOutcomePath(policyOutcomeNode, row, directStrand) };
    }
    const descendant = data.strands.filter(function (strand) {
      return strand.canonicalId && strand.canonicalId.startsWith(row.id + "_");
    }).sort(function (left, right) {
      return canonicalDepth(left.canonicalId) - canonicalDepth(right.canonicalId) ||
        left.canonicalId.localeCompare(right.canonicalId, "en-GB", { numeric: true });
    })[0] || null;
    if (!descendant) return null;
    const node = getIntermediateOutcomeNode(descendant, row.id);
    return { strandId: descendant.id, selectedNodeId: node ? node.id : null, selectedNodeType: node ? node.type : null, detail: intermediateOutcomePath(policyOutcomeNode, row, descendant) };
  }

  /**
   * Collects identifiers of nodes whose element types are active.
   *
   * @param {DashboardStrand} strand Strand to filter.
   * @param {Set<string>} activeTypes Enabled element-type identifiers.
   * @returns {Set<string>} Visible node identifiers.
   */
  function getVisibleNodeIds(strand, activeTypes) {
    return new Set(strand.nodes.filter(function (node) { return activeTypes.has(node.type); }).map(function (node) { return node.id; }));
  }

  /**
   * Filters edges to relationships whose endpoints are both visible.
   *
   * @param {DashboardStrand} strand Strand containing the edges.
   * @param {Set<string>} visibleNodeIds Visible node identifiers.
   * @returns {Array<DashboardEdge>} Visible edges in strand order.
   */
  function getVisibleEdges(strand, visibleNodeIds) {
    return strand.edges.filter(function (edge) { return visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target); });
  }

  /**
   * Computes the complete upstream path and immediate downstream successors of
   * a selected node within the visible subgraph.
   *
   * @param {?string} selectedNodeId Selected node identifier.
   * @param {Set<string>} visibleNodeIds Visible node identifiers.
   * @param {Array<DashboardEdge>} visibleEdges Visible relationships.
   * @returns {SelectedContext} Node and edge sets used for highlighting.
   */
  function getSelectedContext(selectedNodeId, visibleNodeIds, visibleEdges) {
    /**
     * Creates the empty context used for absent or filtered selections.
     *
     * @returns {SelectedContext} Empty selection context.
     */
    const empty = function () {
      return { selectedId: null, pathNodeIds: new Set(), successorNodeIds: new Set(), connectedNodeIds: new Set(), pathEdgeIds: new Set(), successorEdgeIds: new Set(), connectedEdgeIds: new Set() };
    };
    if (!selectedNodeId || !visibleNodeIds.has(selectedNodeId)) return empty();

    const pathNodeIds = new Set([selectedNodeId]);
    const pathEdgeIds = new Set();
    const visited = new Set([selectedNodeId]);
    const pending = [selectedNodeId];
    while (pending.length) {
      const current = pending.pop();
      visibleEdges.forEach(function (edge) {
        if (edge.target !== current) return;
        pathEdgeIds.add(edge.id);
        pathNodeIds.add(edge.source);
        if (!visited.has(edge.source)) {
          visited.add(edge.source);
          pending.push(edge.source);
        }
      });
    }

    const successorNodeIds = new Set();
    const successorEdgeIds = new Set();
    visibleEdges.forEach(function (edge) {
      if (edge.source === selectedNodeId) {
        successorNodeIds.add(edge.target);
        successorEdgeIds.add(edge.id);
      }
    });
    const connectedNodeIds = new Set(pathNodeIds);
    successorNodeIds.forEach(function (id) { connectedNodeIds.add(id); });
    const connectedEdgeIds = new Set(pathEdgeIds);
    successorEdgeIds.forEach(function (id) { connectedEdgeIds.add(id); });
    return { selectedId: selectedNodeId, pathNodeIds: pathNodeIds, successorNodeIds: successorNodeIds, connectedNodeIds: connectedNodeIds, pathEdgeIds: pathEdgeIds, successorEdgeIds: successorEdgeIds, connectedEdgeIds: connectedEdgeIds };
  }

  /**
   * Resolves and spatially orders nodes belonging to a context identifier set.
   *
   * @param {DashboardStrand} strand Strand containing the nodes.
   * @param {Set<string>} nodeIds Node identifiers to resolve.
   * @param {string} [excludedNodeId] Node identifier to omit.
   * @returns {Array<DashboardNode>} Existing nodes in visual reading order.
   */
  function getContextNodes(strand, nodeIds, excludedNodeId) {
    return Array.from(nodeIds).filter(function (id) { return id !== excludedNodeId; })
      .map(function (id) { return getNode(strand, id); }).filter(Boolean)
      .sort(function (left, right) {
        return left.layout.x - right.layout.x || left.layout.y - right.layout.y ||
          left.localId.localeCompare(right.localId, "en-GB", { numeric: true });
      });
  }

  /**
   * Tests for a policy-outcome node displayed directly on the overview.
   *
   * @param {DashboardStrand} strand Active strand.
   * @param {?DashboardNode} node Selected node.
   * @returns {boolean} Whether intermediate-outcome navigation should replace graph context.
   */
  function isTopLayerPolicyOutcome(strand, node) {
    return Boolean(strand && strand.id === OVERVIEW.strandId && node && /^PO[0-9]+$/.test(node.localId));
  }

  return Object.freeze({
    data: data,
    getStrand: getStrand,
    hasStrand: function (id) { return indexes.strandsById.has(id); },
    getNode: getNode,
    getEdge: getEdge,
    resolveActionTarget: resolveActionTarget,
    getParentNode: getParentNode,
    getChildStrands: getChildStrands,
    getBreadcrumbs: getBreadcrumbs,
    intermediateOutcomeRows: intermediateOutcomeRows,
    resolveIntermediateOutcomeTarget: resolveIntermediateOutcomeTarget,
    getVisibleNodeIds: getVisibleNodeIds,
    getVisibleEdges: getVisibleEdges,
    getSelectedContext: getSelectedContext,
    getContextNodes: getContextNodes,
    isTopLayerPolicyOutcome: isTopLayerPolicyOutcome,
  });
}
