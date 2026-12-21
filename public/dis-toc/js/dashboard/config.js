/**
 * @fileoverview Immutable URLs, interaction settings, identifiers, layout
 * measurements, touch gesture thresholds, and built-in legend entries used
 * throughout the dashboard.
 */

/**
 * Relative URLs for every dashboard data source.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const DATA_URLS = Object.freeze({
  nodes: "data/non-editable/nodes.csv",
  edges: "data/non-editable/edges.csv",
  chapter3ActionNodes: "data/editable/chapter3_action_nodes.csv",
  chapter3ActionEdges: "data/editable/chapter3_action_edges.csv",
  chapter4ActionNodes: "data/editable/chapter4_action_nodes.csv",
  chapter4ActionEdges: "data/editable/chapter4_action_edges.csv",
  chapter5ActionNodes: "data/editable/chapter5_action_nodes.csv",
  chapter5ActionEdges: "data/editable/chapter5_action_edges.csv",
  chapter6ActionNodes: "data/editable/chapter6_action_nodes.csv",
  chapter6ActionEdges: "data/editable/chapter6_action_edges.csv",
  chapter7ActionNodes: "data/editable/chapter7_action_nodes.csv",
  chapter7ActionEdges: "data/editable/chapter7_action_edges.csv",
  chapter8ActionNodes: "data/editable/chapter8_action_nodes.csv",
  chapter8ActionEdges: "data/editable/chapter8_action_edges.csv",
  outcomeText: "data/editable/outcome_text.csv",
  mapping: "data/non-editable/mapping.csv",
  attributes: "data/non-editable/attributes.csv",
  extracted: "data/non-editable/extracted.csv",
  graph: "data/non-editable/graph.json",
});

/**
 * Persistent preference used to suppress the introductory help dialog.
 * `maxAge` is measured in seconds.
 *
 * @type {Readonly<{name: string, maxAge: number}>}
 */
export const HELP_COOKIE = Object.freeze({
  name: "dis_dashboard_help_hidden",
  maxAge: 60 * 60 * 24 * 365,
});

/**
 * Graph viewport and interaction settings. Padding and line height are pixels
 * or SVG user units; click and double-tap delays are milliseconds; scales are
 * unitless.
 *
 * @type {Readonly<{fitPadding: number, minScale: number, maxScale: number, lineHeight: number, clickDelay: number, doubleTapDelay: number, doubleTapDistance: number, tapMoveTolerance: number}>}
 */
export const VIEW_CONFIG = Object.freeze({
  fitPadding: 36,
  minScale: 0.08,
  maxScale: 6,
  lineHeight: 12,
  clickDelay: 350,
  doubleTapDelay: 450,
  doubleTapDistance: 28,
  tapMoveTolerance: 12,
});

/**
 * Stable identifiers for the synthetic whole-strategy overview state.
 *
 * @type {Readonly<{strandId: string, canonicalId: string, nodePrefix: string}>}
 */
export const OVERVIEW = Object.freeze({
  strandId: "dis",
  canonicalId: "DIS",
  nodePrefix: "dis:",
});

/**
 * Column positions, row spacing, and margins for hierarchy strands, expressed
 * in SVG user units.
 *
 * @type {Readonly<{childX: number, middleX: number, parentX: number, rowHeight: number, marginY: number}>}
 */
export const HIERARCHY_LAYOUT = Object.freeze({
  childX: 230,
  middleX: 650,
  parentX: 1070,
  rowHeight: 104,
  marginY: 82,
});

/**
 * Row and column measurements for outcome theory-of-change strands, expressed in SVG
 * user units.
 *
 * @type {Readonly<{rows: Object<string, Readonly<{y: number, width: number}>>, marginX: number, columnGap: number, assumptionRowGap: number}>}
 */
export const ACTION_LAYOUT = Object.freeze({
  rows: Object.freeze({
    impact: Object.freeze({ y: 92, width: 245 }),
    outcome: Object.freeze({ y: 230, width: 245 }),
    output: Object.freeze({ y: 368, width: 270 }),
    activity: Object.freeze({ y: 506, width: 290 }),
    input: Object.freeze({ y: 644, width: 230 }),
    assumption: Object.freeze({ y: 798, width: 220 }),
  }),
  marginX: 150,
  columnGap: 330,
  assumptionRowGap: 112,
});

/**
 * Built-in element types required by the generated overview, chapter, and
 * outcome strands.
 *
 * @type {ReadonlyArray<import("./types.js").ElementType>}
 */
export const OVERVIEW_TYPES = Object.freeze([
  Object.freeze({
    id: "strategy",
    label: "Strategy",
    description: "Overall Defence Industrial Strategy 2025.",
    color: "#e9edf5",
    stroke: "#323e48",
  }),
  Object.freeze({
    id: "chapter",
    label: "Chapter",
    description: "Action chapter from the Defence Industrial Strategy 2025.",
    color: "#ffe3b3",
    stroke: "#a66500",
  }),
  Object.freeze({
    id: "policy-outcome",
    label: "Outcome",
    description: "Outcome described in the strategy action section.",
    color: "#cfe8ff",
    stroke: "#2f5d8a",
  }),
  Object.freeze({
    id: "action",
    label: "Level 3 — Action",
    description: "Level 3 named strategy action with its own theory-of-change strand.",
    color: "#d8f0d2",
    stroke: "#5b7f1a",
  }),
]);
