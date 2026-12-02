"use strict";

const themePreferenceKey = "leadops-theme";
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const themeSelect = document.getElementById("theme-select");
let themePreference = "system";

try {
  const saved = localStorage.getItem(themePreferenceKey);
  if (saved === "light" || saved === "dark") themePreference = saved;
} catch {}

function applyTheme() {
  const theme = themePreference === "system"
    ? (systemTheme.matches ? "dark" : "light")
    : themePreference;
  const root = document.documentElement;
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(root).getPropertyValue("--bg").trim();
}

themeSelect.value = themePreference;
applyTheme();
themeSelect.addEventListener("change", () => {
  themePreference = themeSelect.value;
  applyTheme();
  try { localStorage.setItem(themePreferenceKey, themePreference); } catch {}
});
systemTheme.addEventListener("change", () => {
  if (themePreference === "system") applyTheme();
});

const statuses = {
  new: "New",
  ready: "Ready to book",
  followup: "Follow-up",
  booked: "Survey booked",
};
const storageKey = "leadops-solar-prototype-v1";
const steps = ["Simulate manager call", "Prepare sample transcript", "Sync demo contact"];
const evidenceText = "Friday at 3 works for the roof survey.";
const standardTranscript = [
  ["00:08", "Manager", "Are you the homeowner, and is the enquiry for a rooftop system?"],
  ["00:13", "Homeowner", "Yes, I own the house. We want solar panels on the main roof."],
  ["00:28", "Homeowner", "We use about 410 kWh a month."],
  ["00:44", "Manager", "Could our surveyor visit on Friday afternoon?"],
  ["00:49", "Homeowner", evidenceText],
];
const followUpTranscript = [
  ["00:08", "Manager", "Are you the homeowner? What do you know about the roof?"],
  ["00:15", "Homeowner", "Yes. I don't know what the roofing material is or when it was last replaced."],
  ["00:33", "Manager", "I'll follow up to confirm the roof details before we choose a survey slot."],
];

const stamp = (day, time) => `2026-11-${day}T${time}:00+02:00`;
const makeActivity = (title, at) => ({ title, at });
const newLead = (id, name, city, source, arrived, extra = {}) => ({
  id, name, city, source, arrived, status: "new", transcript: null,
  survey: null, followUp: null, scenario: "ready",
  activity: [makeActivity("Enquiry received", arrived)], ...extra,
});
const seed = () => ({
  counter: 0,
  leads: [
    newLead("SOL-106", "Alex Morgan", "Bucha", "Google Ads", stamp(28, "08:42"), {
      status: "ready", transcript: "ready",
      activity: [makeActivity("Call reviewed and contact updated", stamp(28, "09:06")), makeActivity("Enquiry received", stamp(28, "08:42"))],
    }),
    newLead("SOL-105", "Olena Bondar", "Irpin", "Meta Ads", stamp(28, "08:26"), { scenario: "followup" }),
    newLead("SOL-104", "Daniel Reed", "Brovary", "Website", stamp(28, "08:10"), {
      status: "followup", transcript: "followup", scenario: "followup",
      activity: [makeActivity("Roof details still needed", stamp(28, "08:37")), makeActivity("Enquiry received", stamp(28, "08:10"))],
    }),
    newLead("SOL-103", "Sofia Chen", "Kyiv", "Google Ads", stamp(27, "16:19"), {
      status: "booked", transcript: "ready", survey: { date: "2026-12-01", time: "10:30" },
      activity: [makeActivity("Roof survey confirmed", stamp(27, "16:47")), makeActivity("Enquiry received", stamp(27, "16:19"))],
    }),
    newLead("SOL-102", "Marta Kovalenko", "Vyshneve", "Meta Ads", stamp(27, "15:40")),
    newLead("SOL-101", "Jamie Park", "Hostomel", "Website", stamp(27, "14:05"), { scenario: "followup" }),
  ],
});

function loadData() {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(raw?.leads) && raw.leads.length && Number.isInteger(raw.counter)) return raw;
  } catch {}
  return seed();
}

