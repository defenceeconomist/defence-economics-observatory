/**
 * @fileoverview Shared JSDoc contracts for monitoring-report modules.
 *
 * CSV records remain string-keyed objects because the repository publishes the
 * source tables directly. The state contract documents the distinction between
 * source arrays and the indexes derived from them at runtime.
 */

/** @typedef {Record<string, string>} CsvRow */

/**
 * @typedef {Object} D3CsvApi
 * @property {(text: string) => Array<Array<string>>} csvParseRows CSV parser.
 */

/**
 * @typedef {Object} MonitoringRows
 * @property {Array<CsvRow>} mapping
 * @property {Array<CsvRow>} extracted
 * @property {Array<CsvRow>} implementationMeasures
 * @property {Array<CsvRow>} implementationMilestones
 * @property {Array<CsvRow>} implementationMilestoneActions
 * @property {Array<CsvRow>} proposedMilestones
 * @property {Array<CsvRow>} proposedMeasures
 * @property {Array<CsvRow>} milestones
 * @property {Array<CsvRow>} measures
 * @property {Array<CsvRow>} observations
 * @property {Array<CsvRow>} roadmapEvidence
 * @property {Array<CsvRow>} policyAnnouncements
 * @property {Array<CsvRow>} implementationMeasureSeries
 * @property {Array<CsvRow>} implementationMeasureObservations
 */

/**
 * @typedef {Object} MonitoringState
 * @property {Array<CsvRow>} chapters Published hierarchy chapters.
 * @property {Array<CsvRow>} outcomes Published hierarchy outcomes.
 * @property {Array<CsvRow>} actions Published actions with `baseline_text`.
 * @property {Array<CsvRow>} strategyMeasures Published measures of success.
 * @property {Array<CsvRow>} roadmapMilestones Published roadmap commitments.
 * @property {Array<CsvRow>} roadmapAssociations Commitment/action joins.
 * @property {Array<CsvRow>} proposedMilestones Review-only action-derived milestones.
 * @property {Array<CsvRow>} proposedMeasures Review-only action-derived measures.
 * @property {Array<CsvRow>} milestones Reviewed implementation events.
 * @property {Array<CsvRow>} measures Reviewed action outcome measures.
 * @property {Array<CsvRow>} observations Reviewed measure observations.
 * @property {Array<CsvRow>} roadmapEvidence Reviewed delivery evidence.
 * @property {Array<CsvRow>} policyAnnouncements Policy-tracker source records.
 * @property {Array<CsvRow>} implementationSeries Indicator evidence series.
 * @property {Array<CsvRow>} implementationObservations Indicator observations.
 * @property {Map<string, CsvRow>} chapterById
 * @property {Map<string, CsvRow>} outcomeById
 * @property {Map<string, CsvRow>} actionById
 * @property {Map<string, CsvRow>} roadmapById
 * @property {Map<string, CsvRow>} strategyMeasureById
 * @property {Map<string, CsvRow>} implementationSeriesById
 * @property {Map<string, Array<CsvRow>>} implementationSeriesByMeasure
 * @property {Map<string, Array<CsvRow>>} implementationObservationsBySeries
 * @property {Map<string, CsvRow>} announcementById
 * @property {Map<string, CsvRow>} announcementByUrl
 * @property {Map<string, CsvRow>} roadmapEvidenceByMilestone
 * @property {Map<string, Array<Object>>} roadmapByAction
 * @property {Map<string, Array<CsvRow>>} proposedMilestonesByAction
 * @property {Map<string, Array<CsvRow>>} proposedMeasuresByAction
 * @property {Map<string, Array<CsvRow>>} milestonesByAction
 * @property {Map<string, Array<CsvRow>>} measuresByAction
 * @property {Map<string, Array<CsvRow>>} observationsByMeasure
 */

export {};
