// (Kemal) v2 sidebar ("shell"): project switcher, menu counts, active sprint card,
// breadcrumbs, the board's sprint panel and the "/" search shortcut.
// It only reads data the other modules already loaded (allProjects, allEpics, ALL_REQS, ALL_SPRINTS).

const projectSwitchEl = document.getElementById('projectSwitch');

// (Kemal)
// Fill the switcher; called by projects.js after the project list loads
function renderProjectSwitch() {
  if (currentProjectId && !allProjects.some((p) => p.id === currentProjectId)) {
    currentProjectId = ''; // the saved project was archived
    localStorage.removeItem('trackerProject');
  }
  projectSwitchEl.innerHTML = '<option value="">All projects</option>' +
    allProjects.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('');
  projectSwitchEl.value = currentProjectId;
  renderProjectBox();
}

// (Kemal) the visible box: first letter, name, "3 epics · 6 requirements"
function renderProjectBox() {
  const project = allProjects.find((p) => p.id === currentProjectId);
  const epics = allEpics.filter((e) => !currentProjectId || e.projectId === currentProjectId).length;
  const reqs = ALL_REQS.filter((r) => !currentProjectId || r.projectId === currentProjectId).length;
  document.getElementById('projAvatar').textContent = project ? project.name.charAt(0).toUpperCase() : '∗';
  document.getElementById('projName').textContent = project ? project.name : 'All projects';
  document.getElementById('projMeta').textContent =
    `${epics} epic${epics === 1 ? '' : 's'} · ${reqs} requirement${reqs === 1 ? '' : 's'}`;
  document.querySelectorAll('[data-crumb-project]').forEach((el) => {
    el.textContent = project ? project.name : 'All projects';
  });
}

// (Kemal)
// Choosing another project reloads every page for that project
async function selectProject(id) {
  currentProjectId = id;
  if (id) localStorage.setItem('trackerProject', id);
  else localStorage.removeItem('trackerProject');
  projectSwitchEl.value = id;
  renderProjectBox();
  // filters that belong to the old project make no sense any more
  document.getElementById('filterEpic').value = '';
  document.getElementById('boardEpicFilter').value = '';
  document.getElementById('boardSprintFilter').value = '';
  const historySelect = document.getElementById('historyProject');
  if (id && [...historySelect.options].some((o) => o.value === id)) {
    historySelect.value = id;
    historySelect.dispatchEvent(new Event('change'));
  }
  populateEpicSelects();
  await loadRequirements(); // also reloads sprints (js/sprints.js)
  await loadTestCases();    // also reloads test runs and the board (js/execution.js)
  document.querySelectorAll('.proj-card').forEach((card) => {
    card.classList.toggle('is-current', card.dataset.projectId === id);
  });
}
projectSwitchEl.onchange = () => selectProject(projectSwitchEl.value);

// (Kemal)
// After sprints load: menu counts, sidebar sprint card, board sprint panel, sprint labels
async function renderShell() {
  const inScope = (x) => !currentProjectId || x.projectId === currentProjectId;
  const reqs = ALL_REQS.filter(inScope);
  const sprints = ALL_SPRINTS.filter(inScope);
  const reqIds = new Set(reqs.map((r) => r.id));

  document.getElementById('navCountProjects').textContent = allProjects.length || '';
  document.getElementById('navCountRequirements').textContent = reqs.length || '';
  document.getElementById('navCountSprints').textContent = sprints.length || '';
  const tRes = await fetch('/api/test-cases');
  if (tRes.ok) {
    const tests = (await tRes.json()).filter((t) => reqIds.has(t.requirementId));
    document.getElementById('navCountTests').textContent = tests.length || '';
  }
  renderProjectBox();

  // "Backlog" / "Sprint 2" under each requirement title
  document.querySelectorAll('[data-sprint-of]').forEach((el) => {
    el.textContent = sprintNameOf(el.dataset.sprintOf);
  });

  // Sidebar card: the active sprint of the chosen project (or the first active one)
  const active = sprints.find((s) => s.state === 'active');
  const mini = document.getElementById('miniSprint');
  if (active) {
    const days = sprintDays(active);
    mini.innerHTML = `
      <div class="mini-head"><span class="lbl">${escapeHtml(active.name)}</span>${days ? `<span class="mini-day">Day ${days.day}/${days.total}</span>` : ''}</div>
      <div class="mini-goal">${escapeHtml(active.goal || active.projectName)}</div>
      ${dayTicks(days, 6)}
      <div class="small muted">${active.verified} of ${active.total} verified</div>`;
    mini.classList.remove('hidden');
  } else {
    mini.classList.add('hidden');
  }
  renderBoardSprintPanel();
}

// (Kemal)
// Board, right panel: the sprint picked in the board filter, otherwise the active sprint
function renderBoardSprintPanel() {
  const el = document.getElementById('boardSprintPanel');
  const picked = document.getElementById('boardSprintFilter').value;
  const sprint = ALL_SPRINTS.find((s) => s.id === picked) ||
    ALL_SPRINTS.find((s) => s.state === 'active' && (!currentProjectId || s.projectId === currentProjectId));
  if (!sprint) {
    el.innerHTML = '<div class="p-head"><span class="lbl">Active sprint</span></div><p class="muted">No active sprint. Start one on the Sprints page.</p>';
    return;
  }
  const days = sprintDays(sprint);
  el.innerHTML = `
    <div class="p-head"><span class="lbl">${picked ? 'Selected sprint' : 'Active sprint'}</span>${statusBadge(sprint.state)}</div>
    <div><div class="sp-name">${escapeHtml(sprint.name)}</div><div class="sp-goal">${escapeHtml(sprint.goal || sprint.projectName)}</div></div>
    ${days ? `<div class="sc-prog"><div class="sc-prog-text"><span>Day ${days.day} of ${days.total}</span><span class="mono">${escapeHtml(shortRange(sprint))}</span></div>${dayTicks(days, 18)}</div>` : ''}
    <div class="sp-foot">${statusIcon(sprint.verified === sprint.total && sprint.total ? 'verified' : 'waiting_for_tests')}${sprint.verified} of ${sprint.total} requirements verified</div>`;
}

// (Kemal)
// Search: the sidebar button and the "/" key jump to the requirements search box
function focusSearch() {
  location.hash = '#/requirements';
  setTimeout(() => document.getElementById('filterSearch').focus(), 0);
}
document.getElementById('searchBtn').onclick = focusSearch;
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest('input, textarea, select, [contenteditable]');
  if (e.key === '/' && !typing && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    focusSearch();
  }
});
