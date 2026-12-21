// FR-18–24 Execution & Live Status UI

// (Arda)
const boardEpicFilterEl = document.getElementById('boardEpicFilter');
const boardSummaryEl = document.getElementById('boardSummary');
const colWaitingEl = document.getElementById('colWaiting');
const colFailedEl = document.getElementById('colFailed');
const colVerifiedEl = document.getElementById('colVerified');
const execTestSelectEl = document.getElementById('execTestSelect');
const execStepsContainerEl = document.getElementById('execStepsContainer');
const execNotesEl = document.getElementById('execNotes');
const submitRunBtnEl = document.getElementById('submitRunBtn');
const execHistoryListEl = document.getElementById('execHistoryList');

let execCasesCache = [];

// (Arda)
// (Kemal) v2 card: short id + priority bars, title, epic tag, one dot per test
function renderBoardColumn(container, items) {
  if (!items || items.length === 0) {
    container.innerHTML = '<p class="muted">None</p>';
    return;
  }
  container.innerHTML = items.map((item) => {
    const s = item.testSummary;
    let testsText = 'No tests';
    if (s.failed) testsText = `${s.failed} failed`;
    else if (s.passed && !s.notRun) testsText = `${s.passed} passed`;
    else if (s.total) testsText = s.passed ? `${s.passed} passed · ${s.notRun} not run` : 'Not run';
    return `
    <button type="button" class="board-item" data-board-req="${escapeHtml(item.id)}" title="Open details">
      <span class="bi-top"><span class="key">${escapeHtml(reqKey(item.id))}</span>${priorityTag(item.priority, false)}</span>
      <h3>${escapeHtml(item.title)}</h3>
      <span class="bi-foot">
        <span class="tag">${escapeHtml(item.epicTitle || item.epicId)}</span>
        <span class="bi-tests">${testDots(s)}${escapeHtml(testsText)}</span>
      </span>
    </button>`;
  }).join('');
  // (Kemal) click a card = open its details on the Requirements page
  container.querySelectorAll('[data-board-req]').forEach((card) => {
    card.onclick = () => {
      location.hash = '#/requirements';
      openReqDetail(card.dataset.boardReq);
    };
  });
}

// (Kemal)
// Big verification panel: % verified, one bar piece per requirement, and the 3 counts
function renderBoardSummary(data) {
  const sum = data.summary;
  const all = [...data.columns.verified, ...data.columns.failed, ...data.columns.waiting_for_tests];
  const tests = all.reduce((n, r) => n + r.testSummary.total, 0);
  const passing = all.reduce((n, r) => n + r.testSummary.passed, 0);
  const percent = sum.totalRequirements ? Math.round((sum.verified / sum.totalRequirements) * 100) : 0;
  const pieces = [
    ...Array(sum.verified).fill('verified'),
    ...Array(sum.failed).fill('failed'),
    ...Array(sum.waitingForTests).fill('waiting_for_tests'),
  ];
  boardSummaryEl.innerHTML = `
    <div class="p-head"><span class="lbl">Verification</span><span class="key">${tests} tests · ${passing} passing</span></div>
    <div class="big"><b>${percent}%</b><span>${sum.verified} of ${sum.totalRequirements} requirements verified</span></div>
    <div class="segbar" role="img" aria-label="${sum.verified} verified, ${sum.failed} failed, ${sum.waitingForTests} waiting for tests">
      ${pieces.length ? pieces.map((p) => `<i class="s-${p}"></i>`).join('') : '<i class="s-empty"></i>'}
    </div>
    <div class="legend-big">
      <span>${statusIcon('verified')}Verified <b>${sum.verified}</b></span>
      <span>${statusIcon('failed')}Failed <b>${sum.failed}</b></span>
      <span>${statusIcon('waiting_for_tests')}Waiting for tests <b>${sum.waitingForTests}</b></span>
    </div>`;
}

let boardUpdatedAt = null;

