// FR-01–04 Projects & Epics UI

// (Sinem)
const projectsEl = document.getElementById('projects');

// Send a change to the API. Returns the saved item, or null after showing the error
// (403 already has its own message in auth.js)
async function saveItem(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  if (res.status !== 403) alert(data.error || 'Could not save');
  return null;
}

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
      <!-- (Kemal) name on the left, Edit / Archive in the top-right corner of the card -->
      <div class="card-head">
        <span class="proj-avatar" aria-hidden="true">${escapeHtml(p.name.charAt(0).toUpperCase())}</span>
        <strong>${escapeHtml(p.name)}</strong>
        <!-- icon-only buttons; title = tooltip on hover, aria-label = name for screen readers -->
        <button class="icon-btn" data-rename="${escapeHtml(p.id)}"
          title="Edit project" aria-label="Edit project">${icon('edit')}</button>
        <button class="icon-btn icon-danger" data-archive="${escapeHtml(p.id)}"
          title="Archive project" aria-label="Archive project">${icon('archive')}</button>
      </div>
      ${p.description ? `<p class="muted">${escapeHtml(p.description)}</p>` : ''}
      <div class="proj-stats"><span><b>${epics.length}</b> epics</span><span><b>${reqs.length}</b> requirements</span><span><b>${verified}</b> verified</span></div>
      <ul class="epics">
        ${epics.map((e) => `<li><span class="grow">${escapeHtml(e.title)}</span>${priorityTag(e.priority)}
          <button type="button" class="icon-btn" data-edit-epic="${escapeHtml(e.id)}" title="Edit epic" aria-label="Edit epic ${escapeHtml(e.title)}">${icon('edit')}</button></li>`).join('')}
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

  // (Kemal) Edit project: fill the modal with the current values and open it
  projectsEl.querySelectorAll('[data-rename]').forEach((btn) => {
    btn.onclick = () => {
      const project = allProjects.find((p) => p.id === btn.dataset.rename);
      renameForm.dataset.id = project.id;
      document.getElementById('renameName').value = project.name;
      document.getElementById('renameDesc').value = project.description || '';
      openModal('dlgRename');
    };
  });

  // Edit epic: same idea, title and priority
  projectsEl.querySelectorAll('[data-edit-epic]').forEach((btn) => {
    btn.onclick = () => {
      const epic = allEpics.find((e) => e.id === btn.dataset.editEpic);
      epicForm.dataset.id = epic.id;
      document.getElementById('epicTitle').value = epic.title;
      document.getElementById('epicPriority').value = epic.priority;
      openModal('dlgEpic');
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
  const project = await saveItem('/api/projects', 'POST', {
    name: document.getElementById('projName').value,
    description: document.getElementById('projDesc').value,
  });
  if (!project) return; // not saved: keep the form open
  ev.target.reset();
  await load();
  await selectProject(project.id); // continue in the new project (js/shell.js)
};

// (Kemal) Saves the new name and description; reset() closes the modal (see modal.js)
const renameForm = document.getElementById('renameForm');
renameForm.onsubmit = async (ev) => {
  ev.preventDefault();
  const saved = await saveItem(`/api/projects/${encodeURIComponent(renameForm.dataset.id)}`, 'PATCH', {
    name: document.getElementById('renameName').value,
    description: document.getElementById('renameDesc').value,
  });
  if (!saved) return;
  renameForm.reset();
  load();
};

// Saves the epic's title and priority
const epicForm = document.getElementById('epicForm');
epicForm.onsubmit = async (ev) => {
  ev.preventDefault();
  const saved = await saveItem(`/api/epics/${encodeURIComponent(epicForm.dataset.id)}`, 'PATCH', {
    title: document.getElementById('epicTitle').value,
    priority: document.getElementById('epicPriority').value,
  });
  if (!saved) return;
  epicForm.reset();
  load();
};
