// FR-05–08 Requirements UI

// (İlayda)
const requirementsEl = document.getElementById('requirements');
const reqEpicEl = document.getElementById('reqEpic');
const filterEpicEl = document.getElementById('filterEpic');
const filterPriorityEl = document.getElementById('filterPriority');
const filterStatusEl = document.getElementById('filterStatus');
const filterSearchEl = document.getElementById('filterSearch');

// (İlayda)
function populateEpicSelects() {
  const prevCreate = reqEpicEl.value;
  const prevFilter = filterEpicEl.value;

  if (allEpics.length === 0) {
    reqEpicEl.innerHTML = '<option value="">Create a project and epic first</option>';
  } else {
    reqEpicEl.innerHTML = allEpics
      .map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.projectName)} — ${escapeHtml(e.title)}</option>`)
      .join('');
    if (allEpics.some((e) => e.id === prevCreate)) reqEpicEl.value = prevCreate;
  }

  filterEpicEl.innerHTML =
    '<option value="">All Epics</option>' +
    allEpics
      .map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.projectName)} — ${escapeHtml(e.title)}</option>`)
      .join('');
  if (allEpics.some((e) => e.id === prevFilter)) filterEpicEl.value = prevFilter;
}

// (İlayda)
async function loadRequirements() {
  const params = new URLSearchParams();
  if (filterEpicEl.value) params.set('epicId', filterEpicEl.value);
  if (filterPriorityEl.value) params.set('priority', filterPriorityEl.value);
  if (filterStatusEl.value) params.set('status', filterStatusEl.value);
  if (filterSearchEl.value.trim()) params.set('q', filterSearchEl.value.trim());

  const query = params.toString();
  const res = await fetch('/api/requirements' + (query ? `?${query}` : ''));
  if (!res.ok) {
    requirementsEl.innerHTML = '<p class="muted">Failed to load requirements.</p>';
    return;
  }

  const list = await res.json();
  requirementsEl.innerHTML = '';

  if (list.length === 0) {
    requirementsEl.innerHTML = '<p class="muted">No requirements found.</p>';
    return;
  }

  // (Kemal) A compact table instead of one big card per requirement.
  // Each requirement has 2 rows: the visible row, and a hidden row under it for Edit / Linked Tests.
  const table = document.createElement('table');
  table.className = 'data-table';
  table.innerHTML = `
    <thead>
      <tr><th>Requirement</th><th>Epic</th><th>Priority</th><th>Status</th><th>Tests</th><th></th></tr>
    </thead>
    <tbody></tbody>`;
  const tbody = table.querySelector('tbody');

  for (const item of list) {
    const epicOptions = allEpics
      .map(
        (e) =>
          `<option value="${escapeHtml(e.id)}" ${e.id === item.epicId ? 'selected' : ''}>${escapeHtml(e.projectName)} — ${escapeHtml(e.title)}</option>`
      )
      .join('');
    // (Kemal) project name comes from the epic list we already have
    const epic = allEpics.find((e) => e.id === item.epicId);
    const sum = item.testSummary || { passed: 0, failed: 0, notRun: 0 };
    const testsText = [
      sum.passed ? `${sum.passed} passed` : '',
      sum.failed ? `${sum.failed} failed` : '',
      sum.notRun ? `${sum.notRun} not run` : '',
    ].filter(Boolean).join(' · ') || 'No tests';

    const row = document.createElement('tr');
    // (Kemal) clicking the row (not its buttons) opens the details: description + acceptance criteria
    row.dataset.infoReq = item.id;
    row.className = 'clickable';
    row.title = 'Click to see details';
    row.innerHTML = `
      <td>
        <strong>${escapeHtml(item.title)}</strong>
        <div class="muted small">${escapeHtml(epic ? epic.projectName : '')}</div>
      </td>
      <td>${escapeHtml(item.epicTitle || item.epicId)}</td>
      <td>${priorityTag(item.priority)}</td>
      <td>${statusBadge(item.status)}</td>
      <td class="muted">${escapeHtml(testsText)}</td>
      <td class="actions">
        <button type="button" data-edit-req="${escapeHtml(item.id)}">${icon('edit')}Edit</button>
        <button type="button" data-tests-req="${escapeHtml(item.id)}">${icon('tests')}Tests</button>
      </td>`;
    tbody.appendChild(row);

    // (İlayda) edit form + linked tests box, unchanged, now inside the hidden row
    const detail = document.createElement('tr');
    detail.className = 'detail-row';
    detail.innerHTML = `<td colspan="6">
      <div class="box hidden" data-info-box="${escapeHtml(item.id)}">
        <strong>Description</strong>
        <p class="pre">${item.description ? escapeHtml(item.description) : '<span class="muted">No description</span>'}</p>
        <strong>Acceptance criteria</strong>
        <p class="pre">${item.acceptanceCriteria ? escapeHtml(item.acceptanceCriteria) : '<span class="muted">No acceptance criteria</span>'}</p>
      </div>
      <form class="box hidden" data-edit-form="${escapeHtml(item.id)}">
        <strong>Edit Requirement</strong>
        <select name="epicId">${epicOptions}</select>
        <input name="title" value="${escapeHtml(item.title)}" required />
        <select name="priority">
          <option value="high" ${item.priority === 'high' ? 'selected' : ''}>high</option>
          <option value="medium" ${item.priority === 'medium' ? 'selected' : ''}>medium</option>
          <option value="low" ${item.priority === 'low' ? 'selected' : ''}>low</option>
        </select>
        <input name="description" value="${escapeHtml(item.description)}" placeholder="Description" style="width: 100%; box-sizing: border-box;" />
        <textarea name="acceptanceCriteria" rows="2" placeholder="Acceptance criteria">${escapeHtml(item.acceptanceCriteria)}</textarea>
        <button type="submit">Save</button>
        <button type="button" data-cancel-edit="${escapeHtml(item.id)}">Cancel</button>
      </form>
      <div class="box hidden" data-tests-box="${escapeHtml(item.id)}"></div>
    </td>`;
    tbody.appendChild(detail);
  }
  requirementsEl.appendChild(table);

  // (Kemal) Show which row is open: the pressed button and the row get an "open" look
  // (aria-expanded is also read by screen readers). Called after every open/close.
  function syncOpenState(id) {
    const infoOpen = !requirementsEl.querySelector(`[data-info-box="${id}"]`).classList.contains('hidden');
    const editOpen = !requirementsEl.querySelector(`[data-edit-form="${id}"]`).classList.contains('hidden');
    const testsOpen = !requirementsEl.querySelector(`[data-tests-box="${id}"]`).classList.contains('hidden');
    const editBtn = requirementsEl.querySelector(`[data-edit-req="${id}"]`);
    editBtn.setAttribute('aria-expanded', String(editOpen));
    requirementsEl.querySelector(`[data-tests-req="${id}"]`).setAttribute('aria-expanded', String(testsOpen));
    const row = editBtn.closest('tr');
    const open = infoOpen || editOpen || testsOpen;
    row.classList.toggle('is-open', open);
    row.nextElementSibling.classList.toggle('is-open', open);
  }

  // (Kemal) row click = show/hide details (clicks on the Edit/Tests buttons are ignored here)
  requirementsEl.querySelectorAll('[data-info-req]').forEach((row) => {
    row.onclick = (e) => {
      if (e.target.closest('button')) return;
      const id = row.dataset.infoReq;
      requirementsEl.querySelector(`[data-info-box="${id}"]`).classList.toggle('hidden');
      syncOpenState(id);
    };
  });

  requirementsEl.querySelectorAll('[data-edit-req]').forEach((btn) => {
    btn.onclick = () => {
      const form = requirementsEl.querySelector(`[data-edit-form="${btn.dataset.editReq}"]`);
      form.classList.toggle('hidden');
      syncOpenState(btn.dataset.editReq);
    };
  });

  requirementsEl.querySelectorAll('[data-cancel-edit]').forEach((btn) => {
    btn.onclick = () => {
      const form = requirementsEl.querySelector(`[data-edit-form="${btn.dataset.cancelEdit}"]`);
      form.classList.add('hidden');
      syncOpenState(btn.dataset.cancelEdit);
    };
  });

  requirementsEl.querySelectorAll('[data-edit-form]').forEach((form) => {
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const id = form.dataset.editForm;
      const res = await fetch(`/api/requirements/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          epicId: form.elements.epicId.value,
          title: form.elements.title.value,
          priority: form.elements.priority.value,
          description: form.elements.description.value,
          acceptanceCriteria: form.elements.acceptanceCriteria.value,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || 'Failed to update requirement');
        return;
      }
      await loadRequirements();
      await refreshTestSection();
    };
  });

  requirementsEl.querySelectorAll('[data-tests-req]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.testsReq;
      const box = requirementsEl.querySelector(`[data-tests-box="${id}"]`);
      if (!box.classList.contains('hidden')) {
        box.classList.add('hidden');
        syncOpenState(id);
        return;
      }
      box.innerHTML = 'Loading...';
      box.classList.remove('hidden');
      syncOpenState(id);
      const res = await fetch(`/api/requirements/${encodeURIComponent(id)}`);
      if (!res.ok) {
        box.innerHTML = '<span class="muted">Failed to load linked tests.</span>';
        return;
      }
      const detail = await res.json();
      const tests = detail.linkedTests || [];
      if (tests.length === 0) {
        box.innerHTML = '<strong>Linked Tests:</strong> <span class="muted">No linked test cases yet.</span>';
      } else {
        box.innerHTML =
          '<strong>Linked Tests:</strong><ul>' +
          tests
            .map((t) => `<li>${escapeHtml(t.title)} ${statusBadge(t.status)}</li>`)
            .join('') +
          '</ul>';
      }
    };
  });
}

// (İlayda)
document.getElementById('requirementForm').onsubmit = async (ev) => {
  ev.preventDefault();
  const epicId = reqEpicEl.value;
  if (!epicId) {
    alert('Please create a project and epic first.');
    return;
  }
  const res = await fetch(`/api/epics/${encodeURIComponent(epicId)}/requirements`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: document.getElementById('reqTitle').value,
      priority: document.getElementById('reqPriority').value,
      description: document.getElementById('reqDesc').value,
      acceptanceCriteria: document.getElementById('reqCriteria').value,
    }),
  });
  if (!res.ok) {
    const err = await res.json();
    alert(err.error || 'Failed to add requirement');
    return;
  }
  ev.target.reset();
  await loadRequirements();
  await refreshTestSection();
};

filterEpicEl.onchange = loadRequirements;
filterPriorityEl.onchange = loadRequirements;
filterStatusEl.onchange = loadRequirements;
filterSearchEl.oninput = loadRequirements;
// (İlayda)
document.getElementById('clearFilters').onclick = () => {
  filterEpicEl.value = '';
  filterPriorityEl.value = '';
  filterStatusEl.value = '';
  filterSearchEl.value = '';
  loadRequirements();
};
