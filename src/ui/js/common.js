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
// Coloured status pill. The colour comes from the CSS class status-<value> (styles.css).
function statusBadge(status) {
  const label = STATUS_LABEL[status] || status;
  return `<span class="badge status-${escapeHtml(status)}">${escapeHtml(label)}</span>`;
}

// (Kemal)
// Priority is not a status, so it looks different: plain text + 1/2/3 small bars
function priorityTag(priority) {
  return `<span class="priority priority-${escapeHtml(priority)}" title="Priority: ${escapeHtml(priority)}">` +
    `<span class="bars"><i></i><i></i><i></i></span>${escapeHtml(priority)}</span>`;
}

// (İlayda)
// Epics of all projects; filled by projects.js, used by the other modules
let allEpics = [];