let store = loadData();
let selectedId = store.leads[0].id;
let filter = "all";
let searchTerm = "";
let view = location.hash === "#activity" ? "activity" : "inbox";
let tab = "overview";
let highlightedTime = "";
let activeCall = null;
let activeDialog = null;
let toastTimer;

const $ = selector => document.querySelector(selector);
const queue = $("#queue-content");
const detail = $("#detail");
const dialog = $("#action-dialog");
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const getLead = id => store.leads.find(lead => lead.id === id);
const getSelected = () => getLead(selectedId);
const initials = name => name.split(" ").slice(0, 2).map(part => part[0]).join("");
const sourceSlug = source => ({ "Google Ads": "google", "Meta Ads": "meta", Website: "website" })[source];
const tone = source => ({ "Google Ads": "green", "Meta Ads": "blue", Website: "clay" })[source];
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Kyiv", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const dateTime = value => timeFmt.format(new Date(value));
const day = value => dayFmt.format(new Date(value + "T12:00:00Z"));
const surveyTime = survey => `${day(survey.date)} · ${survey.time} Kyiv time`;

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(store)); } catch {}
}

function notify(message) {
  const notice = $("#notice");
  clearTimeout(toastTimer);
  notice.textContent = message;
  toastTimer = setTimeout(() => { notice.textContent = ""; }, 4100);
}

function log(lead, message) {
  lead.activity.unshift(makeActivity(message, new Date().toISOString()));
}

function selectLead(id, jump = false) {
  if (getLead(id) && selectedId !== id) {
    selectedId = id;
    tab = "overview";
    highlightedTime = "";
  }
  renderQueue();
  renderDetail();
  if (jump && window.matchMedia("(max-width: 780px)").matches) {
    detail.scrollIntoView({ block: "start" });
  }
}

function status(label) {
  return `<span class="status ${label}">${statuses[label]}</span>`;
}

function person(lead) {
  return `<button type="button" class="person person-button" data-open-lead="${escape(lead.id)}" aria-label="Open ${escape(lead.name)}">
    <span class="avatar" data-tone="${tone(lead.source)}" aria-hidden="true">${initials(lead.name)}</span>
    <span><span class="lead-name">${escape(lead.name)}</span><span class="city">${escape(lead.city)}</span></span>
  </button>`;
}

function source(lead) {
  return `<span class="source"><span class="source-mark ${sourceSlug(lead.source)}" aria-hidden="true">${lead.source[0]}</span>${escape(lead.source)}</span>`;
}

function renderMetrics() {
  const items = [["all", "Total enquiries"], ["new", "New enquiries"], ["followup", "Needs follow-up"], ["booked", "Surveys booked"]];
  $("#metrics").innerHTML = items.map(([key, label]) => {
    const total = key === "all" ? store.leads.length : store.leads.filter(lead => lead.status === key).length;
    return `<button type="button" class="metric" data-filter="${key}" aria-pressed="${view === "inbox" && filter === key}"><span class="metric-label">${label}</span><strong>${total}</strong></button>`;
  }).join("");
}

