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
    `<i></i><i></i><i></i>${escapeHtml(priority)}</span>`;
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
};

function icon(name) {
  return '<svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
}

// Buttons written in index.html get their icon from a data-icon="name" attribute
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
});

// (İlayda)
// Epics of all projects; filled by projects.js, used by the other modules
let allEpics = [];
