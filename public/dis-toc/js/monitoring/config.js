/**
 * @fileoverview Immutable configuration for the monitoring report.
 *
 * Dataset names are keyed so callers never depend on object insertion order or
 * numeric positions in a Promise result. Sets mirror the public CSV enums and
 * are consumed by validation in the report controller.
 */

export const DATA_URLS = Object.freeze({
  mapping: "data/non-editable/mapping.csv",
  extracted: "data/non-editable/extracted.csv",
  implementationMeasures: "data/non-editable/implementation_measures.csv",
  implementationMilestones: "data/non-editable/implementation_milestones.csv",
  implementationMilestoneActions: "data/editable/implementation_milestone_actions.csv",
  proposedMilestones: "data/non-editable/action_implied_milestones.csv",
  proposedMeasures: "data/non-editable/action_implied_measures.csv",
  milestones: "data/editable/monitoring_milestones.csv",
  measures: "data/editable/monitoring_measures.csv",
  observations: "data/editable/monitoring_observations.csv",
  roadmapEvidence: "data/editable/implementation_milestone_evidence.csv",
  policyAnnouncements: "data/editable/policy_announcements.csv",
  implementationMeasureSeries: "data/editable/implementation_measure_series.csv",
  implementationMeasureObservations: "data/editable/implementation_measure_observations.csv",
});

export const STAGES = new Set(["started", "in_delivery", "completed", "changed"]);
export const MEASURE_TYPES = new Set(["quantitative", "qualitative"]);
export const DIRECTIONS = new Set(["increase", "decrease", "maintain", "contextual"]);
export const ASSESSMENTS = new Set(["improving", "no_change", "worsening", "mixed", "not_assessed"]);
export const EVIDENCE_STRENGTHS = new Set(["explicit", "implied"]);
export const ROADMAP_EVIDENCE_STRENGTHS = new Set(["explicit", "strong_inference"]);
export const IMPLEMENTATION_COVERAGE = new Set(["available", "partial", "proxy_only", "gap"]);
export const IMPLEMENTATION_CHAPTERS = new Set([
  "chapter-3", "chapter-4", "chapter-5", "chapter-6", "chapter-7", "chapter-8",
]);

export const DIS_SOURCE_URL = "https://assets.publishing.service.gov.uk/media/68bea3fc223d92d088f01d69/Defence_Industrial_Strategy_2025_-_Making_Defence_an_Engine_for_Growth.pdf";

/**
 * Explicitly selected scalar series used by the overview table. Absence means
 * the measure deliberately has no single-number summary, not a value of zero.
 */
export const SUMMARY_BASELINE_SERIES = new Map([
  ["dis-measure-growth-01", ["series-mod-rd-share", "series-private-defence-rd"]],
  ["dis-measure-growth-02", ["series-regional-south-share"]],
  ["dis-measure-growth-04", ["series-defence-vc-dasa"]],
  ["dis-measure-business-01", ["series-uk-industry-spend"]],
  ["dis-measure-business-02", ["series-sme-spend"]],
  ["dis-measure-business-03", ["series-export-orders"]],
  ["dis-measure-innovation-02", ["series-dasa-smes-supported"]],
  ["dis-measure-resilience-01", ["series-ads-turnover-outlook"]],
]);

export const IMPLEMENTATION_STATUS_LABELS = Object.freeze({
  available: "Available",
  partial: "Partial",
  proxy_only: "Proxy only",
  gap: "Data gap",
});

export const LABELS = Object.freeze({
  started: "Started", in_delivery: "In delivery", completed: "Completed", changed: "Changed",
  quantitative: "Quantitative", qualitative: "Qualitative", increase: "Increase", decrease: "Decrease",
  maintain: "Maintain", contextual: "Contextual", improving: "Improving", no_change: "No change",
  worsening: "Worsening", mixed: "Mixed", not_assessed: "Not assessed",
  explicit: "Explicit", implied: "Implied",
});
