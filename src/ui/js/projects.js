// FR-01–04 Projects & Epics UI

// (Sinem)
const projectsEl = document.getElementById('projects');

// (Sinem)
async function load() {
  const res = await fetch('/api/projects');
  if (!res.ok) return;
  const projects = await res.json();
  projectsEl.innerHTML = '';
  allEpics = [];

  allProjects = projects;
  const epicsOf = {};
  for (const p of projects) {
    const epicsRes = await fetch(`/api/projects/${encodeURIComponent(p.id)}/epics`);
    const epics = await epicsRes.json();
    epicsOf[p.id] = epics;
    epics.forEach((e) => allEpics.push({ id: e.id, title: e.title, priority: e.priority, projectId: p.id, projectName: p.name }));
  }
  // (Kemal) requirement ids ("LIB-1") and counts per project
  await refreshKeys();
  renderProjectSwitch(); // js/shell.js

  if (projects.length === 0) {
    projectsEl.innerHTML = '<div class="panel pad"><p class="muted">No projects yet. Add one with “New project”.</p></div>';
  }

  for (const p of projects) {
    const epics = epicsOf[p.id];
    const reqs = ALL_REQS.filter((r) => r.projectId === p.id);
    const verified = reqs.filter((r) => r.status === 'verified').length;
    const card = document.createElement('div');
    card.className = `card proj-card ${p.id === currentProjectId ? 'is-current' : ''}`;
    card.dataset.projectId = p.id;
    card.innerHTML = `
      <!-- (Kemal) name on the left, Rename / Archive in the top-right corner of the card -->
      <div class="card-head">
        <span class="proj-avatar" aria-hidden="true">${escapeHtml(p.name.charAt(0).toUpperCase())}</span>
        <strong>${escapeHtml(p.name)}</strong>
        <!-- icon-only buttons; title = tooltip on hover, aria-label = name for screen readers -->
        <button class="icon-btn" data-rename="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}"
          title="Rename project" aria-label="Rename project">${icon('edit')}</button>
        <button class="icon-btn icon-danger" data-archive="${escapeHtml(p.id)}"
          title="Archive project" aria-label="Archive project">${icon('archive')}</button>
      </div>
      ${p.description ? `<p class="muted">${escapeHtml(p.description)}</p>` : ''}
      <div class="proj-stats"><span><b>${epics.length}</b> epics</span><span><b>${reqs.length}</b> requirements</span><span><b>${verified}</b> verified</span></div>
      <ul class="epics">
        ${epics.map((e) => `<li><span>${escapeHtml(e.title)}</span>${priorityTag(e.priority)}</li>`).join('')}
      </ul>
      <!-- (Kemal) form stays hidden until "+ Add epic" is clicked -->
      <details class="add-inline">
        <summary>${icon('plus')}Add epic</summary>
        <form class="epics" data-epic-form="${escapeHtml(p.id)}">
          <input name="title" placeholder="New epic title" required />
          <select name="priority" aria-label="Priority">
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="low">Low</option>
          </select>
          <button type="submit">Add epic</button>
        </form>
      </details>
      <!-- (Kemal) v2: focus the whole app on this project and open its board -->
      <button type="button" class="btn" data-open-project="${escapeHtml(p.id)}">${icon('board')}Open board</button>
    `;
    projectsEl.appendChild(card);
  }

  projectsEl.querySelectorAll('[data-open-project]').forEach((btn) => {
    btn.onclick = async () => {
      location.hash = '#/board';
      await selectProject(btn.dataset.openProject);
    };
  });

  projectsEl.querySelectorAll('[data-archive]').forEach((btn) => {
    btn.onclick = async () => {
      await fetch(`/api/projects/${encodeURIComponent(btn.dataset.archive)}/archive`, { method: 'POST' });
      load();
    };
  });

  // (Kemal) Rename: fill the modal with the current name and open it
  projectsEl.querySelectorAll('[data-rename]').forEach((btn) => {
    btn.onclick = () => {
      renameForm.dataset.id = btn.dataset.rename;
      document.getElementById('renameName').value = btn.dataset.name;
      openModal('dlgRename');
    };
  });

  projectsEl.querySelectorAll('[data-epic-form]').forEach((form) => {
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const id = form.dataset.epicForm;
      const title = form.elements.title.value;
      const priority = form.elements.priority.value;
      await fetch(`/api/projects/${encodeURIComponent(id)}/epics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, priority }),
      });
      load();
    };
  });

  await loadArchived();
  populateEpicSelects();
  await loadRequirements();
  await refreshTestSection();
}

// Archived projects under the active ones, each with a Restore button
async function loadArchived() {
  const res = await fetch('/api/projects?status=archived');
  if (!res.ok) return;
  const archived = await res.json();
  document.getElementById('archivedBox').classList.toggle('hidden', archived.length === 0);
  document.getElementById('archivedCount').textContent = archived.length;
  const listEl = document.getElementById('archivedProjects');
  listEl.innerHTML = archived.map((p) => `
    <div class="card proj-card">
      <div class="card-head">
        <span class="proj-avatar" aria-hidden="true">${escapeHtml(p.name.charAt(0).toUpperCase())}</span>
        <strong>${escapeHtml(p.name)}</strong>
      </div>
      ${p.description ? `<p class="muted">${escapeHtml(p.description)}</p>` : ''}
      <button type="button" class="btn" data-restore="${escapeHtml(p.id)}">${icon('refresh')}Restore</button>
    </div>`).join('');
  listEl.querySelectorAll('[data-restore]').forEach((btn) => {
    btn.onclick = async () => {
      await fetch(`/api/projects/${encodeURIComponent(btn.dataset.restore)}/restore`, { method: 'POST' });
      load();
    };
  });
}

// (Sinem)
document.getElementById('projectForm').onsubmit = async (ev) => {
  ev.preventDefault();
  await fetch('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: document.getElementById('projName').value,
      description: document.getElementById('projDesc').value,
    }),
  });
  ev.target.reset();
  load();
};

// (Kemal) Saves the new name; reset() closes the modal (see modal.js)
const renameForm = document.getElementById('renameForm');
renameForm.onsubmit = async (ev) => {
  ev.preventDefault();
  await fetch(`/api/projects/${encodeURIComponent(renameForm.dataset.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: document.getElementById('renameName').value.trim() }),
  });
  renameForm.reset();
  load();
};