function renderQueue() {
  if (view === "activity") {
    const events = store.leads.flatMap(lead => lead.activity.map(event => ({ ...event, lead })))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    queue.innerHTML = `<header class="queue-head"><div><h2 id="queue-title">Recent activity</h2><p class="result-count">${events.length} events</p></div></header>
      <ul class="activity-list">${events.map(({ lead, title, at }) => `<li><button type="button" data-open-activity="${escape(lead.id)}">
      <span><strong>${escape(title)}</strong><small>${escape(lead.name)} · ${escape(lead.id)}</small></span><time datetime="${escape(at)}">${dateTime(at)}</time>
      </button></li>`).join("")}</ul>`;
    return;
  }

  const hadSearch = document.activeElement?.id === "lead-search";
  const cursor = hadSearch ? document.activeElement.selectionStart : null;
  const term = searchTerm.toLowerCase().trim();
  const visible = store.leads.filter(lead => (filter === "all" || lead.status === filter)
    && `${lead.name} ${lead.city} ${lead.source}`.toLowerCase().includes(term));
  const filters = [["all", "All"], ...Object.entries(statuses)];
  queue.innerHTML = `<header class="queue-head"><div><h2 id="queue-title">Enquiries</h2><p class="result-count" aria-live="polite">${visible.length} ${visible.length === 1 ? "lead" : "leads"}</p></div>
    <label class="search"><span class="search-icon" aria-hidden="true"></span><input type="search" id="lead-search" placeholder="Find a lead" aria-label="Find a lead" value="${escape(searchTerm)}"></label></header>
    <div class="filters" aria-label="Filter by status">${filters.map(([key, label]) => `<button class="filter" type="button" data-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join("")}</div>
    <div class="table-wrap"><table><thead><tr><th scope="col">Lead</th><th scope="col">Source</th><th scope="col">Status</th><th scope="col" class="received-col">Received</th></tr></thead>
    <tbody>${visible.map(lead => `<tr data-lead-id="${escape(lead.id)}" class="${lead.id === selectedId ? "selected" : ""}">
    <td>${person(lead)}</td><td>${source(lead)}</td><td>${status(lead.status)}</td><td class="received received-col"><time datetime="${escape(lead.arrived)}">${dateTime(lead.arrived)}</time></td></tr>`).join("")
    || '<tr><td class="empty" colspan="4">No leads match your search and filters.</td></tr>'}</tbody></table></div>`;
  if (hadSearch) {
    const input = $("#lead-search");
    input.focus();
    if (cursor !== null) input.setSelectionRange(cursor, cursor);
  }
}

function nextAction(lead) {
  if (lead.status === "booked") {
    return `<section class="next"><h3>Roof survey confirmed</h3><p>${surveyTime(lead.survey)}</p><button type="button" class="button secondary" data-action="book">Reschedule survey</button></section>`;
  }
  if (lead.status === "ready") {
    return '<section class="next"><h3>Next step</h3><p>Confirm the date and time for a roof survey.</p><button type="button" class="button primary" data-action="book">Book roof survey</button></section>';
  }
  if (lead.status === "followup") {
    const followUp = lead.followUp;
    return `<section class="next"><h3>${followUp ? "Follow-up scheduled" : "Next step"}</h3><p>${followUp ? day(followUp.date) + " · " + escape(followUp.note) : "Confirm the roof material and age with the homeowner."}</p>
      <button type="button" class="button secondary" data-action="followup">${followUp ? "Edit follow-up" : "Schedule follow-up"}</button></section>`;
  }
  if (activeCall?.id === lead.id) {
    return `<section class="next" aria-live="polite"><h3>Running sample call</h3><ol class="call-progress">${steps.map((step, i) => `<li class="${i === activeCall.step ? "current" : ""}">${step}${i < activeCall.step ? " · Done" : ""}</li>`).join("")}</ol></section>`;
  }
  return `<section class="next"><h3>Next step</h3><p>Run a sample call to see how the manager qualifies this enquiry.</p>
    <button type="button" class="button primary" data-action="call" ${activeCall ? "disabled" : ""}>Run sample call</button></section>`;
}

function renderOverview(lead) {
  if (!lead.transcript) return nextAction(lead);
  const ready = lead.transcript === "ready";
  return `${nextAction(lead)}
    <section class="detail-section"><h3>Call insight</h3>
      <p>${ready ? "The homeowner wants rooftop solar and is open to a site survey." : "The homeowner wants solar. Roof material and age need confirmation."}</p>
      <blockquote class="evidence">“${escape(ready ? evidenceText : "I don't know what the roofing material is or when it was last replaced.")}”
        <button type="button" class="text-button" data-evidence="${ready ? "00:49" : "00:15"}">View transcript · ${ready ? "00:49" : "00:15"}</button></blockquote>
    </section>
    <section class="detail-section"><h3>Qualification details</h3><dl class="lead-facts">
      <div><dt>Homeowner</dt><dd>Confirmed</dd></div><div><dt>Location</dt><dd>${escape(lead.city)}</dd></div>
      <div><dt>Monthly electricity use</dt><dd>${ready ? "410 kWh" : "Unknown"}</dd></div>
      <div><dt>Roof details</dt><dd>${ready ? "To verify on site" : "Needs follow-up"}</dd></div>
    </dl></section>`;
}

function renderTranscript(lead) {
  if (!lead.transcript) return '<section class="detail-section"><h3>No transcript yet</h3><p>Run a sample call from Overview to generate a transcript.</p><button class="button secondary" type="button" data-tab="overview">Back to overview</button></section>';
  const rows = lead.transcript === "ready" ? standardTranscript : followUpTranscript;
  return `<p class="call-label">Sample transcript · Deepgram</p><ol class="transcript">${rows.map(([time, speaker, phrase]) => `<li class="${time === highlightedTime ? "highlight" : ""}" ${time === highlightedTime ? 'id="focused-evidence" tabindex="-1"' : ""}>
    <header><span class="timestamp">${time}</span><strong>${speaker}</strong></header><p>${escape(phrase)}</p>
  </li>`).join("")}</ol>`;
}

function renderDetail() {
  const lead = getSelected();
  if (!lead) {
    detail.innerHTML = '<p class="empty-detail">Choose an enquiry to see its details.</p>';
    return;
  }
  const tabs = ["overview", "transcript", "activity"];
  const content = tab === "overview" ? renderOverview(lead) : tab === "transcript" ? renderTranscript(lead)
    : `<ol class="timeline">${lead.activity.map(({ title, at }) => `<li><strong>${escape(title)}</strong><time datetime="${escape(at)}">${dateTime(at)}</time></li>`).join("")}</ol>
    <div><button class="button secondary" type="button" data-action="replay">Replay form submission</button></div>`;
  detail.innerHTML = `<header class="detail-head"><div class="detail-context">${status(lead.status)}<span class="call-label">${escape(lead.id)}</span></div>
    <h2>${escape(lead.name)}</h2><p class="detail-meta">${escape(lead.city)} · ${escape(lead.source)}</p></header>
    <nav class="detail-tabs" aria-label="Lead details">${tabs.map(item => `<button class="detail-tab" type="button" data-tab="${item}" aria-pressed="${item === tab}">${item[0].toUpperCase() + item.slice(1)}</button>`).join("")}</nav>
    <div class="detail-body">${content}</div>`;
}

function render() {
  const inbox = view === "inbox";
  $("#page-title").textContent = inbox ? "Lead inbox" : "Activity";
  $("#page-description").textContent = inbox ? "Qualify enquiries, review call evidence, and book roof surveys." : "Review demo calls, contact updates, and survey confirmations.";
  document.querySelectorAll("[data-view]").forEach(button => {
    if (button.dataset.view === view) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  renderMetrics();
  renderQueue();
  renderDetail();
}

function navigate(destination) {
  view = destination;
  if (location.hash !== "#" + view) history.replaceState(null, "", "#" + view);
  render();
}

function addDemoLead() {
  store.counter += 1;
  const alternate = store.counter % 2 === 0;
  const lead = newLead("SOL-" + (106 + store.counter), alternate ? "Iryna Melnyk" : "Sam Wilkins",
    alternate ? "Irpin" : "Bucha", alternate ? "Meta Ads" : "Google Ads", new Date().toISOString(),
    { scenario: alternate ? "followup" : "ready" });
  store.leads.unshift(lead);
  selectedId = lead.id;
  filter = "all";
  searchTerm = "";
  tab = "overview";
  persist();
  navigate("inbox");
  notify("Added a synthetic enquiry for " + lead.name + ".");
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function runSampleCall(lead) {
  if (!lead || activeCall || lead.status !== "new") return;
  const run = { id: lead.id, step: 0 };
  activeCall = run;
  for (let i = 0; i < steps.length; i += 1) {
    if (activeCall !== run) return;
    run.step = i;
    renderDetail();
    await delay(530);
  }
  if (activeCall !== run) return;
  lead.transcript = lead.scenario;
  lead.status = lead.scenario === "ready" ? "ready" : "followup";
  log(lead, "Sample call complete · transcript attached");
  activeCall = null;
  persist();
  render();
  notify(lead.status === "ready" ? "Sample call complete. The lead is ready to book." : "Sample call complete. Roof details needed.");
}

function openAction(lead, mode) {
  const booking = mode === "book";
  if (!lead || (booking && !["ready", "booked"].includes(lead.status))) return;
  activeDialog = { leadId: lead.id, mode };
  $("#dialog-title").textContent = booking ? (lead.survey ? "Reschedule roof survey" : "Book roof survey") : "Schedule follow-up";
  $("#dialog-description").textContent = lead.name + " · " + lead.city + " · Kyiv time";
  $("#dialog-submit").textContent = booking ? "Confirm survey" : "Save follow-up";
  const current = booking ? lead.survey : lead.followUp;
  $("#dialog-fields").innerHTML = `<label>Date <input type="date" name="date" required value="${escape(current?.date ?? "2026-12-04")}"></label>`
    + (booking ? `<label>Time <input type="time" name="time" required value="${escape(current?.time ?? "15:00")}"></label>`
      : `<label>What to confirm <textarea name="note" required maxlength="160">${escape(current?.note ?? "Confirm roof material and age.")}</textarea></label>`);
  dialog.showModal();
}

$("#action-form").addEventListener("submit", event => {
  event.preventDefault();
  const action = activeDialog;
  const lead = getLead(action?.leadId);
  if (!lead) return;
  const form = new FormData(event.currentTarget);
  if (action.mode === "book") {
    lead.survey = { date: form.get("date"), time: form.get("time") };
    lead.status = "booked";
    log(lead, "Roof survey confirmed · " + surveyTime(lead.survey));
    notify("Roof survey confirmed.");
  } else {
    lead.followUp = { date: form.get("date"), note: form.get("note").trim() };
    lead.status = "followup";
    log(lead, "Follow-up scheduled · " + day(lead.followUp.date));
    notify("Follow-up scheduled.");
  }
  dialog.close();
  persist();
  render();
  detail.querySelector('[data-action="' + action.mode + '"]')?.focus();
});

$("#close-dialog").addEventListener("click", () => dialog.close());
$("#cancel-dialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => { activeDialog = null; });

document.addEventListener("click", event => {
  const viewButton = event.target.closest("[data-view]");
  const filterButton = event.target.closest("[data-filter]");
  const leadButton = event.target.closest("[data-open-lead], [data-lead-id]");
  const activityButton = event.target.closest("[data-open-activity]");
  const tabButton = event.target.closest("[data-tab]");
  const evidenceButton = event.target.closest("[data-evidence]");
  const actionButton = event.target.closest("[data-action]");
  if (viewButton) navigate(viewButton.dataset.view);
  if (filterButton) {
    filter = filterButton.dataset.filter;
    navigate("inbox");
  }
  if (leadButton) selectLead(leadButton.dataset.openLead ?? leadButton.dataset.leadId, true);
  if (activityButton) {
    selectLead(activityButton.dataset.openActivity, true);
    tab = "activity";
    renderDetail();
  }
  if (tabButton) {
    tab = tabButton.dataset.tab;
    renderDetail();
    detail.querySelector(`.detail-tab[data-tab="${tab}"]`)?.focus();
  }
  if (evidenceButton) {
    tab = "transcript";
    highlightedTime = evidenceButton.dataset.evidence;
    renderDetail();
    $("#focused-evidence")?.focus();
  }
  if (actionButton) {
    const lead = getSelected();
    const action = actionButton.dataset.action;
    if (action === "call") runSampleCall(lead);
    if (action === "book" || action === "followup") openAction(lead, action);
    if (action === "replay" && lead) {
      log(lead, "Repeat form delivery matched · existing lead retained");
      persist();
      render();
      notify("Repeat delivery matched the existing lead.");
    }
  }
});

queue.addEventListener("input", event => {
  if (event.target.id === "lead-search") {
    searchTerm = event.target.value;
    renderQueue();
  }
});

$("#add-lead").addEventListener("click", addDemoLead);
$("#reset").addEventListener("click", () => {
  if (dialog.open) dialog.close();
  activeCall = null;
  store = seed();
  selectedId = store.leads[0].id;
  searchTerm = "";
  filter = "all";
  tab = "overview";
  highlightedTime = "";
  persist();
  navigate("inbox");
  notify("Demo reset to its starting state.");
});

window.addEventListener("hashchange", () => navigate(location.hash === "#activity" ? "activity" : "inbox"));
render();
