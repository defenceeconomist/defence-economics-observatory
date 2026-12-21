(function () {
  "use strict";

  const URLS = {
    mapping: "data/non-editable/mapping.csv",
    measures: "data/non-editable/implementation_measures.csv",
    sources: "data/editable/implementation_measure_sources.csv",
    series: "data/editable/implementation_measure_series.csv",
    observations: "data/editable/implementation_measure_observations.csv",
  };
  const BASELINE_CUTOFF = "2025-09-08";
  const SOURCE_KINDS = new Set(["accredited_official_statistics", "official_statistics", "official_publication", "industry_report"]);
  const FREQUENCIES = new Set(["monthly", "semiannual", "annual", "irregular", "one_off", "discontinued", "not_established"]);
  const ROLES = new Set(["direct", "partial", "proxy", "context"]);
  const COVERAGE = new Set(["available", "partial", "proxy_only", "gap"]);
  const STATUS_LABELS = { available: "Available", partial: "Partial", proxy_only: "Proxy only", gap: "Data gap" };
  const ROLE_LABELS = { direct: "Direct", partial: "Partial", proxy: "Proxy", context: "Context" };
  const SOURCE_KIND_LABELS = {
    accredited_official_statistics: "Accredited official statistics",
    official_statistics: "Official statistics",
    official_publication: "Official publication",
    industry_report: "Industry report",
  };
  const FREQUENCY_LABELS = {
    monthly: "Monthly", semiannual: "Roughly six-monthly", annual: "Annual", irregular: "Irregular",
    one_off: "One-off", discontinued: "Discontinued", not_established: "Not established",
  };
  const PRIORITIES = new Map([
    ["chapter-3", "Make Defence an engine for growth"],
    ["chapter-4", "Back UK-based businesses"],
    ["chapter-5", "Ensure the UK is at the leading edge of defence innovation"],
    ["chapter-6", "Have a more resilient UK industrial base"],
    ["chapter-7", "Transform procurement and acquisition systems"],
    ["chapter-8", "Forge new partnerships with international allies and industry"],
  ]);
  const REGION_ORDER = [
    "East of England", "East Midlands", "London", "North East", "North West", "South East",
    "South West", "West Midlands", "Yorkshire and The Humber", "Northern Ireland", "Scotland", "Wales",
  ];

  const state = {
    chapters: [], measures: [], sources: [], series: [], observations: [],
    sourceById: new Map(), seriesById: new Map(), seriesByMeasure: new Map(), observationsBySeries: new Map(),
  };
  const elements = {
    status: document.getElementById("measures-status"),
    summary: document.getElementById("coverage-summary"),
    list: document.getElementById("measures-list"),
    toc: document.querySelector(".measures-toc"),
  };

  async function loadCsv(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(url + " returned HTTP " + response.status);
    const table = d3.csvParseRows(await response.text());
    if (!table.length) throw new Error(url + " is empty");
    const columns = table[0];
    return table.slice(1).filter(row => row.some(value => value.trim())).map(values => {
      const row = {};
      columns.forEach((column, index) => { row[column] = values[index] || ""; });
      return row;
    });
  }

  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  }

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  }

  function validateUrl(value, label) {
    if (!value) return;
    let url;
    try { url = new URL(value); } catch (_error) { throw new Error(label + " has an invalid URL"); }
    if (!/^https?:$/.test(url.protocol)) throw new Error(label + " URL must use HTTP or HTTPS");
  }

  function assertUnique(rows, label) {
    const seen = new Set();
    rows.forEach((row, index) => {
      if (!row.id) throw new Error(label + " row " + (index + 2) + " has no id");
      if (seen.has(row.id)) throw new Error(label + " contains duplicate id " + row.id);
      seen.add(row.id);
    });
  }

  function validateData() {
    assertUnique(state.measures, "Implementation measures");
    assertUnique(state.sources, "Implementation measure sources");
    assertUnique(state.series, "Implementation measure series");
    assertUnique(state.observations, "Implementation measure observations");
    if (state.measures.length !== 20) throw new Error("Expected 20 implementation measures but found " + state.measures.length);

    const measureIds = new Set(state.measures.map(row => row.id));
    state.sources.forEach(row => {
      if (!row.title || !row.publisher) throw new Error(row.id + " requires title and publisher");
      validateUrl(row.url, row.id);
      if (!SOURCE_KINDS.has(row.source_kind)) throw new Error(row.id + " has invalid source_kind");
      if (!FREQUENCIES.has(row.update_frequency)) throw new Error(row.id + " has invalid update_frequency");
      if (!validDate(row.last_checked)) throw new Error(row.id + " has invalid last_checked");
    });
    state.series.forEach(row => {
      if (!measureIds.has(row.measure_id)) throw new Error(row.id + " references unknown measure " + row.measure_id);
      if (row.source_id && !state.sourceById.has(row.source_id)) throw new Error(row.id + " references unknown source " + row.source_id);
      if (!row.label || !row.definition) throw new Error(row.id + " requires label and definition");
      if (!ROLES.has(row.evidence_role)) throw new Error(row.id + " has invalid evidence_role");
      if (!COVERAGE.has(row.coverage_status)) throw new Error(row.id + " has invalid coverage_status");
      if (row.coverage_status === "gap" && !row.gap_reason) throw new Error(row.id + " must explain its data gap");
    });
    state.measures.forEach(row => {
      if (!(state.seriesByMeasure.get(row.id) || []).length) throw new Error(row.id + " has no coverage record");
    });

    const seenObservationKeys = new Set();
    state.observations.forEach(row => {
      const series = state.seriesById.get(row.series_id);
      if (!series) throw new Error(row.id + " references unknown series " + row.series_id);
      if (!row.reference_period || !validDate(row.period_end) || !validDate(row.published_date)) throw new Error(row.id + " has invalid period or publication metadata");
      if (!Number.isFinite(Number(row.value))) throw new Error(row.id + " must contain a numeric value");
      if (!series.unit) throw new Error(series.id + " requires a unit because it has observations");
      if (row.is_baseline !== "true" && row.is_baseline !== "false") throw new Error(row.id + " has invalid is_baseline");
      if (row.is_baseline === "true" && row.period_end > BASELINE_CUTOFF) throw new Error(row.id + " ends after the baseline cutoff");
      validateUrl(row.source_url, row.id);
      const key = [row.series_id, row.period_end, row.dimension].join("|");
      if (seenObservationKeys.has(key)) throw new Error("Duplicate observation key " + key);
      seenObservationKeys.add(key);
    });

    state.series.forEach(series => {
      const rows = state.observationsBySeries.get(series.id) || [];
      if (!rows.length || series.evidence_role === "context") return;
      const byDimension = new Map();
      rows.forEach(row => {
        const key = row.dimension || "";
        if (!byDimension.has(key)) byDimension.set(key, []);
        byDimension.get(key).push(row);
      });
      byDimension.forEach((dimensionRows, dimension) => {
        const eligible = dimensionRows.filter(row => row.period_end <= BASELINE_CUTOFF).sort((a, b) => b.period_end.localeCompare(a.period_end));
        if (!eligible.length) return;
        const baselines = dimensionRows.filter(row => row.is_baseline === "true");
        const label = series.id + (dimension ? " " + dimension : "");
        if (baselines.length !== 1) throw new Error(label + " requires exactly one launch baseline");
        if (baselines[0].id !== eligible[0].id) throw new Error(label + " launch baseline is not the latest pre-launch period");
      });
    });

    const regional = state.observations.filter(row => row.series_id === "series-regional-spend");
    const regionalPeriods = new Map();
    regional.forEach(row => {
      const key = row.reference_period + "|" + row.period_end;
      if (!regionalPeriods.has(key)) regionalPeriods.set(key, []);
      regionalPeriods.get(key).push(row);
    });
    if (!regionalPeriods.size) throw new Error("Regional expenditure requires at least one complete period");
    regionalPeriods.forEach((rows, key) => {
      const dimensions = new Set(rows.map(row => row.dimension));
      if (rows.length !== REGION_ORDER.length || REGION_ORDER.some(region => !dimensions.has(region))) {
        throw new Error("Regional expenditure period " + key + " must contain all 12 regions exactly once");
      }
      if (new Set(rows.map(row => row.is_baseline)).size !== 1) throw new Error("Regional expenditure period " + key + " mixes baseline flags");
    });
  }

  function indexData() {
    state.sources.forEach(row => state.sourceById.set(row.id, row));
    state.series.forEach(row => {
      state.seriesById.set(row.id, row);
      if (!state.seriesByMeasure.has(row.measure_id)) state.seriesByMeasure.set(row.measure_id, []);
      state.seriesByMeasure.get(row.measure_id).push(row);
    });
    state.observations.forEach(row => {
      if (!state.observationsBySeries.has(row.series_id)) state.observationsBySeries.set(row.series_id, []);
      state.observationsBySeries.get(row.series_id).push(row);
    });
  }

  function overallStatus(rows) {
    const statuses = rows.map(row => row.coverage_status);
    if (statuses.every(status => status === "available")) return "available";
    if (statuses.some(status => status === "available" || status === "partial")) return "partial";
    if (statuses.some(status => status === "proxy_only")) return "proxy_only";
    return "gap";
  }

  function formatValue(value, unit) {
    const number = Number(value);
    if (unit === "GBP million") {
      if (Math.abs(number) >= 1000) return "£" + (number / 1000).toLocaleString("en-GB", { maximumFractionDigits: 3 }) + "bn";
      return "£" + number.toLocaleString("en-GB") + "m";
    }
    if (unit === "percent") return number.toLocaleString("en-GB", { maximumFractionDigits: 1 }) + "%";
    if (unit === "count") return number.toLocaleString("en-GB");
    if (unit === "years") return number.toLocaleString("en-GB") + (number === 1 ? " year" : " years");
    return number.toLocaleString("en-GB") + (unit ? " " + unit : "");
  }

  function valueBox(label, observation, unit, emptyText) {
    const box = node("div", "measure-value" + (observation ? "" : " is-empty"));
    box.appendChild(node("span", "measure-value-label", label));
    box.appendChild(node("strong", "", observation ? formatValue(observation.value, unit) : emptyText));
    if (observation) {
      const meta = node("small");
      meta.appendChild(document.createTextNode(observation.reference_period));
      if (observation.source_url) {
        meta.appendChild(document.createTextNode(" · "));
        const link = node("a", "", "View release");
        link.href = observation.source_url; link.target = "_blank"; link.rel = "noopener noreferrer";
        meta.appendChild(link);
      }
      box.appendChild(meta);
    }
    return box;
  }

  function renderRegionalTable(series, observations) {
    const periods = new Map();
    observations.forEach(row => {
      if (!periods.has(row.period_end)) periods.set(row.period_end, []);
      periods.get(row.period_end).push(row);
    });
    const ordered = Array.from(periods.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const baselineEntry = ordered.find(entry => entry[1][0].is_baseline === "true");
    const later = ordered.filter(entry => entry[0] > baselineEntry[0]);
    const previous = ordered.filter(entry => entry[0] < baselineEntry[0]);
    const comparisonEntry = later[later.length - 1] || previous[previous.length - 1];
    const baseline = new Map(baselineEntry[1].map(row => [row.dimension, row]));
    const comparison = comparisonEntry ? new Map(comparisonEntry[1].map(row => [row.dimension, row])) : null;
    const baselinePeriod = baselineEntry[1][0].reference_period;
    const comparisonPeriod = comparisonEntry && comparisonEntry[1][0].reference_period;
    const comparisonIsLater = comparisonEntry && comparisonEntry[0] > baselineEntry[0];
    const wrap = node("div", "regional-table-wrap");
    const table = node("table", "regional-table");
    const caption = node("caption", "", series.definition);
    const thead = node("thead");
    const headRow = node("tr");
    const columns = comparisonIsLater
      ? [["Launch baseline · " + baselinePeriod, baseline], ["Latest reviewed · " + comparisonPeriod, comparison]]
      : [[comparison ? "Previous period · " + comparisonPeriod : "Previous period", comparison], ["Launch baseline · " + baselinePeriod, baseline]];
    ["Region"].concat(columns.map(item => item[0])).forEach((label, index) => {
      const th = node("th", "", label);
      th.scope = "col";
      if (index === 0) th.className = "region-name";
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    const tbody = node("tbody");
    REGION_ORDER.forEach(region => {
      const row = node("tr");
      const name = node("th", "", region); name.scope = "row";
      row.appendChild(name);
      columns.forEach(item => row.appendChild(node("td", "", item[1] ? formatValue(item[1].get(region).value, series.unit) : "Not available")));
      tbody.appendChild(row);
    });
    table.append(caption, thead, tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function renderSource(series) {
    const source = series.source_id ? state.sourceById.get(series.source_id) : null;
    const footer = node("div", "component-source");
    if (!source) {
      footer.append(node("span", "source-kind", "No established source"), node("span", "", "Update frequency: Not established"));
      return footer;
    }
    const link = node("a", "", source.title);
    link.href = source.url; link.target = "_blank"; link.rel = "noopener noreferrer";
    footer.append(link, node("span", "", "· " + source.publisher), node("span", "source-kind", SOURCE_KIND_LABELS[source.source_kind]), node("span", "", "Update frequency: " + FREQUENCY_LABELS[source.update_frequency]));
    if (source.release_timing) footer.appendChild(node("span", "", "· " + source.release_timing));
    return footer;
  }

  function renderComponent(series) {
    const observations = state.observationsBySeries.get(series.id) || [];
    const component = node("section", "measure-component");
    const header = node("div", "component-header");
    const titleWrap = node("div");
    titleWrap.append(node("h4", "", series.label), node("p", "component-definition", series.definition));
    header.append(titleWrap, node("span", "role-badge", ROLE_LABELS[series.evidence_role]));
    component.appendChild(header);

    if (series.id === "series-regional-spend") {
      component.appendChild(renderRegionalTable(series, observations));
    } else if (series.evidence_role === "context") {
      const values = node("div", "measure-values");
      if (observations.length) {
        observations.sort((a, b) => a.period_end.localeCompare(b.period_end)).forEach(row => values.appendChild(valueBox("Context — not baseline", row, series.unit, "Not available")));
      } else {
        values.appendChild(valueBox("Baseline", null, series.unit, "Not available"));
      }
      component.appendChild(values);
    } else {
      const scalarRows = observations.filter(row => !row.dimension).sort((a, b) => a.period_end.localeCompare(b.period_end));
      const baseline = scalarRows.find(row => row.is_baseline === "true");
      const previousRows = baseline ? scalarRows.filter(row => row.is_baseline === "false" && row.period_end < baseline.period_end) : [];
      const laterRows = baseline ? scalarRows.filter(row => row.is_baseline === "false" && row.period_end > baseline.period_end) : scalarRows;
      const previous = previousRows[previousRows.length - 1];
      const latest = laterRows[laterRows.length - 1];
      const values = node("div", "measure-values");
      if (previous) values.appendChild(valueBox("Previous period", previous, series.unit, "Not available"));
      values.appendChild(valueBox("Launch baseline", baseline, series.unit, "Not available"));
      if (latest) values.appendChild(valueBox("Latest reviewed", latest, series.unit, "Not available"));
      component.appendChild(values);
    }

    if (series.gap_reason) component.appendChild(node("p", "component-gap", "Data gap: " + series.gap_reason));
    if (series.notes) component.appendChild(node("p", "component-notes", series.notes));
    component.appendChild(renderSource(series));
    return component;
  }

  function renderSummary(statuses) {
    elements.summary.replaceChildren();
    ["available", "partial", "proxy_only", "gap"].forEach(status => {
      const count = statuses.filter(value => value === status).length;
      const item = node("div", "coverage-summary-item status-" + status);
      item.append(node("strong", "", String(count)), node("span", "", STATUS_LABELS[status]), node("small", "", "of 20 published measures"));
      elements.summary.appendChild(item);
    });
  }

  function render() {
    elements.list.replaceChildren();
    const statuses = state.measures.map(measure => overallStatus(state.seriesByMeasure.get(measure.id) || []));
    renderSummary(statuses);
    PRIORITIES.forEach((priorityLabel, chapterId) => {
      const measures = state.measures.filter(row => row.chapter_id === chapterId).sort((a, b) => Number(a.order) - Number(b.order));
      if (!measures.length) return;
      const section = node("section", "measure-priority");
      section.id = "priority-" + chapterId;
      const heading = node("header", "measure-priority-header");
      const chapter = state.chapters.find(row => row.id === chapterId);
      heading.append(node("span", "", chapter ? "Strategic priority " + chapter.paragraph_id : "Strategic priority"), node("h2", "", priorityLabel));
      section.appendChild(heading);
      measures.forEach(measure => {
        const seriesRows = state.seriesByMeasure.get(measure.id) || [];
        const status = overallStatus(seriesRows);
        const card = node("article", "measure-card status-" + status);
        card.id = measure.id;
        const cardHeader = node("header", "measure-card-header");
        const title = node("div");
        title.append(node("span", "measure-number", "Published measure " + measure.order), node("h3", "", measure.name));
        cardHeader.append(title, node("span", "coverage-badge", STATUS_LABELS[status]));
        const components = node("div", "measure-components");
        seriesRows.forEach(series => components.appendChild(renderComponent(series)));
        card.append(cardHeader, components);
        section.appendChild(card);
      });
      elements.list.appendChild(section);
    });
    const reviewed = state.sources.map(row => row.last_checked).sort().pop();
    const reviewedLabel = reviewed ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(reviewed + "T12:00:00Z")) : "not recorded";
    elements.status.textContent = "Showing all 20 published measures · source reviews through " + reviewedLabel;
  }

  function initialiseTableOfContents() {
    if (!elements.toc) return;
    const items = [...elements.toc.querySelectorAll('ol a[href^="#"]')].map(link => ({
      link: link,
      target: document.getElementById(decodeURIComponent(link.hash.slice(1))),
    })).filter(item => item.target);
    if (!items.length) return;

    let activeId = "";
    let updateScheduled = false;

    function setActive(item) {
      if (!item || item.target.id === activeId) return;
      activeId = item.target.id;
      items.forEach(candidate => {
        if (candidate === item) candidate.link.setAttribute("aria-current", "location");
        else candidate.link.removeAttribute("aria-current");
      });
      if (window.matchMedia("(max-width: 1450px)").matches) {
        item.link.scrollIntoView({ block: "nearest", inline: "center" });
      }
    }

    function updateActiveItem() {
      updateScheduled = false;
      const stickyTop = window.matchMedia("(max-width: 1450px)").matches
        ? elements.toc.getBoundingClientRect().height
        : 0;
      const threshold = stickyTop + 32;
      let current = items[0];
      items.forEach(item => {
        if (item.target.getBoundingClientRect().top <= threshold) current = item;
      });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = items[items.length - 1];
      setActive(current);
    }

    function scheduleUpdate() {
      if (updateScheduled) return;
      updateScheduled = true;
      window.requestAnimationFrame(updateActiveItem);
    }

    items.forEach(item => item.link.addEventListener("click", () => setActive(item)));
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    updateActiveItem();
  }

  async function initialise() {
    try {
      const [mapping, measures, sources, series, observations] = await Promise.all(Object.values(URLS).map(loadCsv));
      state.chapters = mapping.filter(row => row.record_type === "published_chapter");
      state.measures = measures;
      state.sources = sources;
      state.series = series;
      state.observations = observations;
      indexData();
      validateData();
      render();
      initialiseTableOfContents();
    } catch (error) {
      console.error(error);
      elements.status.textContent = "Could not load the implementation-measure evidence. " + error.message;
      elements.status.classList.add("is-error");
      elements.summary.replaceChildren();
      elements.list.replaceChildren(node("div", "measures-page-empty", "The page is unavailable because its data could not be validated."));
    }
  }

  initialise();
})();
