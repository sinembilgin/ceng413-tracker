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
      <div class="row">
        <div>
          <strong>${escapeHtml(p.name)}</strong>
          ${p.description ? `<span>— ${escapeHtml(p.description)}</span>` : ''}
        </div>
        <div>
          <button data-rename="${escapeHtml(p.id)}">Rename</button>
          <button class="danger" data-archive="${escapeHtml(p.id)}">Archive</button>
        </div>
      </div>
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

  projectsEl.querySelectorAll('[data-rename]').forEach((btn) => {
    btn.onclick = async () => {
      const next = prompt('New project name:');
      if (!next || !next.trim()) return;
      await fetch(`/api/projects/${encodeURIComponent(btn.dataset.rename)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: next.trim() }),
      });
      load();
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
