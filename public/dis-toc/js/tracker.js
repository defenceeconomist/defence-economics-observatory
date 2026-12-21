(function () {
  "use strict";
  const ANNOUNCEMENTS_URL = "data/editable/policy_announcements.csv";
  const MAPPING_URL = "data/non-editable/mapping.csv";
  const STATUS_LABELS = { announced: "Announced", launched: "Launched", in_delivery: "In delivery", completed: "Completed" };
  const state = { announcements: [], actions: new Map(), outcomes: new Map(), chapters: new Map() };

  async function loadCsv(url) {
    const response = await fetch(url); if (!response.ok) throw new Error(url + " returned HTTP " + response.status);
    const table = d3.csvParseRows(await response.text()); if (!table.length) throw new Error(url + " is empty");
    const columns = table[0];
    return table.slice(1).map(values => { const row = {}; columns.forEach((column, index) => { row[column] = values[index] || ""; }); return row; });
  }
  const elements = {
    search: document.getElementById("tracker-search"), chapter: document.getElementById("chapter-filter"),
    action: document.getElementById("action-filter"), organisation: document.getElementById("organisation-filter"),
    content: document.getElementById("content-filter"), status: document.getElementById("status-filter"),
    year: document.getElementById("year-filter"), clear: document.getElementById("clear-filters"),
    summary: document.getElementById("tracker-status"), list: document.getElementById("announcement-list"),
  };

  function text(tag, className, value) {
    const node = document.createElement(tag); if (className) node.className = className;
    node.textContent = value; return node;
  }
  function option(select, value, label) { const node = text("option", "", label); node.value = value; select.appendChild(node); }
  function formatDate(value) { return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value + "T12:00:00Z")); }
  function normal(value) { return String(value || "").toLowerCase(); }
  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  }
  function validateAnnouncements(rows) {
    const ids = new Set(); const urls = new Set(); const errors = [];
    rows.forEach(function (row, index) {
      const where = "row " + (index + 2);
      if (!row.id || ids.has(row.id)) errors.push(where + ": missing or duplicate id"); else ids.add(row.id);
      if (!row.url || urls.has(row.url) || !/^https:\/\/www\.gov\.uk\//.test(row.url)) errors.push(where + ": invalid or duplicate GOV.UK URL"); else urls.add(row.url);
      if (!row.title || !row.summary || !row.organisations.length) errors.push(where + ": title, summary and organisations are required");
      if (!["announced", "launched", "in_delivery", "completed"].includes(row.evidence_status)) errors.push(where + ": invalid evidence_status");
      if (row.review_state !== "approved") errors.push(where + ": public tracker rows must be approved");
      ["published_date", "updated_date", "added_date", "reviewed_date"].forEach(function (field) {
        if (!validDate(row[field])) errors.push(where + ": invalid " + field);
      });
      row.action_ids.forEach(function (id) { if (!state.actions.has(id)) errors.push(where + ": unknown action " + id); });
    });
    if (errors.length) throw new Error("Policy tracker validation failed: " + errors.join("; "));
  }
  function actionContext(id) {
    const action = state.actions.get(id); const outcome = action && state.outcomes.get(action.outcome_id);
    const chapter = outcome && state.chapters.get(outcome.chapter_id); return { action: action, outcome: outcome, chapter: chapter };
  }
  function matches(row) {
    const contexts = row.action_ids.map(actionContext);
    const haystack = normal([row.title, row.summary, row.organisations.join(" "), row.content_type].concat(contexts.map(c => [c.action && c.action.label, c.outcome && c.outcome.label, c.chapter && c.chapter.label].join(" "))).join(" "));
    const chapterMatch = !elements.chapter.value || contexts.some(c => c.chapter && c.chapter.id === elements.chapter.value);
    const mappingMatch = !elements.action.value || contexts.some(c => c.action && (c.action.id === elements.action.value || c.action.outcome_id === elements.action.value));
    return (!elements.search.value.trim() || haystack.includes(normal(elements.search.value.trim()))) && chapterMatch && mappingMatch &&
      (!elements.organisation.value || row.organisations.includes(elements.organisation.value)) &&
      (!elements.content.value || row.content_type === elements.content.value) && (!elements.status.value || row.evidence_status === elements.status.value) &&
      (!elements.year.value || row.published_date.slice(0, 4) === elements.year.value);
  }
  function mappingNode(id) {
    const context = actionContext(id); const wrap = document.createElement("li");
    const link = text("a", "mapping-link", context.action.paragraph_id + " — " + context.action.label);
    link.href = "dashboard.html?action=" + encodeURIComponent(id); link.title = "Open this action in the theory of change dashboard";
    wrap.append(link, text("span", "mapping-context", context.outcome.label.replace(/^Outcome:\s*/, "") + " · " + context.chapter.label)); return wrap;
  }
  function card(row) {
    const article = document.createElement("article"); article.className = "announcement-card";
    article.id = row.id; article.tabIndex = -1;
    const header = document.createElement("div"); header.className = "announcement-card-header";
    const heading = text("h2", "", row.title); const source = text("a", "govuk-link", "View on GOV.UK ↗");
    source.href = row.url; source.target = "_blank"; source.rel = "noopener noreferrer";
    const badges = document.createElement("div"); badges.className = "announcement-badges";
    badges.append(text("span", "status-badge status-" + row.evidence_status, STATUS_LABELS[row.evidence_status]), text("span", "content-badge", row.content_type));
    header.append(heading, source); const mappings = document.createElement("ul"); mappings.className = "announcement-mappings";
    row.action_ids.forEach(id => mappings.appendChild(mappingNode(id)));
    article.append(header, badges, text("p", "announcement-meta", formatDate(row.published_date) + " · " + row.organisations.join(" · ")), text("p", "announcement-summary", row.summary));
    if (row.action_ids.length) article.append(text("h3", "mapping-heading", "Linked DIS actions"), mappings);
    return article;
  }
  function render() {
    const rows = state.announcements.filter(matches); elements.list.replaceChildren();
    elements.summary.textContent = rows.length + (rows.length === 1 ? " reviewed announcement" : " reviewed announcements") + " shown";
    if (!rows.length) elements.list.appendChild(text("div", "tracker-empty", "No announcements match these filters."));
    else rows.forEach(row => elements.list.appendChild(card(row)));
  }
  function populate() {
    const values = (getter) => Array.from(new Set(state.announcements.flatMap(getter))).sort((a, b) => String(a).localeCompare(String(b), "en-GB"));
    Array.from(state.chapters.values()).sort((a,b) => a.paragraph_id.localeCompare(b.paragraph_id)).forEach(row => option(elements.chapter, row.id, row.paragraph_id.split(".")[0] + " — " + row.label));
    Array.from(state.outcomes.values()).sort((a,b) => a.paragraph_id.localeCompare(b.paragraph_id, "en-GB", {numeric:true})).forEach(row => option(elements.action, row.id, row.paragraph_id + " — " + row.label.replace(/^Outcome:\s*/, "")));
    Array.from(state.actions.values()).sort((a,b) => a.paragraph_id.localeCompare(b.paragraph_id, "en-GB", {numeric:true})).forEach(row => option(elements.action, row.id, "↳ " + row.paragraph_id + " — " + row.label));
    values(row => row.organisations).forEach(value => option(elements.organisation, value, value));
    values(row => [row.content_type]).forEach(value => option(elements.content, value, value));
    Object.keys(STATUS_LABELS).forEach(value => option(elements.status, value, STATUS_LABELS[value]));
    values(row => [row.published_date.slice(0,4)]).reverse().forEach(value => option(elements.year, value, value));
  }
  function requestedAnnouncementId() {
    const queryId = new URLSearchParams(window.location.search).get("announcement");
    if (queryId) return queryId;
    if (!window.location.hash) return "";
    try { return decodeURIComponent(window.location.hash.slice(1)); } catch (_error) { return ""; }
  }
  function focusDeepLink() {
    const id = requestedAnnouncementId();
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    document.querySelectorAll(".announcement-card.is-deep-linked").forEach(card => card.classList.remove("is-deep-linked"));
    target.classList.add("is-deep-linked");
    const reveal = function () {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center", behavior: "auto" });
    };
    if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(() => window.requestAnimationFrame(reveal));
    else reveal();
  }
  async function initialise() {
    try {
      const responses = await Promise.all([loadCsv(ANNOUNCEMENTS_URL), loadCsv(MAPPING_URL)]);
      const policyRows = responses[0]; const csvRows = responses[1];
      const decode = row => ({ id: row.id, label: row.label, paragraph_id: row.paragraph_id, chapter_id: row.chapter_id || undefined, outcome_id: row.outcome_id || undefined, strand_id: row.strand_id || undefined });
      const dis = { chapters: csvRows.filter(row => row.record_type === "published_chapter").map(decode), outcomes: csvRows.filter(row => row.record_type === "published_outcome").map(decode), actions: csvRows.filter(row => row.record_type === "published_action").map(decode) };
      state.announcements = policyRows.map(row => Object.assign({}, row, {
        organisations: row.organisations.split("|").map(value => value.trim()).filter(Boolean),
        action_ids: row.action_ids.split("|").map(value => value.trim()).filter(Boolean),
      }));
      dis.actions.forEach(row => state.actions.set(row.id, row)); dis.outcomes.forEach(row => state.outcomes.set(row.id, row)); dis.chapters.forEach(row => state.chapters.set(row.id, row));
      validateAnnouncements(state.announcements);
      state.announcements.sort((a,b) => b.published_date.localeCompare(a.published_date) || a.title.localeCompare(b.title));
      populate(); render(); focusDeepLink();
      [elements.search, elements.chapter, elements.action, elements.organisation, elements.content, elements.status, elements.year].forEach(node => node.addEventListener(node === elements.search ? "input" : "change", render));
      elements.clear.addEventListener("click", function () { [elements.search, elements.chapter, elements.action, elements.organisation, elements.content, elements.status, elements.year].forEach(node => { node.value = ""; }); render(); elements.search.focus(); });
      window.addEventListener("hashchange", focusDeepLink);
      window.addEventListener("popstate", focusDeepLink);
    } catch (error) { console.error(error); elements.summary.textContent = "Could not load the policy tracker data."; elements.summary.classList.add("is-error"); }
  }
  initialise();
})();
