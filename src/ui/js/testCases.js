// FR-09–13 Test Cases UI

// (Deniz)
const tcForm = document.getElementById('testCaseForm');
const tcRequirement = document.getElementById('tcRequirement');
const tcTitle = document.getElementById('tcTitle');
const tcDescription = document.getElementById('tcDescription');
const tcSteps = document.getElementById('tcSteps');
const tcFilter = document.getElementById('filterTestRequirement');
const testCasesEl = document.getElementById('testCases');

let allRequirements = [];
let editingTestId = null;
let draftSteps = [];

// (Deniz)
async function testApi(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

// (Deniz)
async function loadTestRequirements() {
  allRequirements = await testApi('/api/requirements');

  const previous = tcRequirement.value;
  const previousFilter = tcFilter.value;

  // (Kemal) v2: short id first, only the sidebar's project
  const options = allRequirements
    .filter((r) => !currentProjectId || r.projectId === currentProjectId)
    .map((r) =>
    `<option value="${escapeHtml(r.id)}">
      ${escapeHtml(reqKey(r.id))} · ${escapeHtml(r.epicTitle)} — ${escapeHtml(r.title)}
    </option>`
  ).join('');

  tcRequirement.innerHTML =
    '<option value="">Select a requirement</option>' + options;

  tcFilter.innerHTML =
    '<option value="">All Requirements</option>' + options;

  tcRequirement.value = previous;
  tcFilter.value = previousFilter;

  if (allRequirements.length === 0) {
    tcRequirement.innerHTML =
      '<option value="">Create a requirement first</option>';
  }

  if (tcFilter.selectedIndex < 0) {
    tcFilter.value = '';
  }

  document.getElementById('saveTestCase').disabled =
    allRequirements.length === 0;
}

// (Deniz)
function readTestSteps() {
  tcSteps.querySelectorAll('.test-step').forEach((row, index) => {
    draftSteps[index].action =
      row.querySelector('[data-action]').value;

    draftSteps[index].expectedResult =
      row.querySelector('[data-expected]').value;
  });
}

// (Deniz)
function renderTestSteps() {
  tcSteps.innerHTML = draftSteps.map((step, index) => `
    <div class="test-step">
      <div class="row">
        <span class="step-number">Step ${index + 1}</span>
        <div>
          <!-- (Kemal) small icon buttons; aria-label says what they do for screen readers -->
          <button type="button" class="icon-btn" data-up="${index}"
            aria-label="Move step up" title="Move up"
            ${index === 0 ? 'disabled' : ''}>↑</button>

          <button type="button" class="icon-btn" data-down="${index}"
            aria-label="Move step down" title="Move down"
            ${index === draftSteps.length - 1 ? 'disabled' : ''}>↓</button>

          <button type="button" class="icon-btn icon-danger" data-remove="${index}"
            aria-label="Remove step" title="Remove step"
            ${draftSteps.length === 1 ? 'disabled' : ''}>×</button>
        </div>
      </div>

      <textarea data-action rows="2"
        placeholder="Action" required>${escapeHtml(step.action)}</textarea>

      <textarea data-expected rows="2"
        placeholder="Expected Result" required>${escapeHtml(step.expectedResult)}</textarea>
    </div>
  `).join('');

  tcSteps.querySelectorAll('[data-up]').forEach((btn) => {
    btn.onclick = () => {
      readTestSteps();
      const i = Number(btn.dataset.up);

      if (i > 0) {
        [draftSteps[i - 1], draftSteps[i]] =
          [draftSteps[i], draftSteps[i - 1]];
      }

      renderTestSteps();
    };
  });

  tcSteps.querySelectorAll('[data-down]').forEach((btn) => {
    btn.onclick = () => {
      readTestSteps();
      const i = Number(btn.dataset.down);

      if (i < draftSteps.length - 1) {
        [draftSteps[i], draftSteps[i + 1]] =
          [draftSteps[i + 1], draftSteps[i]];
      }

      renderTestSteps();
    };
  });

  tcSteps.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.onclick = () => {
      readTestSteps();

      if (draftSteps.length > 1) {
        draftSteps.splice(Number(btn.dataset.remove), 1);
      }

      renderTestSteps();
    };
  });
}

// (Deniz)
function resetTestForm() {
  editingTestId = null;
  tcForm.reset();

  draftSteps = [
    { action: '', expectedResult: '' },
  ];

  document.getElementById('testFormHeading').textContent =
    'New Test Case';

  document.getElementById('saveTestCase').textContent =
    'Add Test Case';

  document.getElementById('cancelTestEdit')
    .classList.add('hidden');

  renderTestSteps();
}

// (Deniz)
document.getElementById('addTestStep').onclick = () => {
  readTestSteps();

  draftSteps.push({
    action: '',
    expectedResult: '',
  });

  renderTestSteps();
};

document.getElementById('cancelTestEdit').onclick =
  resetTestForm;

