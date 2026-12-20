// (Kemal) Global search: one box for requirements, test cases, sprints, projects and epics.
// Opens with the sidebar "Search" button, Ctrl+K (⌘K on Mac) or "/".
// It searches the data the pages already loaded (no new API): ALL_REQS, allProjects,
// allEpics, ALL_SPRINTS, plus the test case list fetched when the box opens.

const searchDlg = document.getElementById('dlgSearch');
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
let searchTests = [];
let searchHits = [];
let searchActive = 0;

async function openSearch() {
  if (searchDlg.open) return;
  searchInput.value = '';
  searchDlg.showModal();
  searchInput.focus();
  renderSearch();
  const res = await fetch('/api/test-cases');
  searchTests = res.ok ? await res.json() : [];
  renderSearch();
}

// (Kemal) does any of these texts contain the query? (case-insensitive)
function matches(q, ...texts) {
  return texts.some((t) => String(t || '').toLowerCase().includes(q));
}

// (Kemal) Build the hit list, grouped by kind, at most 6 per group
function findHits(q) {
  const inScope = (projectId) => !currentProjectId || projectId === currentProjectId;
  const reqProject = Object.fromEntries(ALL_REQS.map((r) => [r.id, r.projectId]));
  const groups = [
    ['Requirements', ALL_REQS
      .filter((r) => inScope(r.projectId) && matches(q, reqKey(r.id), r.title, r.description, r.acceptanceCriteria, r.epicTitle))
      .map((r) => ({ kind: 'req', id: r.id, title: r.title, meta: `${reqKey(r.id)} · ${r.epicTitle || ''}`, status: r.status }))],
    ['Test cases', searchTests
      .filter((t) => inScope(reqProject[t.requirementId]) &&
        matches(q, t.title, t.description, ...t.steps.flatMap((st) => [st.action, st.expectedResult])))
      .map((t) => ({ kind: 'test', id: t.id, reqId: t.requirementId, title: t.title, meta: `${reqKey(t.requirementId)} · ${t.steps.length} steps`, status: t.status }))],
    ['Sprints', ALL_SPRINTS
      .filter((s) => inScope(s.projectId) && matches(q, s.name, s.goal, s.projectName))
      .map((s) => ({ kind: 'sprint', id: s.id, title: s.name, meta: `${s.projectName}${s.goal ? ` · ${s.goal}` : ''}`, status: s.state }))],
    ['Epics', allEpics
      .filter((e) => inScope(e.projectId) && matches(q, e.title))
      .map((e) => ({ kind: 'epic', id: e.id, title: e.title, meta: e.projectName }))],
    ['Projects', allProjects
      .filter((p) => matches(q, p.name, p.description))
      .map((p) => ({ kind: 'project', id: p.id, title: p.name, meta: p.description || 'Project' }))],
  ];
  return groups.map(([label, items]) => [label, items.slice(0, 6)]).filter(([, items]) => items.length);
}

function renderSearch() {
  const q = searchInput.value.trim().toLowerCase();
  searchHits = [];
  if (!q) {
    searchResults.innerHTML = '<p class="sx-empty">Type to search titles, descriptions, acceptance criteria, test steps and ids like LIB-3.</p>';
    return;
  }
  const groups = findHits(q);
  if (!groups.length) {
    searchResults.innerHTML = `<p class="sx-empty">No results for “${escapeHtml(searchInput.value.trim())}”.</p>`;
    return;
  }
  searchResults.innerHTML = groups.map(([label, items]) => `
    <div class="sx-group" role="group" aria-label="${escapeHtml(label)}">
      <div class="lbl">${escapeHtml(label)}</div>
      ${items.map((hit) => {
        const i = searchHits.push(hit) - 1;
        return `<div class="sx-hit" role="option" id="sx-${i}" data-hit="${i}">
          ${hit.status ? statusIcon(hit.status) || '<span class="sx-dot"></span>' : '<span class="sx-dot"></span>'}
          <span class="sx-text"><span class="sx-title">${escapeHtml(hit.title)}</span><span class="sx-meta">${escapeHtml(hit.meta)}</span></span>
          ${hit.status && STATUS_LABEL[hit.status] ? `<span class="sx-kind">${escapeHtml(STATUS_LABEL[hit.status])}</span>` : ''}
        </div>`;
      }).join('')}
    </div>`).join('');
  searchResults.querySelectorAll('[data-hit]').forEach((el) => {
    el.onclick = () => goToHit(searchHits[Number(el.dataset.hit)]);
    el.onmousemove = () => highlightHit(Number(el.dataset.hit), false);
  });
  highlightHit(0);
}

function highlightHit(i, scroll = true) {
  if (!searchHits.length) return;
  searchActive = (i + searchHits.length) % searchHits.length;
  searchResults.querySelectorAll('[data-hit]').forEach((el) => {
    el.classList.toggle('active', Number(el.dataset.hit) === searchActive);
  });
  searchInput.setAttribute('aria-activedescendant', `sx-${searchActive}`);
  if (scroll) document.getElementById(`sx-${searchActive}`).scrollIntoView({ block: 'nearest' });
}

// (Kemal) wait until a module has drawn the element, then scroll to it and flash it
function flashWhenReady(selector) {
  let tries = 0;
  const timer = setInterval(() => {
    const el = document.querySelector(selector);
    if (el || ++tries > 30) {
      clearInterval(timer);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('flash');
      setTimeout(() => el.classList.remove('flash'), 1600);
    }
  }, 100);
}

// (Kemal) Open the page that shows the chosen result
async function goToHit(hit) {
  if (!hit) return;
  searchDlg.close();
  if (hit.kind === 'req') {
    location.hash = '#/requirements';
    openReqDetail(hit.id);
  } else if (hit.kind === 'test') {
    location.hash = '#/tests';
    const filter = document.getElementById('filterTestRequirement');
    filter.value = hit.reqId;
    filter.dispatchEvent(new Event('change'));
    flashWhenReady(`[data-test-id="${CSS.escape(hit.id)}"]`);
  } else if (hit.kind === 'sprint') {
    location.hash = '#/sprints';
    flashWhenReady(`[data-sprint-id="${CSS.escape(hit.id)}"]`);
  } else if (hit.kind === 'epic') {
    location.hash = '#/requirements';
    const filter = document.getElementById('filterEpic');
    filter.value = hit.id;
    filter.dispatchEvent(new Event('change'));
  } else if (hit.kind === 'project') {
    location.hash = '#/board';
    await selectProject(hit.id);
  }
}

searchInput.addEventListener('input', renderSearch);
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); highlightHit(searchActive + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); highlightHit(searchActive - 1); }
  else if (e.key === 'Enter') { e.preventDefault(); goToHit(searchHits[searchActive]); }
});
searchDlg.addEventListener('click', (e) => { if (e.target === searchDlg) searchDlg.close(); });

document.getElementById('searchBtn').onclick = openSearch;
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest('input, textarea, select, [contenteditable]');
  const ctrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
  if ((ctrlK || (e.key === '/' && !typing)) && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    openSearch();
  }
});
