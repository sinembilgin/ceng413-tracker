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

  // Only the epics of the project chosen in the sidebar, so a new requirement
  // cannot land in another project by mistake
  const epics = allEpics.filter((e) => !currentProjectId || e.projectId === currentProjectId);
  if (epics.length === 0) {
    reqEpicEl.innerHTML = `<option value="">${currentProjectId ? 'Add an epic to this project first' : 'Create a project and epic first'}</option>`;
  } else {
    reqEpicEl.innerHTML = epics
      .map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.projectName)} — ${escapeHtml(e.title)}</option>`)
      .join('');
    if (epics.some((e) => e.id === prevCreate)) reqEpicEl.value = prevCreate;
  }

  filterEpicEl.innerHTML =
    '<option value="">Epic</option>' +
    epics
      .map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.projectName)} — ${escapeHtml(e.title)}</option>`)
      .join('');
  if (epics.some((e) => e.id === prevFilter)) filterEpicEl.value = prevFilter;
}

// (Kemal) v2: the requirement whose details panel is open (null = closed)
let selectedReqId = null;
const reqDetailEl = document.getElementById('reqDetail');
const editReqForm = document.getElementById('editReqForm');

// (İlayda)
async function loadRequirements() {
  // (Kemal) short ids like "LIB-3" for every requirement (common.js)
  const everything = await refreshKeys();
  const inScope = everything.filter((r) => !currentProjectId || r.projectId === currentProjectId);

  const params = new URLSearchParams();
  // (Kemal) the project chosen in the sidebar
  if (currentProjectId) params.set('projectId', currentProjectId);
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
  // oldest first, so LIB-1, LIB-2 ... go down the table in order
  list.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

  // (Kemal) heading text: "6 requirements across Accounts, Catalog and Borrowing."
  const epicNames = [...new Set(inScope.map((r) => r.epicTitle).filter(Boolean))];
  const epicText = epicNames.length > 1
    ? `${epicNames.slice(0, -1).join(', ')} and ${epicNames[epicNames.length - 1]}`
    : epicNames[0] || '';
  document.getElementById('reqLead').textContent = inScope.length
    ? `${inScope.length} requirement${inScope.length === 1 ? '' : 's'}${epicText ? ` across ${epicText}` : ''}.`
    : 'No requirements yet. Add one with “New requirement”.';
  document.getElementById('reqShowing').textContent = `Showing ${list.length} of ${inScope.length}`;

  if (list.length === 0) {
    requirementsEl.innerHTML = '<div class="panel pad"><p class="muted">No requirements found.</p></div>';
    closeReqDetail();
    return;
  }

  // (Kemal) A compact table; clicking a row opens the details panel on the right.
  const table = document.createElement('table');
  table.className = 'data-table';
  table.innerHTML = `
    <thead>
      <tr><th style="width: 11%">ID</th><th style="width: 39%">Requirement</th><th style="width: 13%">Priority</th><th style="width: 22%">Status</th><th style="width: 15%">Tests</th></tr>
    </thead>
    <tbody></tbody>`;
  const tbody = table.querySelector('tbody');

  for (const item of list) {
    const sum = item.testSummary || { passed: 0, failed: 0, notRun: 0 };
    const total = (sum.passed || 0) + (sum.failed || 0) + (sum.notRun || 0);
    const row = document.createElement('tr');
    row.dataset.infoReq = item.id;
    row.className = 'clickable';
    row.tabIndex = 0;
    row.innerHTML = `
      <td class="key">${escapeHtml(reqKey(item.id))}</td>
      <td>
        <div class="req-title">${escapeHtml(item.title)}</div>
        <div class="req-sub">${escapeHtml(item.epicTitle || '')} · <span data-sprint-of="${escapeHtml(item.id)}">${escapeHtml(sprintNameOf(item.id))}</span></div>
      </td>
      <td>${priorityTag(item.priority)}</td>
      <td>${statusText(item.status)}</td>
      <td><span class="dots">${testDots(sum)}<span class="key" style="margin-left: 5px">${sum.passed || 0}/${total}</span></span></td>`;
    tbody.appendChild(row);
  }
  requirementsEl.innerHTML = '';
  requirementsEl.appendChild(table);

  // (Kemal) row click or Enter = open the details panel
  requirementsEl.querySelectorAll('[data-info-req]').forEach((row) => {
    row.onclick = () => openReqDetail(row.dataset.infoReq);
    row.onkeydown = (e) => { if (e.key === 'Enter') openReqDetail(row.dataset.infoReq); };
  });

  // keep the same panel open after a refresh, if the row is still in the list
  if (selectedReqId && list.some((r) => r.id === selectedReqId)) openReqDetail(selectedReqId);
  else closeReqDetail();
}