// (Arda)
async function loadBoard() {
  const prevEpic = boardEpicFilterEl.value;
  boardEpicFilterEl.innerHTML =
    '<option value="">All Epics</option>' +
    allEpics
      .filter((e) => !currentProjectId || e.projectId === currentProjectId)
      .map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.projectName)} — ${escapeHtml(e.title)}</option>`)
      .join('');
  if (allEpics.some((e) => e.id === prevEpic)) {
    boardEpicFilterEl.value = prevEpic;
  }

  await refreshKeys();
  const params = new URLSearchParams();
  // (Kemal) the project chosen in the sidebar
  if (currentProjectId) params.set('projectId', currentProjectId);
  if (boardEpicFilterEl.value) params.set('epicId', boardEpicFilterEl.value);
  // (Kemal) board'u seçili sprinte göre filtrele
  const sprintSelect = document.getElementById('boardSprintFilter');
  if (sprintSelect.value) params.set('sprintId', sprintSelect.value);
  const query = params.toString() ? `?${params}` : '';
  const res = await fetch('/api/board' + query);
  if (!res.ok) return;
  const data = await res.json();

  document.getElementById('countWaiting').textContent = data.summary.waitingForTests;
  document.getElementById('countFailed').textContent = data.summary.failed;
  document.getElementById('countVerified').textContent = data.summary.verified;

  renderBoardSummary(data);
  const project = allProjects.find((p) => p.id === currentProjectId);
  document.getElementById('boardLead').textContent =
    `Every requirement in ${project ? project.name : 'all projects'}, placed by its latest test results.`;

  renderBoardColumn(colWaitingEl, data.columns.waiting_for_tests);
  renderBoardColumn(colFailedEl, data.columns.failed);
  renderBoardColumn(colVerifiedEl, data.columns.verified);
  boardUpdatedAt = Date.now();
  showBoardUpdated();
}

// (Kemal)
// "Live": while the board is on screen it reloads itself every 15 seconds,
// so a test run recorded by a teammate shows up without pressing Refresh.
function showBoardUpdated() {
  if (!boardUpdatedAt) return;
  const sec = Math.round((Date.now() - boardUpdatedAt) / 1000);
  document.getElementById('boardUpdated').textContent =
    sec < 5 ? 'Live · updated just now' : `Live · updated ${sec}s ago`;
}
setInterval(() => {
  const boardVisible = document.getElementById('view-board').classList.contains('active');
  const dialogOpen = document.querySelector('dialog[open]');
  if (boardVisible && !dialogOpen && !document.hidden && Date.now() - (boardUpdatedAt || 0) > 15000) {
    loadBoard();
  } else {
    showBoardUpdated();
  }
}, 5000);

// (Arda)
async function loadExecutionTestCases() {
  const res = await fetch('/api/test-cases');
  if (!res.ok) return;
  execCasesCache = await res.json();

  const prevSelected = execTestSelectEl.value;
  if (execCasesCache.length === 0) {
    execTestSelectEl.innerHTML = '<option value="">Create a test case first</option>';
    submitRunBtnEl.disabled = true;
    renderExecutionSteps(null);
    renderExecutionHistory([]);
    return;
  }

  execTestSelectEl.innerHTML =
    '<option value="">Select a test case to run</option>' +
    execCasesCache
      .map((tc) => `<option value="${escapeHtml(tc.id)}">${escapeHtml(reqKey(tc.requirementId))} · ${escapeHtml(tc.title)} (${escapeHtml(STATUS_LABEL[tc.status] || tc.status)})</option>`)
      .join('');

  if (execCasesCache.some((tc) => tc.id === prevSelected)) {
    execTestSelectEl.value = prevSelected;
    const selected = execCasesCache.find((tc) => tc.id === prevSelected);
    renderExecutionSteps(selected);
    await loadExecutionHistory(prevSelected);
  } else {
    submitRunBtnEl.disabled = true;
    renderExecutionSteps(null);
    execHistoryListEl.innerHTML = '<span class="muted">Select a test case above to view its run history.</span>';
  }
}

// (Arda)
function renderExecutionSteps(testCase) {
  if (!testCase) {
    execStepsContainerEl.innerHTML = '<span class="muted">Select a test case above to enter step results.</span>';
    submitRunBtnEl.disabled = true;
    return;
  }

  submitRunBtnEl.disabled = false;
  execStepsContainerEl.innerHTML = testCase.steps.map((step) => `
    <div class="test-step" data-exec-step="${escapeHtml(step.id)}">
      <div class="row">
        <span class="st"><span class="num">${step.order}</span><span class="step-act">${escapeHtml(step.action)}</span></span>
        <select data-step-status aria-label="Step ${step.order} result" required>
          <option value="">Result</option>
          <option value="passed">Passed</option>
          <option value="failed">Failed</option>
        </select>
      </div>
      <div class="step-exp">→ Expected: ${escapeHtml(step.expectedResult)}</div>
      <input data-step-actual placeholder="Actual result / comment (optional)" />
    </div>
  `).join('');
}

// (Arda)
function renderExecutionHistory(runs) {
  if (!runs || runs.length === 0) {
    execHistoryListEl.innerHTML = '<span class="muted">No runs recorded for this test case yet.</span>';
    return;
  }

  execHistoryListEl.innerHTML = runs.map((run) => {
    const timeText = new Date(run.executedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return `
      <div class="test-step">
        <div class="row">
          <span>${statusBadge(run.status)}</span>
          <span class="key">${escapeHtml(timeText)}</span>
        </div>
        ${run.notes ? `<p class="small"><span class="muted">Notes:</span> ${escapeHtml(run.notes)}</p>` : ''}
        <ol class="test-step-list">
          ${run.stepResults.map((sr) => `
            <li>
              ${statusText(sr.status)} <span>${escapeHtml(sr.action)}</span>
              ${sr.actualResult ? `<span class="muted">(${escapeHtml(sr.actualResult)})</span>` : ''}
            </li>
          `).join('')}
        </ol>
      </div>
    `;
  }).join('');
}

// (Arda)
async function loadExecutionHistory(testCaseId) {
  if (!testCaseId) {
    execHistoryListEl.innerHTML = '<span class="muted">Select a test case above to view its run history.</span>';
    return;
  }
  const res = await fetch(`/api/test-cases/${encodeURIComponent(testCaseId)}/runs`);
  if (!res.ok) return;
  const runs = await res.json();
  renderExecutionHistory(runs);
}

// (Arda)
execTestSelectEl.onchange = async () => {
  const id = execTestSelectEl.value;
  const selected = execCasesCache.find((tc) => tc.id === id) || null;
  renderExecutionSteps(selected);
  await loadExecutionHistory(id);
};

boardEpicFilterEl.onchange = loadBoard;
// (Arda)
document.getElementById('refreshBoardBtn').onclick = async () => {
  await loadBoard();
  await loadExecutionTestCases();
};

// (Arda)
document.getElementById('testRunForm').onsubmit = async (ev) => {
  ev.preventDefault();
  const testCaseId = execTestSelectEl.value;
  if (!testCaseId) return;

  const stepResults = Array.from(
    execStepsContainerEl.querySelectorAll('[data-exec-step]')
  ).map((row) => ({
    stepId: row.dataset.execStep,
    status: row.querySelector('[data-step-status]').value,
    actualResult: row.querySelector('[data-step-actual]').value,
  }));

  submitRunBtnEl.disabled = true;
  try {
    const res = await fetch(`/api/test-cases/${encodeURIComponent(testCaseId)}/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stepResults,
        notes: execNotesEl.value,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Failed to record test run');
      return;
    }
    execNotesEl.value = '';
    await loadRequirements();
    await loadTestCases();
    await loadExecutionTestCases();
    await loadBoard();
  } finally {
    submitRunBtnEl.disabled = !execTestSelectEl.value;
  }
};

const baseLoadTestCases = loadTestCases;
// (Arda)
loadTestCases = async function () {
  await baseLoadTestCases();
  await loadExecutionTestCases();
  await loadBoard();
};
