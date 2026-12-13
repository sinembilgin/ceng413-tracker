// FR-14–17 Sprints UI

// (Kemal)
const sprintsEl = document.getElementById('sprints');
const sprintProjectEl = document.getElementById('sprintProject');
const boardSprintFilterEl = document.getElementById('boardSprintFilter');

// (Kemal)
// Bir sonraki durum ve butonda yazacak metin
const NEXT_STATE = {
  planned: { state: 'active', label: 'Start Sprint' },
  active: { state: 'closed', label: 'Close Sprint' },
};

// (Kemal)
// Küçük yardımcı: JSON isteği at, hata varsa göster
async function sprintApi(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    alert(data.error || 'Request failed');
    return false;
  }
  return true;
}

// (Kemal)
// "2026-12-01", "2026-12-14" -> "1 – 14 Dec 2026" (shorter, does not break in the middle)
function formatRange(start, end) {
  const d = (value) => new Date(`${value}T00:00:00`);
  const opts = { day: 'numeric', month: 'short', year: 'numeric' };
  if (!end) return d(start).toLocaleDateString('en-GB', opts);
  const a = d(start);
  const b = d(end);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${a.getDate()} – ${b.toLocaleDateString('en-GB', opts)}`;
  }
  return `${a.toLocaleDateString('en-GB', opts)} – ${b.toLocaleDateString('en-GB', opts)}`;
}

// (Kemal)
async function loadSprints() {
  const projRes = await fetch('/api/projects');
  if (!projRes.ok) return;
  const projects = await projRes.json();

  // Proje seçme kutusunu doldur (önceki seçimi koru)
  const prevProject = sprintProjectEl.value;
  sprintProjectEl.innerHTML = projects.length
    ? projects.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')
    : '<option value="">Create a project first</option>';
  if (projects.some((p) => p.id === prevProject)) sprintProjectEl.value = prevProject;

  let html = '';
  const allSprints = [];

  for (const p of projects) {
    const sRes = await fetch(`/api/projects/${encodeURIComponent(p.id)}/sprints`);
    const sprintList = await sRes.json();
    if (sprintList.length === 0) continue;

    // Bu projenin requirement'ları (ekleme kutusu için)
    const rRes = await fetch(`/api/requirements?projectId=${encodeURIComponent(p.id)}`);
    const projectReqs = rRes.ok ? await rRes.json() : [];

    // Her proje kendi başlığı altında (iki projenin "Sprint 1"i karışmasın)
    html += `<section class="sprint-group"><h3>${escapeHtml(p.name)}</h3><div class="grid-cards wide-cards">`;

    for (const s of sprintList) {
      allSprints.push({ ...s, projectName: p.name });

      // Sprint detayı: içindeki requirement'lar + canlı durum
      const dRes = await fetch(`/api/sprints/${encodeURIComponent(s.id)}`);
      const detail = await dRes.json();
      const inSprint = new Set(detail.requirements.map((r) => r.id));
      const addable = projectReqs.filter((r) => !inSprint.has(r.id));
      const next = NEXT_STATE[s.state];
      const editable = s.state !== 'closed';
      // İlerleme: sprintteki requirement'ların kaçı verified
      const total = detail.requirements.length;
      const verified = detail.requirements.filter((r) => r.status === 'verified').length;
      const percent = total ? Math.round((verified / total) * 100) : 0;

      html += `
        <div class="card sprint-card ${s.state === 'active' ? 'is-active' : ''}">
          <div class="row">
            <div>
              <strong>${escapeHtml(s.name)}</strong>
              ${statusBadge(s.state)}
              ${s.startDate ? `<div class="muted">${escapeHtml(formatRange(s.startDate, s.endDate))}</div>` : ''}
              ${s.goal ? `<div>${escapeHtml(s.goal)}</div>` : ''}
            </div>
            <div>
              ${next ? `<button type="button" data-sprint-state="${escapeHtml(s.id)}" data-next="${next.state}">${icon(next.state === 'active' ? 'play' : 'check')}${next.label}</button>` : ''}
            </div>
          </div>
          <div class="progress-text muted">${verified} of ${total} verified</div>
          <div class="progress" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100">
            <span style="width: ${percent}%"></span>
          </div>
          <ul class="item-list">
            ${detail.requirements.map((r) => `
              <li>
                ${escapeHtml(r.title)} ${statusBadge(r.status)}
                ${editable ? `<button type="button" class="icon-btn icon-danger" data-sprint-remove="${escapeHtml(s.id)}" data-req="${escapeHtml(r.id)}" aria-label="Remove ${escapeHtml(r.title)} from sprint" title="Remove from sprint">×</button>` : ''}
              </li>`).join('') || '<li class="muted">No requirements yet</li>'}
          </ul>
          ${editable && addable.length ? `
            <details class="add-inline">
              <summary>+ Add requirement</summary>
              <form data-sprint-add="${escapeHtml(s.id)}">
                <select name="requirementId">
                  ${addable.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.title)}</option>`).join('')}
                </select>
                <button type="submit">Add to Sprint</button>
              </form>
            </details>` : ''}
        </div>`;
    }
    html += '</div></section>';
  }

  sprintsEl.innerHTML = html || '<p class="muted">No sprints yet.</p>';

  // Board'daki sprint seçme kutusu
  const prevSprint = boardSprintFilterEl.value;
  boardSprintFilterEl.innerHTML =
    '<option value="">All Sprints</option>' +
    allSprints
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.projectName)} — ${escapeHtml(s.name)} (${escapeHtml(s.state)})</option>`)
      .join('');
  if (allSprints.some((s) => s.id === prevSprint)) boardSprintFilterEl.value = prevSprint;

  // Butonlara tıklama olayları
  sprintsEl.querySelectorAll('[data-sprint-state]').forEach((btn) => {
    btn.onclick = async () => {
      const ok = await sprintApi(
        `/api/sprints/${encodeURIComponent(btn.dataset.sprintState)}/state`,
        'PATCH',
        { state: btn.dataset.next }
      );
      if (ok) await loadBoard();
    };
  });
  sprintsEl.querySelectorAll('[data-sprint-remove]').forEach((btn) => {
    btn.onclick = async () => {
      const ok = await sprintApi(
        `/api/sprints/${encodeURIComponent(btn.dataset.sprintRemove)}/requirements/${encodeURIComponent(btn.dataset.req)}`,
        'DELETE'
      );
      if (ok) await loadBoard();
    };
  });
  sprintsEl.querySelectorAll('[data-sprint-add]').forEach((form) => {
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const ok = await sprintApi(
        `/api/sprints/${encodeURIComponent(form.dataset.sprintAdd)}/requirements`,
        'POST',
        { requirementId: form.elements.requirementId.value }
      );
      if (ok) await loadBoard();
    };
  });
}

// (Kemal)
// Yeni sprint formu
document.getElementById('sprintForm').onsubmit = async (ev) => {
  ev.preventDefault();
  const body = { name: document.getElementById('sprintName').value };
  const goal = document.getElementById('sprintGoal').value;
  const startDate = document.getElementById('sprintStart').value;
  const endDate = document.getElementById('sprintEnd').value;
  if (goal) body.goal = goal;
  if (startDate) body.startDate = startDate;
  if (endDate) body.endDate = endDate;

  const ok = await sprintApi(
    `/api/projects/${encodeURIComponent(sprintProjectEl.value)}/sprints`,
    'POST',
    body
  );
  if (ok) {
    ev.target.reset();
    await loadBoard();
  }
};

boardSprintFilterEl.onchange = () => loadBoard();

// Board ya da requirement listesi yenilenince sprintler de yenilensin
const baseLoadBoard = loadBoard;
// (Kemal)
loadBoard = async function () {
  await baseLoadBoard();
  await loadSprints();
};
const baseLoadRequirements = loadRequirements;
// (Kemal)
loadRequirements = async function () {
  await baseLoadRequirements();
  await loadSprints();
};
