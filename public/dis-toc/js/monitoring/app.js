/**
 * @fileoverview Monitoring report controller and views.
 *
 * Loads, indexes, validates, and renders the complete action-monitoring report.
 * Static configuration and generic browser helpers live in adjacent modules so
 * this file can focus on report-specific rules and presentation.
 */

import {
  ASSESSMENTS,
  DIRECTIONS,
  DIS_SOURCE_URL,
  EVIDENCE_STRENGTHS,
  IMPLEMENTATION_CHAPTERS,
  IMPLEMENTATION_COVERAGE,
  IMPLEMENTATION_STATUS_LABELS,
  LABELS,
  MEASURE_TYPES,
  ROADMAP_EVIDENCE_STRENGTHS,
  STAGES,
  SUMMARY_BASELINE_SERIES,
} from "./config.js";
import { loadMonitoringRows } from "./data.js";
import { createElement, formatDate, listFor } from "./dom.js";
import { focusActionDeepLink, initialiseTableOfContents } from "./navigation.js";

/** @typedef {import("./types.js").MonitoringState} MonitoringState */
/** @typedef {import("./types.js").MonitoringRows} MonitoringRows */
/** @typedef {import("./types.js").D3CsvApi} D3CsvApi */

/**
 * Creates one isolated monitoring-report application.
 *
 * Mutable source arrays and derived indexes are private to the returned
 * controller. Creating the application also resolves its required DOM contract.
 *
 * @returns {{initialise: (d3Api?: D3CsvApi) => Promise<void>}} Report controller.
 */
