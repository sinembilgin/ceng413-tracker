// FR-14–17 Sprints UI

// (Kemal)
const sprintsEl = document.getElementById('sprints');
const sprintProjectEl = document.getElementById('sprintProject');
const boardSprintFilterEl = document.getElementById('boardSprintFilter');

// (Kemal)
// Bir sonraki durum ve butonda yazacak metin
const NEXT_STATE = {
  planned: { state: 'active', label: 'Start sprint' },
  active: { state: 'closed', label: 'Close sprint' },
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

// (Kemal) v2: which sprint each requirement is in (open sprints win over closed ones),
// and every sprint with its details. Used by the requirements table, the board and the sidebar.
let SPRINT_OF_REQ = {};
let ALL_SPRINTS = [];

// (Kemal)
// Date helpers: "2026-12-15" -> Date at local midnight; whole days between two dates
const toDate = (value) => new Date(`${value}T00:00:00`);
const DAY_MS = 24 * 60 * 60 * 1000;
function todayDate() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// (Kemal)
// Sprint day counter: "Day 6 of 14" (null if the sprint has no dates)
function sprintDays(s) {
  if (!s.startDate || !s.endDate) return null;
  const total = Math.round((toDate(s.endDate) - toDate(s.startDate)) / DAY_MS) + 1;
  const day = Math.round((todayDate() - toDate(s.startDate)) / DAY_MS) + 1;
  return { total, day: Math.min(Math.max(day, 0), total) };
}

// (Kemal) one small block per day; days already passed are lit
function dayTicks(days, height) {
  if (!days) return '';
  return `<div class="ticks" style="height: ${height}px" role="img" aria-label="Day ${days.day} of ${days.total}">${
    Array.from({ length: days.total }, (_, i) => `<i class="${i < days.day ? 'on' : ''}"></i>`).join('')}</div>`;
}

// (Kemal)
// "15–28 Dec" (short form for cards and the timeline)
function shortRange(s) {
  if (!s.startDate) return '';
  const a = toDate(s.startDate);
  const b = s.endDate ? toDate(s.endDate) : null;
  const m = (d) => d.toLocaleDateString('en-GB', { month: 'short' });
  if (!b) return `${a.getDate()} ${m(a)}`;
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${m(b)}`;
  return `${a.getDate()} ${m(a)} – ${b.getDate()} ${m(b)}`;
}

// (Kemal)
// Timeline of this month: one row per project, one bar per sprint (Claude Design "Sprints — modern")
function renderTimeline(projects, sprints) {
  const el = document.getElementById('sprintTimeline');
  const today = todayDate();
  const y = today.getFullYear();
  const mo = today.getMonth();
  const daysInMonth = new Date(y, mo + 1, 0).getDate();
  const monthStart = new Date(y, mo, 1);
  const monthEnd = new Date(y, mo, daysInMonth);
  const col = (d) => Math.round((d - monthStart) / DAY_MS) + 2; // column 1 = project name

  const weekends = [];
  const days = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const wd = new Date(y, mo, d).getDay();
    if (wd === 0 || wd === 6) weekends.push(`<div class="weekend" style="grid-column: ${d + 1}; grid-row: 1"></div>`);
    days.push(`<div class="day ${d === today.getDate() ? 'today' : ''}"><span>${d}</span></div>`);
  }

  const rows = projects.map((p) => {
    const mine = sprints.filter((s) => s.projectId === p.id);
    const bars = mine
      .filter((s) => s.startDate && s.endDate && toDate(s.endDate) >= monthStart && toDate(s.startDate) <= monthEnd)
      .map((s) => {
        const from = col(new Date(Math.max(toDate(s.startDate), monthStart)));
        const to = col(new Date(Math.min(toDate(s.endDate), monthEnd))) + 1;
        const late = s.state === 'planned' && toDate(s.startDate) < today;
        return `<div class="bar b-${escapeHtml(s.state)}" style="grid-column: ${from} / ${to}" title="${escapeHtml(s.name)} · ${escapeHtml(shortRange(s))}">
          ${s.state === 'closed' ? statusIcon('verified', 14) : ''}${late ? `<span style="color: var(--amber)">${icon('warn')}</span>` : ''}
          <span style="font-weight: 600">${escapeHtml(s.name)}</span>${s.goal ? `<span>${escapeHtml(s.goal)}</span>` : ''}
          <span class="mono">${s.verified}/${s.total}</span></div>`;
      }).join('');
    return `<div class="tl trow"><div class="trow-name">${escapeHtml(p.name)}<span>${mine.length} sprint${mine.length === 1 ? '' : 's'}</span></div>${bars}</div>`;
  }).join('');

  const todayCol = today.getDate() + 1;
  el.innerHTML = `
    <div class="tl-head">
      <h2>${escapeHtml(today.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }))}</h2>
      <div class="legend">
        <span><i class="sw" style="background: var(--accent)"></i>Active</span>
        <span><i class="sw" style="border: 1px dashed var(--violet)"></i>Planned</span>
        <span><i class="sw" style="background: var(--border-3)"></i>Closed</span>
      </div>
    </div>
    <div class="tl-scroll"><div class="tl-box" style="--days: ${daysInMonth}">
      <div class="tl tl-bg" aria-hidden="true">${weekends.join('')}</div>
      <div class="tl tl-days"><span class="lbl">Project</span>${days.join('')}</div>
      ${rows || '<p class="muted" style="padding: 12px 0">No projects yet.</p>'}
      <div class="tl tl-now" aria-hidden="true"><div class="now-line" style="grid-column: ${todayCol}; grid-row: 1"><i></i></div></div>
    </div></div>`;
}

// (Kemal)
async function loadSprints() {
  const projRes = await fetch('/api/projects');
  if (!projRes.ok) return;
  const projects = await projRes.json();

  // Proje seçme kutusunu doldur (sidebar'daki proje; "All projects" ise önceki seçimi koru)
  const prevProject = currentProjectId || sprintProjectEl.value;
  sprintProjectEl.innerHTML = projects.length
    ? projects.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')
    : '<option value="">Create a project first</option>';
  if (projects.some((p) => p.id === prevProject)) sprintProjectEl.value = prevProject;

  const allSprints = [];
  const sprintOfReq = {};
  const addableOf = {};

  for (const p of projects) {
    const sRes = await fetch(`/api/projects/${encodeURIComponent(p.id)}/sprints`);
    const sprintList = await sRes.json();
    if (sprintList.length === 0) continue;

    // Bu projenin requirement'ları (ekleme kutusu için)
    const rRes = await fetch(`/api/requirements?projectId=${encodeURIComponent(p.id)}`);
    const projectReqs = rRes.ok ? await rRes.json() : [];

    for (const s of sprintList) {
      // Sprint detayı: içindeki requirement'lar + canlı durum
      const dRes = await fetch(`/api/sprints/${encodeURIComponent(s.id)}`);
      const detail = await dRes.json();
      const inSprint = new Set(detail.requirements.map((r) => r.id));
      addableOf[s.id] = projectReqs.filter((r) => !inSprint.has(r.id));
      // İlerleme: sprintteki requirement'ların kaçı verified
      const total = detail.requirements.length;
      const verified = detail.requirements.filter((r) => r.status === 'verified').length;
      const full = { ...s, projectName: p.name, requirements: detail.requirements, total, verified };
      allSprints.push(full);
      detail.requirements.forEach((r) => {
        const old = sprintOfReq[r.id];
        if (!old || old.state === 'closed') sprintOfReq[r.id] = full;
      });
    }
  }
  SPRINT_OF_REQ = sprintOfReq;
  ALL_SPRINTS = allSprints;

  // Only the sidebar's project (or all); active first, then planned, then closed
  const ORDER = { active: 0, planned: 1, closed: 2 };
  const shown = allSprints
    .filter((s) => !currentProjectId || s.projectId === currentProjectId)
    .sort((a, b) => ORDER[a.state] - ORDER[b.state] || String(b.startDate).localeCompare(String(a.startDate)));
  const shownProjects = projects.filter((p) => !currentProjectId || p.id === currentProjectId);

  const projectCount = new Set(shown.map((s) => s.projectId)).size;
  const activeCount = shown.filter((s) => s.state === 'active').length;
  document.getElementById('sprintsLead').textContent = shown.length
    ? `${shown.length} sprint${shown.length === 1 ? '' : 's'} across ${projectCount} project${projectCount === 1 ? '' : 's'} · ${activeCount} active`
    : 'No sprints yet. Add one with “New sprint”.';
  renderTimeline(shownProjects, shown);

  const today = todayDate();
  const cards = shown.map((s) => {
    const next = NEXT_STATE[s.state];
    const editable = s.state !== 'closed';
    const addable = addableOf[s.id] || [];
    const days = sprintDays(s);
    const percent = s.total ? Math.round((s.verified / s.total) * 100) : 0;
    const late = s.state === 'planned' && s.startDate && toDate(s.startDate) < today;

    let progress = '';
    if (s.state === 'active' && days) {
      const left = days.total - days.day;
      progress = `<div class="sc-prog"><div class="sc-prog-text"><span>Day ${days.day} of ${days.total}</span><span>${left} day${left === 1 ? '' : 's'} left</span></div>${dayTicks(days, 14)}</div>`;
    }
    progress += `<div class="sc-prog"><div class="sc-prog-text"><span>${s.verified} of ${s.total} verified</span><span class="mono">${percent}%</span></div>
      <div class="progress" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><span style="width: ${percent}%"></span></div></div>`;

    return `
      <article class="card sprint-card is-${escapeHtml(s.state)}" data-sprint-id="${escapeHtml(s.id)}">
        <div class="row">
          <div>
            <div class="sc-title"><h3>${escapeHtml(s.name)}</h3>${statusBadge(s.state)}</div>
            <div class="sc-meta">${escapeHtml(s.projectName)}${s.startDate ? ` · <span class="mono">${escapeHtml(shortRange(s))}</span>` : ''}</div>
          </div>
          ${next ? `<button type="button" class="${next.state === 'active' ? 'pri' : ''}" data-sprint-state="${escapeHtml(s.id)}" data-next="${next.state}">${icon(next.state === 'active' ? 'play' : 'check')}${next.label}</button>` : ''}
        </div>
        ${s.goal ? `<p class="sc-goal"><span>Goal:</span> ${escapeHtml(s.goal)}</p>` : ''}
        ${late ? `<div class="warn">${icon('warn')}<span>The planned start (${escapeHtml(formatRange(s.startDate))}) has passed. Start the sprint or move its dates.</span></div>` : ''}
        ${progress}
        <ul class="item-list">
          ${s.requirements.map((r) => `
            <li>
              ${statusIcon(r.status)}<span class="grow">${escapeHtml(r.title)}</span><span class="key">${escapeHtml(reqKey(r.id))}</span>
              ${editable ? `<button type="button" class="icon-btn icon-danger" data-sprint-remove="${escapeHtml(s.id)}" data-req="${escapeHtml(r.id)}" aria-label="Remove ${escapeHtml(r.title)} from ${escapeHtml(s.name)}" title="Remove from sprint">${icon('x')}</button>` : ''}
            </li>`).join('') || '<li class="muted">No requirements yet</li>'}
        </ul>
        ${editable && addable.length ? `
          <details class="add-inline">
            <summary>${icon('plus')}Add requirement</summary>
            <form data-sprint-add="${escapeHtml(s.id)}">
              <select name="requirementId" aria-label="Requirement to add">
                ${addable.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(reqKey(r.id))} · ${escapeHtml(r.title)}</option>`).join('')}
              </select>
              <button type="submit">Add to sprint</button>
            </form>
          </details>` : ''}
      </article>`;
  }).join('');

  sprintsEl.innerHTML = cards ? `<div class="sprint-cards">${cards}</div>` : '';

  // Board'daki sprint seçme kutusu
  const prevSprint = boardSprintFilterEl.value;
  boardSprintFilterEl.innerHTML =
    '<option value="">All Sprints</option>' +
    shown
      .map((s) => `<option value="${escapeHtml(s.id)}">${currentProjectId ? '' : `${escapeHtml(s.projectName)} — `}${escapeHtml(s.name)} (${escapeHtml(STATUS_LABEL[s.state])})</option>`)
      .join('');
  if (shown.some((s) => s.id === prevSprint)) boardSprintFilterEl.value = prevSprint;

  // Butonlara tıklama olayları
  sprintsEl.querySelectorAll('[data-sprint-state]').forEach((btn) => {
    btn.onclick = async () => {
      // A closed sprint cannot be opened again, so ask once on the button itself
      if (btn.dataset.next === 'closed' && !btn.dataset.sure) {
        btn.dataset.sure = 'yes';
        btn.innerHTML = `${icon('warn')}Click again to close`;
        return;
      }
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

  // v2: the sidebar, the board's sprint panel and the "Sprint" labels use this data too
  renderShell();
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
