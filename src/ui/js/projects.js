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

  for (const p of projects) {
    const epicsRes = await fetch(`/api/projects/${encodeURIComponent(p.id)}/epics`);
    const epics = await epicsRes.json();
    epics.forEach((e) => allEpics.push({ id: e.id, title: e.title, projectName: p.name }));

    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <!-- (Kemal) name on the left, Rename / Archive in the top-right corner of the card -->
      <div class="card-head">
        <strong>${escapeHtml(p.name)}</strong>
        <!-- icon-only buttons; title = tooltip on hover, aria-label = name for screen readers -->
        <button class="icon-btn" data-rename="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}"
          title="Rename project" aria-label="Rename project">${icon('edit')}</button>
        <button class="icon-btn icon-danger" data-archive="${escapeHtml(p.id)}"
          title="Archive project" aria-label="Archive project">${icon('archive')}</button>
      </div>
      ${p.description ? `<p class="muted">${escapeHtml(p.description)}</p>` : ''}
      <ul class="epics">
        ${epics.map((e) => `<li>${escapeHtml(e.title)} <em>(${escapeHtml(e.priority)})</em></li>`).join('')}
      </ul>
      <!-- (Kemal) form stays hidden until "+ Add epic" is clicked -->
      <details class="add-inline">
        <summary>+ Add epic</summary>
        <form class="epics" data-epic-form="${escapeHtml(p.id)}">
          <input name="title" placeholder="New epic title" required />
          <select name="priority">
            <option value="medium">medium</option>
            <option value="high">high</option>
            <option value="low">low</option>
          </select>
          <button type="submit">Add Epic</button>
        </form>
      </details>
    `;
    projectsEl.appendChild(card);
  }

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

  populateEpicSelects();
  await loadRequirements();
  await refreshTestSection();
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
