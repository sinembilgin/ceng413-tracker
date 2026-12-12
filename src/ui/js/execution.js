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
function renderBoardColumn(container, items) {
  if (!items || items.length === 0) {
    container.innerHTML = '<p class="muted">None</p>';
    return;
  }
  container.innerHTML = items.map((item) => `
    <div class="board-item">
      <strong>${escapeHtml(item.title)}</strong>
      <span class="badge">${escapeHtml(item.priority)}</span>
      <div class="muted">Epic: ${escapeHtml(item.epicTitle || item.epicId)}</div>
      <div class="muted">
        Tests: ${item.testSummary.total}
        (Pass: ${item.testSummary.passed}, Fail: ${item.testSummary.failed}, Not run: ${item.testSummary.notRun})
      </div>
    </div>
  `).join('');
}

// (Arda)
async function loadBoard() {
  const prevEpic = boardEpicFilterEl.value;
  boardEpicFilterEl.innerHTML =
    '<option value="">All Epics</option>' +
    allEpics
      .map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.projectName)} — ${escapeHtml(e.title)}</option>`)
      .join('');
  if (allEpics.some((e) => e.id === prevEpic)) {
    boardEpicFilterEl.value = prevEpic;
  }

  const params = new URLSearchParams();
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

  boardSummaryEl.textContent =
    `Total requirements: ${data.summary.totalRequirements} · ` +
    `Verified: ${data.summary.verified} · Failed: ${data.summary.failed} · Waiting: ${data.summary.waitingForTests}`;

  renderBoardColumn(colWaitingEl, data.columns.waiting_for_tests);
  renderBoardColumn(colFailedEl, data.columns.failed);
  renderBoardColumn(colVerifiedEl, data.columns.verified);
}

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
      .map((tc) => `<option value="${escapeHtml(tc.id)}">${escapeHtml(tc.title)} (${escapeHtml(tc.status)})</option>`)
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
        <span class="step-number">Step ${step.order}: ${escapeHtml(step.action)}</span>
        <select data-step-status>
          <option value="passed">passed</option>
          <option value="failed">failed</option>
        </select>
      </div>
      <div class="muted">Expected: ${escapeHtml(step.expectedResult)}</div>
      <input data-step-actual placeholder="Actual result / comment (optional)" style="width: 100%; box-sizing: border-box;" />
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
    const badgeClass = run.status === 'passed' ? 'badge-passed' : 'badge-failed';
    const timeText = new Date(run.executedAt).toLocaleString();
    return `
      <div class="test-step">
        <div class="row">
          <strong>Run Result: <span class="badge ${badgeClass}">${escapeHtml(run.status)}</span></strong>
          <span class="muted">${escapeHtml(timeText)}</span>
        </div>
        ${run.notes ? `<p>Notes: ${escapeHtml(run.notes)}</p>` : ''}
        <ol class="test-step-list">
          ${run.stepResults.map((sr) => `
            <li>
              <strong>${escapeHtml(sr.action)}</strong> →
              <span class="badge ${sr.status === 'passed' ? 'badge-passed' : 'badge-failed'}">${escapeHtml(sr.status)}</span>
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
