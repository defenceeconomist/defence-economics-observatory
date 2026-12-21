/**
 * @fileoverview Fetches dashboard CSV files and assembles their records into
 * the raw graph structure consumed by model normalization.
 */

/** @typedef {import("./types.js").CsvRows} CsvRows */
/** @typedef {import("./types.js").D3Api} D3Api */
/** @typedef {import("./types.js").RawDashboardData} RawDashboardData */
/** @typedef {import("./types.js").RawGraph} RawGraph */
/** @typedef {import("./types.js").RawHierarchy} RawHierarchy */

/**
 * Fetches and parses a CSV resource while retaining its header names.
 *
 * @param {string} url CSV resource URL.
 * @param {D3Api} d3 D3 API providing `csvParseRows`.
 * @returns {Promise<CsvRows>} Parsed object rows with a `columns` property.
 * @throws {Error} If the response is unsuccessful or contains no rows.
 */
export async function loadCsv(url, d3) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + " returned HTTP " + response.status);
  const table = d3.csvParseRows(await response.text());
  if (!table.length) throw new Error(url + " is empty");
  const columns = table[0];
  const rows = table.slice(1).map(function (values) {
    const row = {};
    columns.forEach(function (column, index) { row[column] = values[index] || ""; });
    return row;
  });
  rows.columns = columns;
  return rows;
}

/**
 * Converts published mapping records into nested chapters, outcomes, and
 * actions ordered by their numeric `order` field.
 *
 * @param {CsvRows} rows Mapping CSV records.
 * @returns {RawHierarchy} Nested published hierarchy.
 * @throws {Error} If the mapping contains no published chapters.
 */
export function hierarchyFromRows(rows) {
  /**
   * Sorts records in place by numeric source order.
   *
   * @template {Object<string, *> & {order: string}} T
   * @param {Array<T>} values Records to order.
   * @returns {Array<T>} The same sorted array.
   */
  const ordered = function (values) { return values.sort(function (a, b) { return +a.order - +b.order; }); };
  const chapters = ordered(rows.filter(function (row) { return row.record_type === "published_chapter"; })).map(function (chapter) {
    return { id: chapter.id, paragraph_id: chapter.paragraph_id, label: chapter.label, outcomes: ordered(rows.filter(function (row) { return row.record_type === "published_outcome" && row.parent_id === chapter.id; })).map(function (outcome) {
      return { id: outcome.id, paragraph_id: outcome.paragraph_id, label: outcome.label, strand_id: outcome.strand_id, actions: ordered(rows.filter(function (row) { return row.record_type === "published_action" && row.parent_id === outcome.id; })).map(function (action) {
        return { id: action.id, paragraph_id: action.paragraph_id, label: action.label, strand_id: action.strand_id, toc_node_id: action.toc_node_id };
      }) };
    }) };
  });
  if (!chapters.length) throw new Error("mapping.csv contains no chapters.");
  return { chapters: chapters };
}

/**
 * Joins graph metadata, hierarchy records, nodes, edges, and attribute rows
 * into the raw strand representation expected by model normalization.
 *
 * @param {RawGraph} graph Parsed graph metadata.
 * @param {CsvRows} nodeRows Node and strand records.
 * @param {CsvRows} edgeRows Relationship records.
 * @param {CsvRows} mappingRows Published hierarchy records.
 * @param {CsvRows} attributeRows Repeatable attribute values.
 * @param {D3Api} d3 D3 API providing record grouping.
 * @returns {RawDashboardData} Assembled raw dashboard data.
 * @throws {Error} If required CSV columns or strands are missing.
 */
export function dashboardDataFromRows(graph, nodeRows, edgeRows, mappingRows, attributeRows, d3) {
  const nodeColumns = ["id", "record_type", "order", "strand_id", "node_type", "source_record_id", "input_key", "input_role"];
  const edgeColumns = ["id", "source_id", "target_id", "order", "strand_id", "kind", "source_evidence", "evidence_basis", "source_record_ids"];
  if (!nodeRows.columns || nodeColumns.some(function (column) { return !nodeRows.columns.includes(column); })) throw new Error("nodes.csv is missing required columns.");
  if (!edgeRows.columns || edgeColumns.some(function (column) { return !edgeRows.columns.includes(column); })) throw new Error("edges.csv is missing required columns.");
  const byType = d3.group(nodeRows, function (row) { return row.record_type; });
  const attributes = d3.group(attributeRows, function (row) { return row.owner_type + "\u0000" + row.owner_id; });
  /**
   * Copies a source record and attaches its ordered repeatable attributes.
   *
   * @param {Object<string, *>} row Source record.
   * @param {'node'|'edge'|'strand'|string} ownerType Attribute owner category.
   * @returns {Object<string, *>} Enriched record without mutating the source.
   */
  function withAttributes(row, ownerType) {
    const value = Object.assign({}, row);
    if (ownerType === "node") value.type = row.node_type;
    (attributes.get(ownerType + "\u0000" + row.id) || []).sort(function (a, b) { return +a.position - +b.position; }).forEach(function (attribute) {
      if (!value[attribute.field]) value[attribute.field] = [];
      value[attribute.field].push(attribute.label || attribute.status ? { value: attribute.value, label: attribute.label, status: attribute.status } : attribute.value);
    });
    return value;
  }
  const nodes = d3.group(byType.get("node") || [], function (row) { return row.strand_id; });
  const edges = d3.group(edgeRows, function (row) { return row.strand_id; });
  const strands = (byType.get("strand") || []).slice().sort(function (a, b) { return +a.order - +b.order; }).map(function (row) {
    const strand = withAttributes(row, "strand");
    strand.nodes = (nodes.get(row.strand_id) || []).slice().sort(function (a, b) { return +a.order - +b.order; }).map(function (node) { return withAttributes(node, "node"); });
    strand.edges = (edges.get(row.strand_id) || []).slice().sort(function (a, b) { return +a.order - +b.order; }).map(function (edge) {
      const value = withAttributes(edge, "edge"); value.source = edge.source_id; value.target = edge.target_id; return value;
    });
    return strand;
  });
  if (!strands.length) throw new Error("The dashboard CSV contains no strands.");
  return {
    meta: Object.assign({}, graph.source, { element_types: graph.legend, counts: graph.counts, validation: graph.validation_summary }),
    hierarchy: hierarchyFromRows(mappingRows), strands: strands,
  };
}