export function createMonitoringReport() {
  /** @type {MonitoringState} */
  const state = {
    chapters: [], outcomes: [], actions: [], strategyMeasures: [], roadmapMilestones: [], roadmapAssociations: [],
    proposedMilestones: [], proposedMeasures: [],
    milestones: [], measures: [], observations: [],
    roadmapEvidence: [], policyAnnouncements: [],
    implementationSeries: [], implementationObservations: [],
    chapterById: new Map(), outcomeById: new Map(), actionById: new Map(), roadmapById: new Map(), strategyMeasureById: new Map(),
    implementationSeriesById: new Map(), implementationSeriesByMeasure: new Map(), implementationObservationsBySeries: new Map(),
    announcementById: new Map(), announcementByUrl: new Map(), roadmapEvidenceByMilestone: new Map(),
    roadmapByAction: new Map(),
    proposedMilestonesByAction: new Map(), proposedMeasuresByAction: new Map(),
    milestonesByAction: new Map(), measuresByAction: new Map(), observationsByMeasure: new Map(),
  };

  /**
   * Resolves a required report element and fails with a useful markup error.
   *
   * @param {string} id Element identifier without `#`.
   * @returns {HTMLElement} Matching element.
   * @throws {Error} If the monitoring page omits the element.
   */
  function requiredElement(id) {
    const element = document.getElementById(id);
    if (!element) throw new Error("Monitoring report element #" + id + " was not found.");
    return element;
  }

  const elements = {
    status: requiredElement("monitoring-status"),
    list: requiredElement("monitoring-list"),
    toc: document.querySelector(".monitoring-toc"),
    implementationStatusSummary: requiredElement("implementation-status-summary"),
    implementationMeasuresSummary: requiredElement("implementation-measures-summary"),
    implementationMilestones: requiredElement("implementation-milestones"),
  };

  const node = createElement;

  function plainOutcome(label) { return String(label || "").replace(/^Outcome:\s*/, ""); }
  function paragraphCompare(a, b) {
    return a.paragraph_id.localeCompare(b.paragraph_id, "en-GB", { numeric: true });
  }

  function assertUnique(rows, label) {
    const seen = new Set();
    rows.forEach((row, index) => {
      if (!row.id) throw new Error(label + " row " + (index + 2) + " has no id");
      if (seen.has(row.id)) throw new Error(label + " contains duplicate id " + row.id);
      seen.add(row.id);
    });
  }

  function assertUniqueAssociations(rows) {
    const seen = new Set();
    rows.forEach((row, index) => {
      const key = row.milestone_id + "|" + row.action_id;
      if (!row.milestone_id || !row.action_id) throw new Error("Roadmap association row " + (index + 2) + " requires milestone_id and action_id");
      if (seen.has(key)) throw new Error("Roadmap associations contain duplicate pair " + key);
      seen.add(key);
    });
  }

  function assertUniqueRoadmapEvidence(rows) {
    const seen = new Set();
    rows.forEach((row, index) => {
      if (!row.milestone_id) throw new Error("Roadmap evidence row " + (index + 2) + " requires milestone_id");
      if (seen.has(row.milestone_id)) throw new Error("Roadmap evidence contains duplicate milestone " + row.milestone_id);
      seen.add(row.milestone_id);
    });
  }

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  }

  function validPositiveInteger(value) {
    return /^\d+$/.test(value) && Number(value) > 0;
  }

  function references(value) {
    return String(value || "").split(";").filter(Boolean);
  }

  function validateUrl(value, label) {
    if (!value) return;
    let url;
    try { url = new URL(value); } catch (_error) { throw new Error(label + " has an invalid source_url"); }
    if (!/^https?:$/.test(url.protocol)) throw new Error(label + " source_url must use HTTP or HTTPS");
  }

  /**
   * Enforces the public monitoring data contract before anything is rendered.
   *
   * Validation covers referential integrity, enum/date formats, expected
   * published-framework cardinalities, and review-state rules that prevent
   * intended delivery from being presented as observed delivery.
   *
   * @returns {void}
   * @throws {Error} On the first invalid or inconsistent record.
   */
  function validateData() {
    assertUnique(state.actions, "Actions");
    assertUnique(state.strategyMeasures, "Implementation measures");
    assertUnique(state.roadmapMilestones, "Implementation milestones");
    assertUniqueAssociations(state.roadmapAssociations);
    assertUnique(state.proposedMilestones, "Milestones");
    assertUnique(state.proposedMeasures, "Measures");
    assertUnique(state.milestones, "Milestones");
    assertUnique(state.measures, "Measures");
    assertUnique(state.observations, "Observations");
    assertUnique(state.policyAnnouncements, "Policy announcements");
    assertUnique(state.implementationSeries, "Implementation measure series");
    assertUnique(state.implementationObservations, "Implementation measure observations");
    assertUniqueRoadmapEvidence(state.roadmapEvidence);
    if (state.actions.length !== 77) throw new Error("Expected 77 published actions but found " + state.actions.length);
    if (state.strategyMeasures.length !== 20) throw new Error("Expected 20 published implementation measures but found " + state.strategyMeasures.length);
    if (state.roadmapMilestones.length !== 19) throw new Error("Expected 19 published implementation milestones but found " + state.roadmapMilestones.length);
    if (state.proposedMilestones.length !== 76) throw new Error("Expected 76 action-derived milestones but found " + state.proposedMilestones.length);
    if (state.proposedMeasures.length !== 84) throw new Error("Expected 84 action-derived measures but found " + state.proposedMeasures.length);

    state.actions.forEach(action => {
      if (!action.baseline_text) throw new Error(action.id + " has no extracted DIS baseline text");
      if (!state.outcomeById.has(action.outcome_id)) throw new Error(action.id + " has an unknown outcome_id");
    });
    state.strategyMeasures.forEach(row => {
      if (!state.chapterById.has(row.chapter_id)) throw new Error(row.id + " references unknown chapter " + row.chapter_id);
      if (!IMPLEMENTATION_CHAPTERS.has(row.chapter_id)) throw new Error(row.id + " has no implementation chapter for " + row.chapter_id);
      if (!validPositiveInteger(row.order)) throw new Error(row.id + " has an invalid order");
      if (!row.name) throw new Error(row.id + " requires a name");
      if (!validPositiveInteger(row.source_page)) throw new Error(row.id + " has an invalid source_page");
      validateUrl(row.source_url, row.id);
    });
    state.implementationSeries.forEach(row => {
      if (!state.strategyMeasureById.has(row.measure_id)) throw new Error(row.id + " references unknown implementation measure " + row.measure_id);
      if (!IMPLEMENTATION_COVERAGE.has(row.coverage_status)) throw new Error(row.id + " has an invalid coverage_status");
      if (!row.label || !row.definition) throw new Error(row.id + " requires label and definition");
    });
    state.implementationObservations.forEach(row => {
      const series = state.implementationSeriesById.get(row.series_id);
      if (!series) throw new Error(row.id + " references unknown implementation series " + row.series_id);
      if (!validDate(row.period_end) || (row.is_baseline !== "true" && row.is_baseline !== "false")) throw new Error(row.id + " has invalid baseline metadata");
      if (!Number.isFinite(Number(row.value)) || !series.unit) throw new Error(row.id + " requires a numeric value and series unit");
    });
    SUMMARY_BASELINE_SERIES.forEach((seriesIds, measureId) => {
      if (!seriesIds.length) throw new Error(measureId + " has no summary baseline series");
      seriesIds.forEach(seriesId => {
        const series = state.implementationSeriesById.get(seriesId);
        if (!series || series.measure_id !== measureId) throw new Error(measureId + " has an invalid summary baseline series");
        if (!summaryObservation(seriesId)) throw new Error(seriesId + " has no scalar observation for the monitoring summary");
      });
    });
    state.roadmapMilestones.forEach(row => {
      if (!/^20\d{2}$/.test(row.target_year)) throw new Error(row.id + " has an invalid target_year");
      if (!validPositiveInteger(row.order)) throw new Error(row.id + " has an invalid order");
      if (!row.title) throw new Error(row.id + " requires a title");
      if (!validPositiveInteger(row.source_page)) throw new Error(row.id + " has an invalid source_page");
      validateUrl(row.source_url, row.id);
    });
    state.roadmapAssociations.forEach((row, index) => {
      const label = "Roadmap association row " + (index + 2);
      if (!state.roadmapById.has(row.milestone_id)) throw new Error(label + " references unknown milestone " + row.milestone_id);
      if (!state.actionById.has(row.action_id)) throw new Error(label + " references unknown action " + row.action_id);
      if (!row.association_basis) throw new Error(label + " requires association_basis");
    });
    state.proposedMilestones.forEach(row => {
      const action = state.actionById.get(row.action_id);
      if (!action) throw new Error(row.id + " references unknown action " + row.action_id);
      if (!row.title || !row.description) throw new Error(row.id + " requires title and description");
      if (!EVIDENCE_STRENGTHS.has(row.evidence_strength)) throw new Error(row.id + " has an invalid evidence_strength");
      if (!row.evidence_excerpt || !action.baseline_text.includes(row.evidence_excerpt)) throw new Error(row.id + " evidence_excerpt is not present in its action baseline");
      if (row.evidence_strength === "implied" && !row.notes) throw new Error(row.id + " requires derivation notes for implied evidence");
      references(row.published_roadmap_ids).forEach(id => {
        if (!state.roadmapById.has(id)) throw new Error(row.id + " references unknown published roadmap milestone " + id);
      });
    });
    state.proposedMeasures.forEach(row => {
      const action = state.actionById.get(row.action_id);
      if (!action) throw new Error(row.id + " references unknown action " + row.action_id);
      if (!row.name || !row.description) throw new Error(row.id + " requires name and description");
      if (!MEASURE_TYPES.has(row.measure_type)) throw new Error(row.id + " has an invalid measure_type");
      if (row.measure_type === "quantitative" && !row.unit) throw new Error(row.id + " requires a unit for a quantitative measure");
      if (row.measure_type === "qualitative" && row.unit) throw new Error(row.id + " must leave unit blank for a qualitative measure");
      if (!DIRECTIONS.has(row.desired_direction)) throw new Error(row.id + " has an invalid desired_direction");
      if (!EVIDENCE_STRENGTHS.has(row.evidence_strength)) throw new Error(row.id + " has an invalid evidence_strength");
      if (!row.evidence_excerpt || !action.baseline_text.includes(row.evidence_excerpt)) throw new Error(row.id + " evidence_excerpt is not present in its action baseline");
      if (row.evidence_strength === "implied" && !row.notes) throw new Error(row.id + " requires derivation notes for implied evidence");
      if (row.evidence_strength === "implied" && row.target_value) throw new Error(row.id + " must not set a target_value for an implied measure");
      if (row.target_timing && !row.target_value) throw new Error(row.id + " must not set target_timing without target_value");
      references(row.published_measure_ids).forEach(id => {
        if (!state.strategyMeasureById.has(id)) throw new Error(row.id + " references unknown published implementation measure " + id);
      });
    });
    if (new Set(state.proposedMeasures.map(row => row.action_id)).size !== 77) throw new Error("Expected action-derived measures for all 77 actions");
    if (new Set(state.proposedMilestones.map(row => row.action_id)).size !== 76) throw new Error("Expected action-derived milestones for 76 actions");
    const proposedRows = state.proposedMilestones.concat(state.proposedMeasures);
    if (proposedRows.filter(row => row.evidence_strength === "explicit").length !== 75) throw new Error("Expected 75 explicit implied-framework items");
    if (proposedRows.filter(row => row.evidence_strength === "implied").length !== 85) throw new Error("Expected 85 analytically implied framework items");
    state.milestones.forEach(row => {
      if (!state.actionById.has(row.action_id)) throw new Error(row.id + " references unknown action " + row.action_id);
      if (!validDate(row.milestone_date)) throw new Error(row.id + " has an invalid milestone_date");
      if (!row.title || !row.summary) throw new Error(row.id + " requires title and summary");
      if (!STAGES.has(row.implementation_stage)) throw new Error(row.id + " has an invalid implementation_stage");
      validateUrl(row.source_url, row.id);
    });
    state.measures.forEach(row => {
      if (!state.actionById.has(row.action_id)) throw new Error(row.id + " references unknown action " + row.action_id);
      if (!row.name || !row.description) throw new Error(row.id + " requires name and description");
      if (!MEASURE_TYPES.has(row.measure_type)) throw new Error(row.id + " has an invalid measure_type");
      if (row.measure_type === "quantitative" && !row.unit) throw new Error(row.id + " requires a unit for a quantitative measure");
      if (row.measure_type === "qualitative" && row.unit) throw new Error(row.id + " must leave unit blank for a qualitative measure");
      if (row.desired_direction && !DIRECTIONS.has(row.desired_direction)) throw new Error(row.id + " has an invalid desired_direction");
      [["baseline", row.baseline_value, row.baseline_date], ["target", row.target_value, row.target_date]].forEach(pair => {
        if (Boolean(pair[1]) !== Boolean(pair[2])) throw new Error(row.id + " requires both " + pair[0] + "_value and " + pair[0] + "_date");
        if (pair[2] && !validDate(pair[2])) throw new Error(row.id + " has an invalid " + pair[0] + "_date");
      });
      validateUrl(row.source_url, row.id);
    });
    state.observations.forEach(row => {
      const measure = state.measures.find(item => item.id === row.measure_id);
      if (!measure) throw new Error(row.id + " references unknown measure " + row.measure_id);
      if (!validDate(row.observed_date)) throw new Error(row.id + " has an invalid observed_date");
      if (measure.measure_type === "quantitative" && (!row.value || !Number.isFinite(Number(row.value)))) throw new Error(row.id + " requires a numeric value for a quantitative measure");
      if (measure.measure_type === "qualitative" && !row.narrative) throw new Error(row.id + " requires narrative for a qualitative measure");
      if (measure.measure_type === "qualitative" && row.value) throw new Error(row.id + " must leave value blank for a qualitative measure");
      if (row.effect_assessment && !ASSESSMENTS.has(row.effect_assessment)) throw new Error(row.id + " has an invalid effect_assessment");
      validateUrl(row.source_url, row.id);
    });
    state.roadmapEvidence.forEach((row, index) => {
      const label = "Roadmap evidence row " + (index + 2);
      if (!state.roadmapById.has(row.milestone_id)) throw new Error(label + " references unknown milestone " + row.milestone_id);
      const announcement = state.announcementById.get(row.announcement_id);
      if (!announcement) throw new Error(label + " references unknown policy announcement " + row.announcement_id);
      if (announcement.review_state !== "approved") throw new Error(label + " references unapproved policy announcement " + row.announcement_id);
      if (!validDate(row.achieved_date)) throw new Error(label + " has an invalid achieved_date");
      if (!ROADMAP_EVIDENCE_STRENGTHS.has(row.evidence_strength)) throw new Error(label + " has an invalid evidence_strength");
      if (!row.assessment_note) throw new Error(label + " requires assessment_note");
    });
  }

  /**
   * Builds lookup and grouping indexes, then applies deterministic view order.
   * Must run after source arrays are populated and before validation/rendering.
   *
   * @returns {void}
   */
  function indexData() {
    state.chapters.forEach(row => state.chapterById.set(row.id, row));
    state.outcomes.forEach(row => state.outcomeById.set(row.id, row));
    state.actions.forEach(row => state.actionById.set(row.id, row));
    state.roadmapMilestones.forEach(row => state.roadmapById.set(row.id, row));
    state.strategyMeasures.forEach(row => state.strategyMeasureById.set(row.id, row));
    state.implementationSeries.forEach(row => {
      state.implementationSeriesById.set(row.id, row);
      if (!state.implementationSeriesByMeasure.has(row.measure_id)) state.implementationSeriesByMeasure.set(row.measure_id, []);
      state.implementationSeriesByMeasure.get(row.measure_id).push(row);
    });
    state.implementationObservations.forEach(row => {
      if (!state.implementationObservationsBySeries.has(row.series_id)) state.implementationObservationsBySeries.set(row.series_id, []);
      state.implementationObservationsBySeries.get(row.series_id).push(row);
    });
    state.policyAnnouncements.forEach(row => {
      state.announcementById.set(row.id, row);
      if (row.review_state === "approved" && row.url) state.announcementByUrl.set(row.url, row);
    });
    state.roadmapEvidence.forEach(row => state.roadmapEvidenceByMilestone.set(row.milestone_id, row));
    state.roadmapAssociations.forEach(row => {
      const milestone = state.roadmapById.get(row.milestone_id);
      if (!milestone || !state.actionById.has(row.action_id)) return;
      if (!state.roadmapByAction.has(row.action_id)) state.roadmapByAction.set(row.action_id, []);
      state.roadmapByAction.get(row.action_id).push({ milestone: milestone, association_basis: row.association_basis });
    });
    state.proposedMilestones.forEach(row => {
      if (!state.actionById.has(row.action_id)) return;
      if (!state.proposedMilestonesByAction.has(row.action_id)) state.proposedMilestonesByAction.set(row.action_id, []);
      state.proposedMilestonesByAction.get(row.action_id).push(row);
    });
    state.proposedMeasures.forEach(row => {
      if (!state.actionById.has(row.action_id)) return;
      if (!state.proposedMeasuresByAction.has(row.action_id)) state.proposedMeasuresByAction.set(row.action_id, []);
      state.proposedMeasuresByAction.get(row.action_id).push(row);
    });
    state.milestones.forEach(row => {
      if (!state.milestonesByAction.has(row.action_id)) state.milestonesByAction.set(row.action_id, []);
      state.milestonesByAction.get(row.action_id).push(row);
    });
    state.measures.forEach(row => {
      if (!state.measuresByAction.has(row.action_id)) state.measuresByAction.set(row.action_id, []);
      state.measuresByAction.get(row.action_id).push(row);
    });
    state.observations.forEach(row => {
      if (!state.observationsByMeasure.has(row.measure_id)) state.observationsByMeasure.set(row.measure_id, []);
      state.observationsByMeasure.get(row.measure_id).push(row);
    });
    state.milestonesByAction.forEach(rows => rows.sort((a, b) => a.milestone_date.localeCompare(b.milestone_date) || a.title.localeCompare(b.title)));
    state.roadmapByAction.forEach(rows => rows.sort((a, b) => a.milestone.target_year.localeCompare(b.milestone.target_year) || Number(a.milestone.order) - Number(b.milestone.order)));
    state.proposedMilestonesByAction.forEach(rows => rows.sort((a, b) => a.id.localeCompare(b.id, "en-GB", { numeric: true })));
    state.proposedMeasuresByAction.forEach(rows => rows.sort((a, b) => a.id.localeCompare(b.id, "en-GB", { numeric: true })));
    state.measuresByAction.forEach(rows => rows.sort((a, b) => a.name.localeCompare(b.name, "en-GB")));
    state.observationsByMeasure.forEach(rows => rows.sort((a, b) => a.observed_date.localeCompare(b.observed_date) || a.id.localeCompare(b.id)));
  }

  function sourceNode(row) {
    if (!row.source_url && !row.source_title) return null;
    if (!row.source_url) return node("span", "record-source", row.source_title);
    if (row.source_url === DIS_SOURCE_URL) return row.source_title ? node("span", "record-source", row.source_title) : null;
    const link = node("a", "record-source", row.source_title || "View source ↗");
    link.href = row.source_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function badge(value, prefix) {
    return node("span", "monitoring-badge " + prefix + "-" + value, LABELS[value] || value);
  }

  function policyTrackerHref(announcementId) {
    const encodedId = encodeURIComponent(announcementId);
    return "tracker.html?announcement=" + encodedId + "#" + encodedId;
  }

  function empty(message) { return node("div", "monitoring-empty", message); }

  function implementationStatus(measureId) {
    const statuses = (state.implementationSeriesByMeasure.get(measureId) || []).map(row => row.coverage_status);
    if (statuses.length && statuses.every(status => status === "available")) return "available";
    if (statuses.some(status => status === "available" || status === "partial")) return "partial";
    if (statuses.includes("proxy_only")) return "proxy_only";
    return "gap";
  }

  function formatImplementationValue(value, unit) {
    const number = Number(value);
    if (unit === "GBP million") {
      if (Math.abs(number) >= 1000) return "£" + (number / 1000).toLocaleString("en-GB", { maximumFractionDigits: 3 }) + "bn";
      return "£" + number.toLocaleString("en-GB") + "m";
    }
    if (unit === "percent") return number.toLocaleString("en-GB", { maximumFractionDigits: 1 }) + "%";
    if (unit === "count") return number.toLocaleString("en-GB");
    return number.toLocaleString("en-GB") + (unit ? " " + unit : "");
  }

  function summaryObservation(seriesId) {
    return (state.implementationObservationsBySeries.get(seriesId) || [])
      .filter(row => !row.dimension)
      .sort((a, b) => b.period_end.localeCompare(a.period_end) || b.published_date.localeCompare(a.published_date))[0] || null;
  }

  function renderImplementationMeasureSummary() {
    elements.implementationMeasuresSummary.replaceChildren();
    const statusOrder = ["available", "partial", "proxy_only", "gap"];
    const statusCounts = new Map(statusOrder.map(status => [status, 0]));
    state.strategyMeasures.forEach(measure => {
      const status = implementationStatus(measure.id);
      statusCounts.set(status, statusCounts.get(status) + 1);
    });
    elements.implementationStatusSummary.replaceChildren();
    statusOrder.forEach(status => {
      const summary = node("div", "implementation-status-summary-item status-" + status);
      summary.append(
        node("strong", "implementation-status-summary-count", statusCounts.get(status)),
        node("span", "implementation-status-summary-label", IMPLEMENTATION_STATUS_LABELS[status])
      );
      elements.implementationStatusSummary.appendChild(summary);
    });
    let currentChapterId = "";
    state.strategyMeasures.forEach(measure => {
      if (measure.chapter_id !== currentChapterId) {
        currentChapterId = measure.chapter_id;
        const chapter = state.chapterById.get(currentChapterId);
        const chapterNumber = chapter ? chapter.paragraph_id.split(".")[0] : currentChapterId.replace("chapter-", "");
        const chapterMeasures = state.strategyMeasures.filter(row => row.chapter_id === currentChapterId);
        const chapterRow = node("tr", "implementation-chapter-row");
        chapterRow.id = "implementation-" + currentChapterId;
        const chapterHeading = node("th", "implementation-chapter-heading");
        chapterHeading.colSpan = 3;
        chapterHeading.append(
          node("span", "implementation-chapter-title", "Chapter " + chapterNumber + " — " + (chapter ? chapter.label : currentChapterId)),
          node("span", "implementation-chapter-count", chapterMeasures.length + (chapterMeasures.length === 1 ? " measure" : " measures"))
        );
        chapterRow.appendChild(chapterHeading);
        elements.implementationMeasuresSummary.appendChild(chapterRow);
      }

      const row = node("tr", "implementation-indicator-row");
      const indicator = node("th", "implementation-indicator-name");
      indicator.scope = "row";
      indicator.dataset.label = "Measure";
      const link = node("a", "", measure.name);
      link.href = "implementation-measures.html#" + measure.id;
      indicator.appendChild(link);

      const statusValue = implementationStatus(measure.id);
      row.classList.add("measure-status-" + statusValue);
      const status = node("td", "implementation-indicator-status");
      status.dataset.label = "Data status";
      status.appendChild(node("span", "indicator-status status-" + statusValue, IMPLEMENTATION_STATUS_LABELS[statusValue]));

      const baselineCell = node("td", "implementation-indicator-baseline");
      baselineCell.dataset.label = "Latest reviewed value";
      const summaries = (SUMMARY_BASELINE_SERIES.get(measure.id) || []).map(seriesId => {
        const series = state.implementationSeriesById.get(seriesId);
        return { series: series, observation: series ? summaryObservation(series.id) : null };
      }).filter(item => item.series && item.observation);
      if (summaries.length) {
        summaries.forEach(item => {
          const baseline = node("div", "implementation-baseline-item");
          baseline.append(
            node("strong", "implementation-baseline-value", formatImplementationValue(item.observation.value, item.series.unit)),
            node("small", "implementation-baseline-label", item.series.label + " · " + item.observation.reference_period)
          );
          baselineCell.appendChild(baseline);
        });
      } else {
        baselineCell.append(node("strong", "implementation-baseline-value", "—"), node("small", "implementation-baseline-label", "No scalar summary"));
      }
      row.append(indicator, status, baselineCell);
      elements.implementationMeasuresSummary.appendChild(row);
    });
  }

  /** Renders the published roadmap and measures-of-success overview. */
  function renderImplementationOverview() {
    renderImplementationMeasureSummary();
    elements.implementationMilestones.replaceChildren();
    [...new Set(state.roadmapMilestones.map(row => row.target_year))].sort().forEach(year => {
      const yearMilestones = state.roadmapMilestones.filter(row => row.target_year === year);
      const evidenceCount = yearMilestones.filter(row => state.roadmapEvidenceByMilestone.has(row.id)).length;
      const group = node("section", "implementation-year");
      const yearHeader = node("header", "implementation-year-header");
      const yearLabel = node("div", "implementation-year-label");
      yearLabel.append(node("span", "implementation-year-kicker", "Target year"), node("h4", "", year));
      const countParts = [yearMilestones.length + (yearMilestones.length === 1 ? " commitment" : " commitments")];
      if (evidenceCount) countParts.push(evidenceCount + " with evidence");
      yearHeader.append(yearLabel, node("span", "implementation-year-count", countParts.join(" · ")));
      group.appendChild(yearHeader);
      const list = node("ul", "implementation-milestone-list");
      yearMilestones.forEach(row => {
        const evidence = state.roadmapEvidenceByMilestone.get(row.id);
        const item = node("li", "implementation-milestone " + (evidence ? "has-evidence" : "is-published-target"));
        item.id = row.id;
        const title = node("span", "implementation-milestone-title");
        if (evidence) {
          const titleLink = node("a", "implementation-milestone-title-link", row.title);
          titleLink.href = policyTrackerHref(evidence.announcement_id);
          titleLink.setAttribute("aria-label", row.title + ". View supporting announcement in the policy tracker.");
          title.appendChild(titleLink);
        } else {
          title.textContent = row.title;
        }
        item.appendChild(title);
        if (evidence) {
          const achievement = node("span", "roadmap-achievement");
          const formattedDate = formatDate(evidence.achieved_date);
          const link = node("a", "roadmap-achievement-link");
          const date = node("time", "roadmap-achieved-date", "Achieved " + formattedDate);
          date.dateTime = evidence.achieved_date;
          link.href = policyTrackerHref(evidence.announcement_id);
          const announcement = state.announcementById.get(evidence.announcement_id);
          link.title = "View evidence in the policy tracker" + (announcement ? ": " + announcement.title : "");
          link.setAttribute("aria-label", "Achieved " + formattedDate + ". View supporting evidence in the policy tracker.");
          link.appendChild(date);
          achievement.appendChild(link);
          item.appendChild(achievement);
        }
        if (row.notes) item.appendChild(node("span", "implementation-item-note", row.notes));
        list.appendChild(item);
      });
      group.appendChild(list);
      elements.implementationMilestones.appendChild(group);
    });
  }

  function milestoneCard(row) {
    const item = node("li", "milestone-card");
    const date = node("time", "milestone-date", formatDate(row.milestone_date));
    date.dateTime = row.milestone_date;
    const body = node("div", "milestone-body");
    body.append(badge(row.implementation_stage, "stage"), node("h5", "", row.title), node("p", "", row.summary));
    const link = sourceNode(row); if (link) body.appendChild(link);
    if (row.notes) body.appendChild(node("p", "record-notes", row.notes));
    item.append(date, body);
    return item;
  }

  function roadmapCommitmentCard(record) {
    const row = record.milestone;
    const item = node("li", "roadmap-card");
    item.appendChild(node("span", "roadmap-target-year", "Target " + row.target_year));
    const body = node("div", "roadmap-card-body");
    body.appendChild(node("h5", "", row.title));
    const link = sourceNode(row); if (link) body.appendChild(link);
    if (row.notes) body.appendChild(node("p", "record-notes", row.notes));
    item.appendChild(body);
    return item;
  }

  function roadmapCoverageBadge(records) {
    const years = [...new Set(records.map(record => record.milestone.target_year))].sort().join(", ");
    const label = records.length === 1 ? "Roadmap · " + years : records.length + " roadmap commitments · " + years;
    const tag = node("span", "coverage-badge roadmap-coverage", label);
    tag.setAttribute("aria-label", label + ". Published targets, not evidence of completion.");
    return tag;
  }

  function frameworkReferenceLinks(value, lookup, label, valueKey, baseHref) {
    const ids = references(value);
    if (!ids.length) return null;
    const wrap = node("div", "proposed-framework-links");
    wrap.appendChild(node("span", "", label + ": "));
    ids.forEach((id, index) => {
      if (index) wrap.appendChild(document.createTextNode(" · "));
      const record = lookup.get(id);
      const link = node("a", "", record[valueKey]);
      link.href = (baseHref || "") + "#" + id;
      wrap.appendChild(link);
    });
    return wrap;
  }

  function evidenceNode(row) {
    const quote = node("blockquote", "proposed-evidence");
    quote.append(node("span", "proposed-evidence-label", "Evidence from action text"), node("p", "", row.evidence_excerpt));
    return quote;
  }

  function proposedMilestoneCard(row) {
    const item = node("li", "proposed-card proposed-milestone-card");
    const topline = node("div", "proposed-card-topline");
    topline.appendChild(badge(row.evidence_strength, "evidence"));
    if (row.timing_text) topline.appendChild(node("span", "proposed-timing", "Timing · " + row.timing_text));
    item.append(topline, node("h6", "", row.title), node("p", "", row.description), evidenceNode(row));
    const links = frameworkReferenceLinks(row.published_roadmap_ids, state.roadmapById, "Related published roadmap", "title");
    if (links) item.appendChild(links);
    if (row.notes) item.appendChild(node("p", "record-notes", row.notes));
    return item;
  }

  function proposedMeasureCard(row) {
    const item = node("li", "proposed-card proposed-measure-card");
    item.append(badge(row.evidence_strength, "evidence"), node("h6", "", row.name), node("p", "", row.description));
    const meta = node("dl", "proposed-measure-meta");
    const target = row.target_value ? row.target_value + (row.target_timing ? " · " + row.target_timing : "") : "Not set";
    meta.append(
      metaItem("Type", LABELS[row.measure_type]),
      metaItem("Unit", row.unit || "Not set"),
      metaItem("Direction", LABELS[row.desired_direction]),
      metaItem("Target", target)
    );
    item.append(meta, evidenceNode(row));
    const links = frameworkReferenceLinks(row.published_measure_ids, state.strategyMeasureById, "Related published indicator", "name", "implementation-measures.html");
    if (links) item.appendChild(links);
    if (row.notes) item.appendChild(node("p", "record-notes", row.notes));
    return item;
  }

  function proposedFrameworkSection(action) {
    const section = node("section", "action-detail-section proposed-framework-section");
    section.append(
      node("h4", "action-detail-heading", "Implied monitoring framework"),
      node("p", "proposed-framework-context", "Items marked Explicit restate monitorable commitments in the action text; items marked Implied are analytical proxies. Neither is evidence that implementation has occurred.")
    );
    const grid = node("div", "proposed-framework-grid");
    const milestonePanel = node("section", "proposed-framework-panel");
    milestonePanel.appendChild(node("h5", "", "Baseline milestones"));
    const milestones = listFor(state.proposedMilestonesByAction, action.id);
    if (!milestones.length) milestonePanel.appendChild(empty("No discrete milestone is identified for this action."));
    else {
      const list = node("ul", "proposed-card-list");
      milestones.forEach(row => list.appendChild(proposedMilestoneCard(row)));
      milestonePanel.appendChild(list);
    }
    const measurePanel = node("section", "proposed-framework-panel");
    measurePanel.appendChild(node("h5", "", "Baseline measures"));
    const measures = listFor(state.proposedMeasuresByAction, action.id);
    const measureList = node("ul", "proposed-card-list");
    measures.forEach(row => measureList.appendChild(proposedMeasureCard(row)));
    measurePanel.appendChild(measureList);
    grid.append(milestonePanel, measurePanel);
    section.appendChild(grid);
    return section;
  }

  function compactProposedMilestone(row) {
    const item = node("li", "compact-proposed-item");
    const top = node("div", "compact-proposed-topline");
    top.appendChild(badge(row.evidence_strength, "evidence"));
    if (row.timing_text) top.appendChild(compactMetadata("Timing", row.timing_text));
    item.append(top, node("p", "compact-proposed-title", row.title));
    return item;
  }

  function compactMetadata(label, value) {
    const item = node("span", "compact-proposed-meta");
    item.append(node("strong", "", label), document.createTextNode(" · " + value));
    return item;
  }

  function compactProposedMeasure(row) {
    const item = node("li", "compact-proposed-item");
    item.appendChild(badge(row.evidence_strength, "evidence"));
    item.appendChild(node("p", "compact-proposed-title", row.name));
    const metadata = node("div", "compact-proposed-metadata");
    if (row.target_value) metadata.appendChild(compactMetadata("Target", row.target_value + (row.target_timing ? " · " + row.target_timing : "")));
    if (row.unit) metadata.appendChild(compactMetadata("Unit", row.unit));
    if (row.desired_direction) metadata.appendChild(compactMetadata("Direction", LABELS[row.desired_direction]));
    if (metadata.children.length) item.appendChild(metadata);
    return item;
  }

  function compactActualMilestone(row) {
    const item = node("li", "compact-actual-milestone");
    const top = node("div", "compact-actual-topline");
    const date = node("time", "compact-actual-date", formatDate(row.milestone_date));
    date.dateTime = row.milestone_date;
    top.append(date, badge(row.implementation_stage, "stage"));
    const title = node("p", "compact-actual-title");
    const announcement = state.announcementByUrl.get(row.source_url);
    if (announcement) {
      const link = node("a", "compact-actual-title-link", row.title);
      link.href = policyTrackerHref(announcement.id);
      link.title = "View announcement in the policy tracker: " + announcement.title;
      link.setAttribute("aria-label", row.title + ". View announcement in the policy tracker.");
      title.appendChild(link);
    } else {
      title.textContent = row.title;
    }
    item.append(top, title);
    if (row.summary) item.appendChild(node("p", "compact-actual-summary", row.summary));
    return item;
  }

  function compactActualMeasure(measure) {
    const item = node("li", "compact-actual-measure");
    item.appendChild(node("p", "compact-actual-title", measure.name));
    const observations = listFor(state.observationsByMeasure, measure.id);
    if (!observations.length) {
      item.appendChild(node("p", "compact-actual-status", "No observation recorded."));
      return item;
    }
    const latest = observations[observations.length - 1];
    const top = node("div", "compact-actual-topline");
    const date = node("time", "compact-actual-date", "Latest · " + formatDate(latest.observed_date));
    date.dateTime = latest.observed_date;
    top.appendChild(date);
    if (latest.effect_assessment) top.appendChild(badge(latest.effect_assessment, "assessment"));
    item.appendChild(top);
    if (latest.value) item.appendChild(node("p", "compact-actual-value", latest.value + (measure.unit ? " " + measure.unit : "")));
    if (latest.narrative) item.appendChild(node("p", "compact-actual-summary", latest.narrative));
    return item;
  }

  function metaItem(term, value) {
    const wrap = node("div", "");
    wrap.append(node("dt", "", term), node("dd", "", value || "Not set"));
    return wrap;
  }

  function observationCard(row, measure) {
    const item = node("li", "observation-card");
    const top = node("div", "observation-topline");
    const date = node("time", "milestone-date", formatDate(row.observed_date));
    date.dateTime = row.observed_date;
    top.appendChild(date);
    if (row.effect_assessment) top.appendChild(badge(row.effect_assessment, "assessment"));
    item.appendChild(top);
    if (row.value) item.appendChild(node("p", "observation-value", row.value + (measure.unit ? " " + measure.unit : "")));
    if (row.narrative) item.appendChild(node("p", "", row.narrative));
    const link = sourceNode(row); if (link) item.appendChild(link);
    if (row.notes) item.appendChild(node("p", "record-notes", row.notes));
    return item;
  }

  function measureCard(row) {
    const item = node("li", "measure-card");
    const body = node("div", "measure-body");
    body.append(badge(row.measure_type, "type"), node("h5", "", row.name), node("p", "", row.description));
    const meta = node("dl", "measure-meta");
    meta.append(
      metaItem("Unit", row.unit),
      metaItem("Direction", row.desired_direction ? LABELS[row.desired_direction] : "Not set"),
      metaItem("Baseline", row.baseline_value ? row.baseline_value + " · " + formatDate(row.baseline_date) : "Not set"),
      metaItem("Target", row.target_value ? row.target_value + " · " + formatDate(row.target_date) : "Not set")
    );
    body.appendChild(meta);
    const link = sourceNode(row); if (link) body.appendChild(link);
    if (row.notes) body.appendChild(node("p", "record-notes", row.notes));
    const observations = listFor(state.observationsByMeasure, row.id);
    body.appendChild(node("h6", "observation-heading", "Actual observations"));
    if (!observations.length) body.appendChild(empty("No actual observations have been recorded for this measure."));
    else {
      const list = node("ol", "observation-list");
      observations.forEach(observation => list.appendChild(observationCard(observation, row)));
      body.appendChild(list);
    }
    item.appendChild(body);
    return item;
  }

  function actionDetails(action) {
    const wrap = node("div", "action-detail");
    const baseline = node("section", "action-detail-section");
    const baselineText = node("p", "baseline-text", action.baseline_text);
    baselineText.tabIndex = 0;
    baselineText.setAttribute("role", "region");
    baselineText.setAttribute("aria-label", "Published DIS baseline for action " + action.paragraph_id);
    baseline.append(node("h4", "action-detail-heading", "Published DIS baseline"), baselineText);

    const roadmap = listFor(state.roadmapByAction, action.id);
    const roadmapSection = node("section", "action-detail-section roadmap-action-section");
    if (roadmap.length) {
      roadmapSection.append(
        node("h4", "action-detail-heading", "Published roadmap commitments"),
        node("p", "roadmap-context", "These target-year commitments are associated with this action in the published strategy. They are not evidence that delivery has occurred.")
      );
      const roadmapList = node("ul", "roadmap-commitment-list");
      roadmap.forEach(record => roadmapList.appendChild(roadmapCommitmentCard(record)));
      roadmapSection.appendChild(roadmapList);
    }

    const milestoneSection = node("section", "action-detail-section");
    milestoneSection.appendChild(node("h4", "action-detail-heading", "Actual milestones"));
    const milestones = listFor(state.milestonesByAction, action.id);
    if (!milestones.length) milestoneSection.appendChild(empty("No implementation milestones have been recorded for this action."));
    else {
      const list = node("ol", "monitoring-timeline");
      milestones.forEach(row => list.appendChild(milestoneCard(row)));
      milestoneSection.appendChild(list);
    }

    const measureSection = node("section", "action-detail-section");
    measureSection.appendChild(node("h4", "action-detail-heading", "Actual measures and observations"));
    const measures = listFor(state.measuresByAction, action.id);
    if (!measures.length) measureSection.appendChild(empty("No outcome measures have been defined for this action."));
    else {
      const list = node("ul", "measure-list");
      measures.forEach(row => list.appendChild(measureCard(row)));
      measureSection.appendChild(list);
    }
    wrap.appendChild(baseline);
    if (roadmap.length) wrap.appendChild(roadmapSection);
    wrap.append(proposedFrameworkSection(action), milestoneSection, measureSection);
    return wrap;
  }

  function actionCard(action) {
    const card = node("article", "monitoring-action-card");
    card.id = action.id;
    const actionCell = node("section", "action-grid-cell action-grid-action");
    actionCell.appendChild(node("span", "action-grid-cell-label", "Action"));
    const top = node("div", "action-cell-topline");
    top.appendChild(node("span", "action-reference", action.paragraph_id));
    const tocLink = node("a", "action-toc-button", "View ToC");
    tocLink.href = "dashboard.html?action=" + encodeURIComponent(action.id);
    tocLink.setAttribute("aria-label", "Open action " + action.paragraph_id + " in the Theory of Change dashboard");
    top.appendChild(tocLink);
    const title = node("h4", "action-label", action.label);
    const coverage = node("span", "action-coverage");
    const roadmap = listFor(state.roadmapByAction, action.id);
    const milestones = listFor(state.milestonesByAction, action.id);
    const measures = listFor(state.measuresByAction, action.id);
    const observationCount = measures.reduce((total, measure) => total + listFor(state.observationsByMeasure, measure.id).length, 0);
    if (roadmap.length) coverage.appendChild(roadmapCoverageBadge(roadmap));
    if (milestones.length) coverage.appendChild(node("span", "coverage-badge has-data", milestones.length + (milestones.length === 1 ? " actual milestone" : " actual milestones")));
    if (measures.length) coverage.appendChild(node("span", "coverage-badge has-data", measures.length + (measures.length === 1 ? " actual measure" : " actual measures")));
    if (observationCount) coverage.appendChild(node("span", "coverage-badge has-data", observationCount + (observationCount === 1 ? " observation" : " observations")));
    actionCell.append(top, title);
    if (coverage.children.length) actionCell.appendChild(coverage);

    const milestoneCell = node("section", "action-grid-cell action-grid-baseline-milestones");
    milestoneCell.appendChild(node("h5", "action-grid-cell-label", "Baseline milestones"));
    const proposedMilestones = listFor(state.proposedMilestonesByAction, action.id);
    if (!proposedMilestones.length) milestoneCell.appendChild(node("p", "compact-grid-empty", "No baseline milestone identified."));
    else {
      const list = node("ul", "compact-proposed-list");
      proposedMilestones.forEach(row => list.appendChild(compactProposedMilestone(row)));
      milestoneCell.appendChild(list);
    }

    const measureCell = node("section", "action-grid-cell action-grid-baseline-measures");
    measureCell.appendChild(node("h5", "action-grid-cell-label", "Baseline measures"));
    const proposedMeasures = listFor(state.proposedMeasuresByAction, action.id);
    const measureList = node("ul", "compact-proposed-list");
    proposedMeasures.forEach(row => measureList.appendChild(compactProposedMeasure(row)));
    measureCell.appendChild(measureList);

    const actualMilestoneCell = node("section", "action-grid-cell action-grid-actual-milestones");
    actualMilestoneCell.appendChild(node("h5", "action-grid-cell-label", "Actual milestones"));
    if (!milestones.length) actualMilestoneCell.appendChild(node("p", "compact-grid-empty", "No actual milestones recorded."));
    else {
      const actualMilestoneList = node("ul", "compact-actual-list");
      milestones.forEach(row => actualMilestoneList.appendChild(compactActualMilestone(row)));
      actualMilestoneCell.appendChild(actualMilestoneList);
    }

    const actualMeasureCell = node("section", "action-grid-cell action-grid-actual-measures");
    actualMeasureCell.appendChild(node("h5", "action-grid-cell-label", "Actual measures"));
    if (!measures.length) actualMeasureCell.appendChild(node("p", "compact-grid-empty", "No actual measure defined."));
    else {
      const actualMeasureList = node("ul", "compact-actual-list");
      measures.forEach(measure => actualMeasureList.appendChild(compactActualMeasure(measure)));
      actualMeasureCell.appendChild(actualMeasureList);
    }

    const more = node("details", "action-more");
    const moreSummary = node("summary", "", "More information");
    moreSummary.setAttribute("aria-label", "More information for action " + action.paragraph_id);
    more.append(moreSummary, actionDetails(action));
    card.append(actionCell, milestoneCell, measureCell, actualMilestoneCell, actualMeasureCell, more);
    return card;
  }

  /** Renders the chapter/outcome/action monitoring grid and coverage summary. */
  function render() {
    const actions = state.actions;
    elements.list.replaceChildren();
    const milestoneActions = actions.filter(action => listFor(state.milestonesByAction, action.id).length).length;
    const measureActions = actions.filter(action => listFor(state.measuresByAction, action.id).length).length;
    const observationActions = actions.filter(action => listFor(state.measuresByAction, action.id).some(measure => listFor(state.observationsByMeasure, measure.id).length)).length;
    elements.status.textContent = actions.length + " actions · " + milestoneActions + " with actual milestones · " + measureActions + " with actual measures · " + observationActions + " with observations";
    state.chapters.forEach(chapter => {
      const chapterActions = actions.filter(action => action.chapter_id === chapter.id);
      if (!chapterActions.length) return;
      const chapterSection = node("section", "monitoring-chapter");
      chapterSection.setAttribute("aria-labelledby", "heading-" + chapter.id);
      const heading = node("h2", "monitoring-chapter-heading", chapter.paragraph_id.split(".")[0] + " — " + chapter.label);
      heading.id = "heading-" + chapter.id;
      const grid = node("div", "monitoring-action-grid");
      const gridHeader = node("div", "action-grid-header");
      gridHeader.setAttribute("aria-hidden", "true");
      gridHeader.append(node("span", "", "Action"), node("span", "", "Baseline milestones"), node("span", "", "Baseline measures"), node("span", "", "Actual milestones"), node("span", "", "Actual measures"));
      grid.appendChild(gridHeader);
      state.outcomes.filter(outcome => outcome.chapter_id === chapter.id).forEach(outcome => {
        const outcomeActions = chapterActions.filter(action => action.outcome_id === outcome.id);
        if (!outcomeActions.length) return;
        const outcomeSection = node("section", "monitoring-outcome");
        outcomeSection.setAttribute("aria-labelledby", "heading-" + outcome.id);
        const outcomeHeading = node("h3", "monitoring-outcome-heading", outcome.paragraph_id + " — " + plainOutcome(outcome.label));
        outcomeHeading.id = "heading-" + outcome.id;
        outcomeSection.appendChild(outcomeHeading);
        outcomeActions.forEach(action => outcomeSection.appendChild(actionCard(action)));
        grid.appendChild(outcomeSection);
      });
      chapterSection.append(heading, grid);
      elements.list.appendChild(chapterSection);
    });
  }

  /**
   * Normalizes loaded datasets into the report's source arrays.
   *
   * @param {MonitoringRows} rows Loaded CSV datasets keyed by purpose.
   * @returns {void}
   */
  function populateState(rows) {
    const baselineById = new Map(rows.extracted.filter(row => row.record_type === "published_action").map(row => [row.id, row.text]));
    const decode = row => ({
      id: row.id, label: row.label, paragraph_id: row.paragraph_id, chapter_id: row.chapter_id || "", outcome_id: row.outcome_id || "",
    });
    state.chapters = rows.mapping.filter(row => row.record_type === "published_chapter").map(decode).sort(paragraphCompare);
    state.outcomes = rows.mapping.filter(row => row.record_type === "published_outcome").map(decode).sort(paragraphCompare);
    state.actions = rows.mapping.filter(row => row.record_type === "published_action").map(row => Object.assign(decode(row), { baseline_text: baselineById.get(row.id) || "" })).sort(paragraphCompare);
    state.strategyMeasures = rows.implementationMeasures.sort((a, b) => a.chapter_id.localeCompare(b.chapter_id, "en-GB", { numeric: true }) || Number(a.order) - Number(b.order));
    state.roadmapMilestones = rows.implementationMilestones.sort((a, b) => a.target_year.localeCompare(b.target_year) || Number(a.order) - Number(b.order));
    state.roadmapAssociations = rows.implementationMilestoneActions;
    state.proposedMilestones = rows.proposedMilestones;
    state.proposedMeasures = rows.proposedMeasures;
    state.milestones = rows.milestones;
    state.measures = rows.measures;
    state.observations = rows.observations;
    state.roadmapEvidence = rows.roadmapEvidence;
    state.policyAnnouncements = rows.policyAnnouncements;
    state.implementationSeries = rows.implementationMeasureSeries;
    state.implementationObservations = rows.implementationMeasureObservations;
  }

  /**
   * Loads, validates, and renders the monitoring report.
   *
   * Data and validation failures are contained within the report status area so
   * the surrounding navigation remains usable.
   *
   * @param {D3CsvApi} [d3Api=window.d3] Injectable CSV parser for tests.
   * @returns {Promise<void>} Resolves after the first render or handled error.
   */
  async function initialiseMonitoringReport(d3Api = window.d3) {
    try {
      if (!d3Api || typeof d3Api.csvParseRows !== "function") throw new Error("The D3 CSV parser is unavailable.");
      const rows = await loadMonitoringRows(d3Api);
      populateState(rows);
      indexData();
      validateData();
      renderImplementationOverview();
      render();
      focusActionDeepLink(state.actionById);
      initialiseTableOfContents(elements.toc);
    } catch (error) {
      console.error(error);
      elements.status.textContent = "Could not load the action monitoring data. " + error.message;
      elements.status.classList.add("is-error");
      elements.list.replaceChildren(node("div", "monitoring-page-empty", "The monitoring page is unavailable because its data could not be validated."));
    }
  }

  return Object.freeze({ initialise: initialiseMonitoringReport });
}
