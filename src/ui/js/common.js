// Shared helpers used by every UI module (loaded first)

// (İlayda)
// Escape user text before putting it into HTML (prevents XSS)
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// (Kemal)
// One place for how statuses look: the database keeps values like "waiting_for_tests",
// the screen shows "Waiting for tests". Filters and the API still use the raw values.
const STATUS_LABEL = {
  verified: 'Verified',
  failed: 'Failed',
  waiting_for_tests: 'Waiting for tests',
  not_run: 'Not run',
  passed: 'Passed',
  planned: 'Planned',
  active: 'Active',
  closed: 'Closed',
};

// (Kemal)
// v2 status icons: a ring with a mark inside, so the status is not shown by colour alone.
// ✓ verified/passed (teal), ✕ failed (red), half-filled ring = waiting (amber), dashed ring = not run.
const STATUS_ICON = {
  verified: '<circle cx="8" cy="8" r="6.5" fill="none" style="stroke: var(--teal)" stroke-width="1.5"/><path d="M5.2 8.2l1.9 1.9 3.7-4" fill="none" style="stroke: var(--teal)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  failed: '<circle cx="8" cy="8" r="6.5" fill="none" style="stroke: var(--red)" stroke-width="1.5"/><path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" fill="none" style="stroke: var(--red)" stroke-width="1.6" stroke-linecap="round"/>',
  waiting_for_tests: '<circle cx="8" cy="8" r="6.5" fill="none" style="stroke: var(--amber)" stroke-width="1.5"/><path d="M8 4a4 4 0 0 1 0 8z" style="fill: var(--amber)"/>',
  not_run: '<circle cx="8" cy="8" r="6.5" fill="none" style="stroke: var(--faint)" stroke-width="1.5" stroke-dasharray="2.5 2"/>',
};
STATUS_ICON.passed = STATUS_ICON.verified;

function statusIcon(status, size = 16) {
  const body = STATUS_ICON[status];
  if (!body) return '';
  return `<svg class="st-ico" width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
}

// (Kemal)
// Status pill (chip). The colour comes from the CSS class status-<value> (styles.css).
function statusBadge(status) {
  const label = STATUS_LABEL[status] || status;
  return `<span class="badge status-${escapeHtml(status)}">${statusIcon(status, 14)}${escapeHtml(label)}</span>`;
}

// (Kemal)
// Plain status (icon + text, no pill) for table cells and lists
function statusText(status) {
  const label = STATUS_LABEL[status] || status;
  return `<span class="st st-${escapeHtml(status)}">${statusIcon(status)}${escapeHtml(label)}</span>`;
}

// (Kemal)
// Priority is not a status, so it looks different: 1/2/3 small bars + the word
const PRIORITY_LABEL = { high: 'High', medium: 'Medium', low: 'Low' };
function priorityTag(priority, withText = true) {
  const label = PRIORITY_LABEL[priority] || priority;
  return `<span class="priority priority-${escapeHtml(priority)}" title="Priority: ${escapeHtml(label)}">` +
    `<span class="pr" aria-hidden="true"><b></b><b></b><b></b></span>${withText ? escapeHtml(label) : `<span class="sr">${escapeHtml(label)} priority</span>`}</span>`;
}

// (Kemal)
// One dot per test: teal = passed, red = failed, hollow = not run (at most 6 dots)
function testDots(sum) {
  const s = sum || { passed: 0, failed: 0, notRun: 0 };
  const dots = [
    ...Array(s.passed || 0).fill('d-pass'),
    ...Array(s.failed || 0).fill('d-fail'),
    ...Array(s.notRun || 0).fill('d-none'),
  ];
  return dots.slice(0, 6).map((c) => `<i class="dot ${c}"></i>`).join('');
}

// (Kemal)
// Short readable id for a requirement, e.g. "LIB-3" = 3rd requirement of "Library App".
// The database id is a long UUID, so the screen shows this instead. Filled by refreshKeys().
let REQ_KEY = {};
let ALL_REQS = []; // every requirement (all projects), last loaded by refreshKeys()
function reqKey(id) {
  return REQ_KEY[id] || '';
}

// (Kemal)
// Rebuild REQ_KEY from the full list (oldest requirement of a project = 1)
async function refreshKeys() {
  const res = await fetch('/api/requirements');
  if (!res.ok) return [];
  const list = await res.json();
  const projectNames = {};
  allEpics.forEach((e) => { projectNames[e.projectId] = e.projectName; });
  const byProject = {};
  [...list]
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    .forEach((r) => {
      (byProject[r.projectId] = byProject[r.projectId] || []).push(r);
    });
  ALL_REQS = list;
  REQ_KEY = {};
  for (const [projectId, reqs] of Object.entries(byProject)) {
    const name = projectNames[projectId] || 'REQ';
    const prefix = (name.replace(/[^A-Za-z]/g, '').slice(0, 3) || 'REQ').toUpperCase();
    reqs.forEach((r, i) => { REQ_KEY[r.id] = `${prefix}-${i + 1}`; });
  }
  return list;
}

// (Kemal)
// Small line icons for important buttons (same style as the menu icons).
// Each icon is just SVG path data; icon('edit') returns the <svg> to put before the button text.
const ICONS = {
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v12h14V8M10 12h4"/>',
  tests: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  warn: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  manager: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  analyst: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  qa: '<path d="M9 3h6M10 3v6l-5.5 9.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3"/><path d="M7 15h10"/>',
};

function icon(name) {
  return '<svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
}

// Buttons written in index.html get their icon from a data-icon="name" attribute
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
});
// ... and status icons from data-st="verified" etc. (board column headers)
document.querySelectorAll('[data-st]').forEach((el) => {
  el.outerHTML = statusIcon(el.dataset.st);
});

// (İlayda)
// Epics of all projects; filled by projects.js, used by the other modules
let allEpics = [];

// (Kemal) v2: the project chosen in the sidebar switcher ('' = all projects).
// Saved in the browser, so a page refresh keeps it. See js/shell.js.
let currentProjectId = localStorage.getItem('trackerProject') || '';
let allProjects = [];

// (Kemal) v2: messages as a small themed toast at the bottom right instead of the
// browser's alert() pop-up (which stops the page and ignores the theme).
// Every module still calls alert(...) as before; this replaces it in one place.
let lastToast = { text: '', at: 0 };
function showToast(message) {
  const text = String(message ?? '');
  // a 403 is reported by auth.js and again by the module: show it once
  const both403 = /not allowed/i.test(text) && /not allowed/i.test(lastToast.text);
  if ((text === lastToast.text || both403) && Date.now() - lastToast.at < 1500) return;
  lastToast = { text, at: Date.now() };
  let box = document.getElementById('toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    box.className = 'toasts';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
  }
  // inside an open modal the toast must be in the dialog (top layer) to be seen
  const openDialog = document.querySelector('dialog[open]');
  (openDialog || document.body).appendChild(box);
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = text;
  box.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}
window.alert = showToast;