/**
 * Converts a separately maintained chapter action-detail table pair into raw
 * strands. Keeping these records separate preserves the canonical 24-outcome
 * counts while allowing deeper, explicitly scoped layers.
 */
export function actionDetailStrandsFromRows(nodeRows, edgeRows, d3) {
  const byType = d3.group(nodeRows, function (row) { return row.record_type; });
  const nodes = d3.group(byType.get("node") || [], function (row) { return row.strand_id; });
  const edges = d3.group(edgeRows, function (row) { return row.strand_id; });
  return (byType.get("strand") || []).slice().sort(function (a, b) { return +a.order - +b.order; }).map(function (strand) {
    const actionId = strand.action_id;
    return Object.assign({}, strand, {
      strand_type: "action_detail",
      nodes: (nodes.get(strand.strand_id) || []).map(function (node) {
        return Object.assign({}, node, {
          type: node.node_type,
          source_record_id: node.source_record_id || (node.node_type === "impact" ? strand.outcome_id : actionId),
        });
      }),
      edges: (edges.get(strand.strand_id) || []).map(function (edge) {
        const inferred = edge.kind === "enabling_input" || edge.kind === "assumption";
        return Object.assign({}, edge, {
          source: edge.source_id,
          target: edge.target_id,
          evidence_basis: inferred ? "analytical_inference" : "source_explicit",
          analytical_rationale: inferred ? (edge.source_evidence || "Analytical enabling link: the named input is required to deliver this activity, but the strategy does not state the causal relationship explicitly.") : "",
          source_record_ids: edge.target_id.includes(":m") ? strand.outcome_id : actionId,
          action_id: actionId,
          paragraph_id: strand.paragraph_id,
        });
      }),
    });
  });
}

/**
 * Applies editable analytical outcome titles and summaries without changing
 * the published hierarchy or extracted source records.
 *
 * @param {RawDashboardData} rawData Assembled dashboard data.
 * @param {CsvRows} rows Editable outcome text rows.
 * @returns {RawDashboardData} The dashboard data with outcome display text applied.
 * @throws {Error} If the override table does not cover the published outcomes exactly once.
 */
export function applyOutcomeTextOverrides(rawData, rows) {
  const requiredColumns = ["outcome_id", "title", "summary"];
  if (!rows.columns || requiredColumns.some(function (column) { return !rows.columns.includes(column); })) {
    throw new Error("outcome_text.csv is missing required columns.");
  }
  const outcomeIds = new Set();
  (rawData.hierarchy.chapters || []).forEach(function (chapter) {
    (chapter.outcomes || []).forEach(function (outcome) { outcomeIds.add(outcome.id); });
  });
  const overrides = new Map();
  rows.forEach(function (row, index) {
    const label = "outcome_text.csv row " + (index + 2);
    if (!outcomeIds.has(row.outcome_id)) throw new Error(label + " references unknown outcome " + row.outcome_id);
    if (overrides.has(row.outcome_id)) throw new Error(label + " duplicates " + row.outcome_id);
    if (!row.title.trim() || !row.summary.trim()) throw new Error(label + " requires title and summary");
    overrides.set(row.outcome_id, row);
  });
  const missing = Array.from(outcomeIds).filter(function (id) { return !overrides.has(id); });
  if (missing.length) throw new Error("outcome_text.csv is missing " + missing.join(", "));

  rawData.strands = rawData.strands.map(function (strand) {
    if (strand.strand_type !== "outcome_summary") return strand;
    const override = overrides.get(strand.outcome_id);
    if (!override) return strand;
    return Object.assign({}, strand, {
      title: [strand.paragraph_id, override.title].filter(Boolean).join(" "),
      summary: override.summary,
      nodes: strand.nodes.map(function (node) {
        return node.node_type === "outcome" ? Object.assign({}, node, { label: override.title }) : node;
      }),
    });
  });
  return rawData;
}

/**
 * Attaches ordered page attributes to extracted source records.
 *
 * @param {CsvRows} extractedRows Extracted chapter, outcome, and action text.
 * @param {CsvRows} attributeRows Repeatable attributes including source pages.
 * @param {D3Api} d3 D3 API providing record grouping.
 * @returns {Map<string, Object<string, *>>} Enriched source records by ID.
 */
export function extractedRecordsFromRows(extractedRows, attributeRows, d3) {
  const attributes = d3.group(attributeRows.filter(function (row) {
    return row.owner_type === "extracted";
  }), function (row) { return row.owner_id; });
  return new Map(extractedRows.map(function (row) {
    const record = Object.assign({}, row);
    (attributes.get(row.id) || []).slice().sort(function (left, right) {
      return +left.position - +right.position;
    }).forEach(function (attribute) {
      if (!record[attribute.field]) record[attribute.field] = [];
      record[attribute.field].push(attribute.value);
    });
    return [record.id, record];
  }));
}
