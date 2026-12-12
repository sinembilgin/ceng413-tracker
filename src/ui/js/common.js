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

// (İlayda)
// Epics of all projects; filled by projects.js, used by the other modules
let allEpics = [];