// (Kemal)
// Sprint name for the small line under the title (filled from js/sprints.js)
function sprintNameOf(reqId) {
  const s = (typeof SPRINT_OF_REQ !== 'undefined') && SPRINT_OF_REQ[reqId];
  return s ? s.name : 'Backlog';
}

function closeReqDetail() {
  selectedReqId = null;
  reqDetailEl.classList.add('hidden');
  requirementsEl.querySelectorAll('tr.is-open').forEach((tr) => tr.classList.remove('is-open'));
}

// (Kemal)
// Details panel: status, priority, epic, sprint, description, acceptance criteria,
// linked tests with their steps, and the latest activity from the history API.
async function openReqDetail(id) {
  selectedReqId = id;
  requirementsEl.querySelectorAll('[data-info-req]').forEach((tr) => {
    tr.classList.toggle('is-open', tr.dataset.infoReq === id);
  });
  const [res, testsRes] = await Promise.all([
    fetch(`/api/requirements/${encodeURIComponent(id)}`),
    fetch(`/api/test-cases?requirementId=${encodeURIComponent(id)}`),
  ]);
  if (!res.ok || selectedReqId !== id) return;
  const item = await res.json();
  const tests = testsRes.ok ? await testsRes.json() : [];
  const sprint = (typeof SPRINT_OF_REQ !== 'undefined') && SPRINT_OF_REQ[id];

  const testsHtml = tests.length
    ? tests.map((t) => `
      <div class="linked">
        <div class="linked-head">${statusIcon(t.status)}<span>${escapeHtml(t.title)}</span><span class="muted">${escapeHtml(STATUS_LABEL[t.status] || t.status)}</span></div>
        <ol class="steps">
          ${t.steps.map((st, i) => `
            <li><span class="num">${i + 1}</span><div><div class="step-act">${escapeHtml(st.action)}</div><div class="step-exp">→ ${escapeHtml(st.expectedResult)}</div></div></li>`).join('')}
        </ol>
      </div>`).join('')
    : '<p class="muted small">No linked test cases yet.</p>';

  reqDetailEl.innerHTML = `
    <div class="rd-head">
      <span class="key">${escapeHtml(reqKey(id))}</span><span>· ${escapeHtml(item.epicTitle || '')}</span>
      <button type="button" class="icon-btn" data-close-detail aria-label="Close details">${icon('x')}</button>
    </div>
    <h2>${escapeHtml(item.title)}</h2>
    <div class="rd-props">
      <span>Status</span><span>${statusBadge(item.status)}</span>
      <span>Priority</span><span>${priorityTag(item.priority)}</span>
      <span>Epic</span><span>${escapeHtml(item.epicTitle || '')}</span>
      <span>Sprint</span><span>${sprint ? `<span class="st"><i class="dot" style="background: var(--accent-ink)"></i>${escapeHtml(sprint.name)}</span>` : '<span class="muted">Backlog</span>'}</span>
    </div>
    <div class="rd-sec">
      <span class="lbl">Description</span>
      <p class="pre">${item.description ? escapeHtml(item.description) : '<span class="muted">No description</span>'}</p>
    </div>
    <div class="rd-sec">
      <span class="lbl">Acceptance criteria</span>
      ${item.acceptanceCriteria
        ? `<div class="criteria"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="stroke: var(--accent-ink)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg><span class="pre">${escapeHtml(item.acceptanceCriteria)}</span></div>`
        : '<p class="muted small">No acceptance criteria</p>'}
    </div>
    <div class="rd-sec">
      <span class="lbl">Linked tests · ${tests.length}</span>
      ${testsHtml}
      <div class="rd-actions">
        ${tests.length ? `<button type="button" class="btn pri" data-run-test="${escapeHtml(tests[0].id)}">${icon('play')}Run test</button>` : ''}
        <button type="button" class="btn" data-edit-req="${escapeHtml(id)}">${icon('edit')}Edit</button>
      </div>
    </div>
    <div class="activity" id="reqActivity"><span class="lbl">Activity</span></div>`;
  reqDetailEl.classList.remove('hidden');

  reqDetailEl.querySelector('[data-close-detail]').onclick = closeReqDetail;
  reqDetailEl.querySelector('[data-edit-req]').onclick = () => openEditRequirement(item);
  const runBtn = reqDetailEl.querySelector('[data-run-test]');
  if (runBtn) runBtn.onclick = () => goRunTest(runBtn.dataset.runTest);

  // Activity: this requirement's events from the history API (newest first, 4 at most)
  const hRes = await fetch(`/api/projects/${encodeURIComponent(item.projectId)}/history`);
  if (!hRes.ok || selectedReqId !== id) return;
  const events = (await hRes.json()).events.filter((e) => e.requirementId === id).slice(0, 4);
  const ACT = { requirement_created: 'Requirement created', test_case_created: 'Test case added', test_run: 'Test run' };
  document.getElementById('reqActivity').insertAdjacentHTML('beforeend', events.map((e) => `
    <div class="act-row"><i class="dot"></i><span>${escapeHtml(ACT[e.type] || e.type)}${e.type === 'test_run' ? ` · ${escapeHtml(STATUS_LABEL[e.status] || e.status)}` : ''}</span>
    <span class="mono">${escapeHtml(new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</span></div>`).join(''));
}

// (Kemal) "Run test" jumps to the Test Runs page with that test already selected
function goRunTest(testCaseId) {
  location.hash = '#/runs';
  const select = document.getElementById('execTestSelect');
  select.value = testCaseId;
  select.dispatchEvent(new Event('change'));
}

// (İlayda) edit form, now in a modal (same fields and PATCH as before)
function openEditRequirement(item) {
  editReqForm.dataset.id = item.id;
  editReqForm.elements.epicId.innerHTML = allEpics
    .map((e) => `<option value="${escapeHtml(e.id)}" ${e.id === item.epicId ? 'selected' : ''}>${escapeHtml(e.projectName)} — ${escapeHtml(e.title)}</option>`)
    .join('');
  editReqForm.elements.title.value = item.title;
  editReqForm.elements.priority.value = item.priority;
  editReqForm.elements.description.value = item.description || '';
  editReqForm.elements.acceptanceCriteria.value = item.acceptanceCriteria || '';
  openModal('dlgEditRequirement');
}

editReqForm.onsubmit = async (ev) => {
  ev.preventDefault();
  const id = editReqForm.dataset.id;
  const res = await fetch(`/api/requirements/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      epicId: editReqForm.elements.epicId.value,
      title: editReqForm.elements.title.value,
      priority: editReqForm.elements.priority.value,
      description: editReqForm.elements.description.value,
      acceptanceCriteria: editReqForm.elements.acceptanceCriteria.value,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert(err.error || 'Failed to update requirement');
    return;
  }
  editReqForm.reset();
  await loadRequirements();
  await refreshTestSection();
};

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