// (Deniz)
async function loadTestCases() {
  try {
    const query = tcFilter.value
      ? '?requirementId=' + encodeURIComponent(tcFilter.value)
      : '';

    const cases = await testApi('/api/test-cases' + query);

    if (cases.length === 0) {
      testCasesEl.innerHTML =
        '<p class="muted">No test cases found.</p>';
      return;
    }

    // (Kemal) v2: only the test cases of the project chosen in the sidebar
    const shown = cases.filter((item) => {
      const req = allRequirements.find((r) => r.id === item.requirementId);
      return !currentProjectId || (req && req.projectId === currentProjectId);
    });
    if (shown.length === 0) {
      testCasesEl.innerHTML = '<div class="panel pad"><p class="muted">No test cases found.</p></div>';
      return;
    }

    testCasesEl.innerHTML = shown.map((item) => {
      const requirement = allRequirements.find(
        (r) => r.id === item.requirementId
      );

      return `
        <div class="card tc-card" data-test-id="${escapeHtml(item.id)}">
          <div class="row">
            <div>
              <div class="tc-title">${escapeHtml(item.title)}</div>
              <div class="muted small">
                <span class="key">${escapeHtml(reqKey(item.requirementId))}</span>
                ${escapeHtml(requirement?.title || item.requirementId)}
              </div>
            </div>
            ${statusBadge(item.status)}
          </div>

          ${item.description
            ? `<p class="muted">${escapeHtml(item.description)}</p>`
            : ''}

          <div class="linked">
            <div class="linked-head"><span class="lbl">Test steps · ${item.steps.length}</span></div>
            <ol class="steps">
              ${item.steps.map((step, i) => `
                <li><span class="num">${i + 1}</span><div>
                  <div class="step-act">${escapeHtml(step.action)}</div>
                  <div class="step-exp">→ ${escapeHtml(step.expectedResult)}</div>
                </div></li>
              `).join('')}
            </ol>
          </div>

          <div class="tc-actions">
            <button type="button"
              data-edit-test="${escapeHtml(item.id)}">${icon('edit')}Edit</button>

            <!-- (Kemal) "Duplicate" = makes a new copy (clearer than "Copy") -->
            <button type="button"
              data-copy-test="${escapeHtml(item.id)}">${icon('copy')}Duplicate</button>

            <button type="button" class="danger"
              data-delete-test="${escapeHtml(item.id)}">${icon('trash')}Delete</button>
          </div>
        </div>
      `;
    }).join('');

    testCasesEl.querySelectorAll('[data-edit-test]')
      .forEach((btn) => {
        btn.onclick = async () => {
          try {
            const item = await testApi(
              '/api/test-cases/' +
              encodeURIComponent(btn.dataset.editTest)
            );

            editingTestId = item.id;
            tcRequirement.value = item.requirementId;
            tcTitle.value = item.title;
            tcDescription.value = item.description || '';

            draftSteps = item.steps.map((step) => ({
              ...step,
            }));

            document.getElementById('testFormHeading')
              .textContent = 'Edit Test Case';

            document.getElementById('saveTestCase')
              .textContent = 'Save Changes';

            document.getElementById('cancelTestEdit')
              .classList.remove('hidden');

            renderTestSteps();

            tcForm.scrollIntoView({
              behavior: 'smooth',
            });
          } catch (err) {
            alert(err.message);
          }
        };
      });

    testCasesEl.querySelectorAll('[data-copy-test]')
      .forEach((btn) => {
        btn.onclick = async () => {
          btn.disabled = true;

          try {
            await testApi(
              '/api/test-cases/' +
              encodeURIComponent(btn.dataset.copyTest) +
              '/copy',
              'POST'
            );

            await loadRequirements();
            await loadTestCases();
          } catch (err) {
            alert(err.message);
          } finally {
            btn.disabled = false;
          }
        };
      });

    // (Kemal) Delete asks once on the button itself (no browser pop-up):
    // 1st click -> "Click again to delete", 2nd click -> deletes.
    testCasesEl.querySelectorAll('[data-delete-test]')
      .forEach((btn) => {
        btn.onclick = async () => {
          if (!btn.dataset.sure) {
            btn.dataset.sure = 'yes';
            btn.innerHTML = icon('trash') + 'Click again to delete';
            return;
          }

          btn.disabled = true;

          try {
            await fetch('/api/test-cases/' + encodeURIComponent(btn.dataset.deleteTest), { method: 'DELETE' });
            await loadRequirements();
            await loadTestCases();
          } catch (err) {
            alert(err.message);
          }
        };
      });

  } catch (err) {
    testCasesEl.textContent =
      'Failed to load test cases: ' + err.message;
  }
}

// (Deniz)
tcForm.onsubmit = async (ev) => {
  ev.preventDefault();
  readTestSteps();

  const payload = {
    requirementId: tcRequirement.value,
    title: tcTitle.value.trim(),
    description: tcDescription.value.trim(),
    steps: draftSteps,
  };

  if (!payload.requirementId) {
    alert('Please select a requirement.');
    return;
  }

  const saveButton =
    document.getElementById('saveTestCase');

  saveButton.disabled = true;

  try {
    if (editingTestId) {
      await testApi(
        '/api/test-cases/' +
        encodeURIComponent(editingTestId),
        'PATCH',
        payload
      );
    } else {
      await testApi(
        '/api/test-cases',
        'POST',
        payload
      );
    }

    resetTestForm();
    await loadRequirements();
    await loadTestCases();

  } catch (err) {
    alert(err.message);
  } finally {
    saveButton.disabled =
      allRequirements.length === 0;
  }
};

tcFilter.onchange = loadTestCases;

// (Deniz)
async function refreshTestSection() {
  try {
    await loadTestRequirements();
    await loadTestCases();
  } catch (err) {
    testCasesEl.textContent = err.message;
  }
}

resetTestForm();
