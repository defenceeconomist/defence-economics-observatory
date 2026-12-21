(function () {
  "use strict";
  const COMMITMENTS_URL = "data/non-editable/dip_commitments.csv";
  const DIP_MAPPINGS_URL = "data/editable/dip_mappings.csv";
  const DIS_MAPPING_URL = "data/non-editable/mapping.csv";
  const state = { commitments: [], chapters: new Map(), outcomes: new Map(), actions: new Map(), expanded: new Set(), selected: null };
  const el = {
    search: document.getElementById("dip-search"), theme: document.getElementById("dip-theme"), chapter: document.getElementById("dip-chapter"),
    mapping: document.getElementById("dip-mapping"), strength: document.getElementById("dip-strength"), funding: document.getElementById("dip-funding"),
    timeframe: document.getElementById("dip-timeframe"), clear: document.getElementById("dip-clear"), status: document.getElementById("dip-status"),
    body: document.getElementById("dip-matrix-body"), detail: document.getElementById("dip-detail")
  };

  async function loadCsv(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(url + " returned HTTP " + response.status);
    const rows = d3.csvParseRows(await response.text());
    if (rows.length < 2) throw new Error(url + " contains no records");
    return rows.slice(1).map(function (values) { const row = {}; rows[0].forEach(function (key, index) { row[key] = values[index] || ""; }); return row; });
  }
  function list(value) { return value.split("|").map(function (part) { return part.trim(); }).filter(Boolean); }
  function text(tag, className, value) { const node = document.createElement(tag); if (className) node.className = className; node.textContent = value; return node; }
  function option(select, value, label) { const node = text("option", "", label); node.value = value; select.appendChild(node); }
  function plainLabel(value) { return value.replace(/^Outcome:\s*/, ""); }
  function amountLabel(row) { return row.amount_gbp_m === "" ? "Unquantified" : "£" + Number(row.amount_gbp_m).toLocaleString("en-GB") + "m"; }
  function compareParagraphs(a, b) { return a.paragraph_id.localeCompare(b.paragraph_id, "en-GB", { numeric: true }); }

  function joinCommitments(commitments, mappings) {
    const facts = new Map(); const joinedMappings = new Map(); const errors = [];
    commitments.forEach(function (row, index) {
      if (!row.id || facts.has(row.id)) errors.push("commitment row " + (index + 2) + ": missing or duplicate id");
      else facts.set(row.id, row);
    });
    mappings.forEach(function (row, index) {
      const where = "mapping row " + (index + 2);
      if (!row.commitment_id || joinedMappings.has(row.commitment_id)) errors.push(where + ": missing or duplicate commitment_id");
      else if (!facts.has(row.commitment_id)) errors.push(where + ": unknown commitment " + row.commitment_id);
      else joinedMappings.set(row.commitment_id, row);
    });
    commitments.forEach(function (row) {
      if (!joinedMappings.has(row.id)) errors.push(row.id + ": commitment has no editable mapping");
    });
    if (errors.length) throw new Error("DIP join failed: " + errors.join("; "));
    return commitments.map(function (row) { return Object.assign({}, row, joinedMappings.get(row.id) || {}); });
  }

  function validate(commitments) {
    const errors = []; const ids = new Set();
    commitments.forEach(function (row, index) {
      const where = "row " + (index + 2);
      if (!row.id || ids.has(row.id)) errors.push(where + ": missing or duplicate id"); ids.add(row.id);
      if (!/^(direct|supporting)$/.test(row.mapping_strength)) errors.push(where + ": invalid mapping_strength");
      if (!row.mapping_rationale) errors.push(where + ": mapping_rationale is required");
      if (!/^\d+$/.test(row.source_page) || Number(row.source_page) < 1 || Number(row.source_page) > 81) errors.push(where + ": invalid source_page");
      if (row.amount_gbp_m !== "" && (!/^\d+(\.\d+)?$/.test(row.amount_gbp_m) || Number(row.amount_gbp_m) < 0)) errors.push(where + ": invalid amount_gbp_m");
      if (row.review_state !== "approved") return;
      const outcomes = list(row.outcome_ids); const actions = list(row.action_ids);
      if (!outcomes.length && !actions.length) errors.push(where + ": no DIS mapping");
      outcomes.forEach(function (id) { if (!state.outcomes.has(id)) errors.push(where + ": unknown outcome " + id); });
      actions.forEach(function (id) {
        const action = state.actions.get(id);
        if (!action) errors.push(where + ": unknown action " + id);
        else if (outcomes.length && !outcomes.includes(action.outcome_id)) errors.push(where + ": action " + id + " does not belong to a stated outcome");
      });
    });
    if (errors.length) throw new Error("DIP data validation failed: " + errors.join("; "));
  }

  function mappedOutcomes(row) {
    const result = new Set(row.outcome_ids);
    row.action_ids.forEach(function (id) { const action = state.actions.get(id); if (action) result.add(action.outcome_id); });
    return result;
  }
  function matches(row) {
    const outcomeIds = mappedOutcomes(row); const actionRows = row.action_ids.map(function (id) { return state.actions.get(id); }).filter(Boolean);
    const outcomeRows = Array.from(outcomeIds).map(function (id) { return state.outcomes.get(id); }).filter(Boolean);
    const chapterIds = new Set(outcomeRows.map(function (outcome) { return outcome.chapter_id; }));
    const haystack = [row.title, row.summary, row.theme, row.mapping_rationale, row.timeframe]
      .concat(outcomeRows.map(function (item) { return item.label; }), actionRows.map(function (item) { return item.label; })).join(" ").toLowerCase();
    const query = el.search.value.trim().toLowerCase();
    const mapping = el.mapping.value;
    return (!query || haystack.includes(query)) && (!el.theme.value || row.theme === el.theme.value) && (!el.chapter.value || chapterIds.has(el.chapter.value)) &&
      (!mapping || outcomeIds.has(mapping) || row.action_ids.includes(mapping)) && (!el.strength.value || row.mapping_strength === el.strength.value) &&
      (!el.funding.value || (el.funding.value === "quantified") === (row.amount_gbp_m !== "")) && (!el.timeframe.value || row.timeframe === el.timeframe.value);
  }
  function commitmentsFor(id, rows) { return rows.filter(function (row) { return mappedOutcomes(row).has(id) || row.action_ids.includes(id); }); }
  function outcomeOnlyCommitments(outcomeId, rows) {
    return rows.filter(function (row) {
      if (!mappedOutcomes(row).has(outcomeId)) return false;
      return !row.action_ids.some(function (actionId) { const action = state.actions.get(actionId); return action && action.outcome_id === outcomeId; });
    });
  }

  function commitmentButton(row) {
    const button = document.createElement("button"); button.type = "button"; button.className = "dip-commitment dip-" + row.mapping_strength;
    button.setAttribute("aria-label", row.title + ", " + row.mapping_strength + " mapping, " + amountLabel(row));
    button.append(text("strong", "", row.title), text("span", "", amountLabel(row) + " · p. " + row.source_page));
    button.addEventListener("click", function () { selectCommitment(row); }); return button;
  }
  function mappingCell(id, rows) {
    const td = document.createElement("td"); const matches = commitmentsFor(id, rows);
    if (!matches.length) td.appendChild(text("span", "dip-unmapped", "No mapped commitment in this view"));
    else { const wrap = document.createElement("div"); wrap.className = "dip-commitments"; matches.forEach(function (row) { wrap.appendChild(commitmentButton(row)); }); td.appendChild(wrap); }
    return td;
  }
  function render() {
    const rows = state.commitments.filter(matches); el.body.replaceChildren();
    const visibleOutcomes = new Set(); const visibleActions = new Set();
    rows.forEach(function (row) { mappedOutcomes(row).forEach(function (id) { visibleOutcomes.add(id); }); row.action_ids.forEach(function (id) { visibleActions.add(id); }); });
    el.status.textContent = rows.length + " of " + state.commitments.length + " reviewed commitments shown · " + visibleOutcomes.size + " of " + state.outcomes.size + " outcomes covered · " + visibleActions.size + " of " + state.actions.size + " actions directly mapped";
    Array.from(state.chapters.values()).sort(compareParagraphs).forEach(function (chapter) {
      const chapterRow = document.createElement("tr"); chapterRow.className = "dip-chapter-row";
      const heading = text("th", "", chapter.paragraph_id.split(".")[0] + " — " + chapter.label); heading.scope = "rowgroup"; heading.colSpan = 2; chapterRow.appendChild(heading); el.body.appendChild(chapterRow);
      Array.from(state.outcomes.values()).filter(function (outcome) { return outcome.chapter_id === chapter.id; }).sort(compareParagraphs).forEach(function (outcome) {
        const tr = document.createElement("tr"); tr.className = "dip-outcome-row"; const th = document.createElement("th"); th.scope = "row";
        const actions = Array.from(state.actions.values()).filter(function (action) { return action.outcome_id === outcome.id; }).sort(compareParagraphs);
        const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "dip-expand"; toggle.setAttribute("aria-expanded", String(state.expanded.has(outcome.id)));
        toggle.append(text("span", "dip-chevron", state.expanded.has(outcome.id) ? "−" : "+"), text("span", "", outcome.paragraph_id + " " + plainLabel(outcome.label)));
        toggle.addEventListener("click", function () { state.expanded.has(outcome.id) ? state.expanded.delete(outcome.id) : state.expanded.add(outcome.id); render(); });
        th.appendChild(toggle);
        if (state.expanded.has(outcome.id)) {
          const expandedCell = document.createElement("td"); expandedCell.appendChild(text("span", "dip-expanded-note", "Commitments are shown against actions below.")); tr.append(th, expandedCell);
        } else tr.append(th, mappingCell(outcome.id, rows));
        el.body.appendChild(tr);
        if (state.expanded.has(outcome.id)) {
          actions.forEach(function (action) {
            const actionRow = document.createElement("tr"); actionRow.className = "dip-action-row"; const actionHeading = text("th", "", action.paragraph_id + " " + action.label); actionHeading.scope = "row";
            actionRow.append(actionHeading, mappingCell(action.id, rows)); el.body.appendChild(actionRow);
          });
          const outcomeOnly = outcomeOnlyCommitments(outcome.id, rows);
          if (outcomeOnly.length) {
            const unmappedRow = document.createElement("tr"); unmappedRow.className = "dip-action-row dip-no-action-row";
            const unmappedHeading = text("th", "", "Not mapped to an action"); unmappedHeading.scope = "row";
            const unmappedCell = document.createElement("td"); const wrap = document.createElement("div"); wrap.className = "dip-commitments";
            outcomeOnly.forEach(function (row) { wrap.appendChild(commitmentButton(row)); }); unmappedCell.appendChild(wrap);
            unmappedRow.append(unmappedHeading, unmappedCell); el.body.appendChild(unmappedRow);
          }
        }
      });
    });
  }
  function selectCommitment(row) {
    state.selected = row; el.detail.replaceChildren(); const header = document.createElement("div"); header.className = "dip-detail-header";
    header.append(text("span", "dip-strength dip-" + row.mapping_strength, row.mapping_strength === "direct" ? "Direct mapping" : "Supporting mapping"), text("h2", "", row.title));
    const facts = document.createElement("dl"); facts.className = "dip-facts";
    [["Theme", row.theme], ["Amount", amountLabel(row)], ["Amount basis", row.amount_basis], ["Timeframe", row.timeframe], ["DIP source", "Page " + row.source_page]].forEach(function (pair) { facts.append(text("dt", "", pair[0]), text("dd", "", pair[1])); });
    const mappings = document.createElement("ul"); mappings.className = "dip-detail-mappings";
    row.outcome_ids.forEach(function (id) { const item = state.outcomes.get(id); const li = document.createElement("li"); const link = text("a", "", item.paragraph_id + " " + plainLabel(item.label)); link.href = "dashboard.html?outcome=" + encodeURIComponent(id); li.appendChild(link); mappings.appendChild(li); });
    row.action_ids.forEach(function (id) { const item = state.actions.get(id); const li = document.createElement("li"); const link = text("a", "", item.paragraph_id + " " + item.label); link.href = "dashboard.html?action=" + encodeURIComponent(id); li.appendChild(link); mappings.appendChild(li); });
    const source = text("a", "govuk-link", "Open the Defence Investment Plan on GOV.UK ↗"); source.href = row.source_url; source.target = "_blank"; source.rel = "noopener noreferrer";
    el.detail.append(header, text("p", "dip-detail-summary", row.summary), facts, text("h3", "", "Mapping rationale"), text("p", "", row.mapping_rationale), text("h3", "", "DIS links"), mappings, source);
    el.detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function populate() {
    const unique = function (field) { return Array.from(new Set(state.commitments.map(function (row) { return row[field]; }))).sort(function (a, b) { return a.localeCompare(b, "en-GB", { numeric: true }); }); };
    unique("theme").forEach(function (value) { option(el.theme, value, value); }); unique("timeframe").forEach(function (value) { option(el.timeframe, value, value); });
    Array.from(state.chapters.values()).sort(compareParagraphs).forEach(function (row) { option(el.chapter, row.id, row.paragraph_id.split(".")[0] + " — " + row.label); });
    Array.from(state.outcomes.values()).sort(compareParagraphs).forEach(function (row) { option(el.mapping, row.id, row.paragraph_id + " — " + plainLabel(row.label)); });
    Array.from(state.actions.values()).sort(compareParagraphs).forEach(function (row) { option(el.mapping, row.id, "↳ " + row.paragraph_id + " — " + row.label); });
  }
  async function initialise() {
    try {
      const loaded = await Promise.all([loadCsv(COMMITMENTS_URL), loadCsv(DIP_MAPPINGS_URL), loadCsv(DIS_MAPPING_URL)]); const mapping = loaded[2];
      const decode = function (row) { return { id: row.id, label: row.label, paragraph_id: row.paragraph_id, chapter_id: row.chapter_id, outcome_id: row.outcome_id }; };
      mapping.filter(function (row) { return row.record_type === "published_chapter"; }).map(decode).forEach(function (row) { state.chapters.set(row.id, row); });
      mapping.filter(function (row) { return row.record_type === "published_outcome"; }).map(decode).forEach(function (row) { state.outcomes.set(row.id, row); });
      mapping.filter(function (row) { return row.record_type === "published_action"; }).map(decode).forEach(function (row) { state.actions.set(row.id, row); });
      const commitments = joinCommitments(loaded[0], loaded[1]);
      validate(commitments);
      state.commitments = commitments.filter(function (row) { return row.review_state === "approved"; }).map(function (row) { return Object.assign({}, row, { outcome_ids: list(row.outcome_ids), action_ids: list(row.action_ids) }); });
      populate(); render();
      [el.search, el.theme, el.chapter, el.mapping, el.strength, el.funding, el.timeframe].forEach(function (node) { node.addEventListener(node === el.search ? "input" : "change", render); });
      el.clear.addEventListener("click", function () { [el.search, el.theme, el.chapter, el.mapping, el.strength, el.funding, el.timeframe].forEach(function (node) { node.value = ""; }); render(); el.search.focus(); });
    } catch (error) { console.error(error); el.status.textContent = "Could not load the DIP tracker: " + error.message; el.status.classList.add("is-error"); el.body.replaceChildren(); }
  }
  initialise();
})();
