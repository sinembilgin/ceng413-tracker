// FR-24 History (Traceability) view.
// One row per requirement. The X axis is event order (1..N), not clock time.
// The line colour is the requirement's status after each event; the hard part
// (the calculation) is in historyLanes.js -> buildLanes(). This file only draws.

// (Kemal)
const historyProjectEl = document.getElementById('historyProject');
const historyGraphEl = document.getElementById('historyGraph');
const historyCountEl = document.getElementById('historyCount');
const historyDetailEl = document.getElementById('historyDetail');

// (Kemal)
// Son çizilen hesap (buildLanes sonucu) ve seçili koşumun id'si
let historyModel = null;
let selectedRunId = null;

// (Kemal)
// Küçük yardımcı: metni textContent ile koy (innerHTML değil, XSS olmasın diye)
function textEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// (Kemal)
// Bir grid öğesi: sınıfı ve grid-column değeri
function gridItem(tag, className, column) {
  const el = textEl(tag, className);
  el.style.gridColumn = column;
  return el;
}

// (Kemal)
const CHECK_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
const CROSS_SVG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

// (Kemal)
// Test run düğümü: tıklanabilir bir <button>, ekran okuyucu için aria-label
function runNode(event) {
  const passed = event.status === 'passed';
  const btn = gridItem('button', `nd n-run ${passed ? 'n-pass' : 'n-fail'}`, nodeColumn(event.seq));
  btn.type = 'button';
  btn.dataset.run = event.id;
  btn.setAttribute('aria-label', `Run ${event.runNo}: ${event.title}, ${passed ? 'passed' : 'failed'}`);
  btn.innerHTML = passed ? CHECK_SVG : CROSS_SVG; // sabit SVG, kullanıcı verisi yok
  return btn;
}

// (Kemal)
// Bir requirement satırı: solda isim, sonra çizgi parçaları, en üstte düğümler
function laneRow(lane) {
  const row = textEl('div', 'hist-g hist-lane');

  const who = textEl('div', 'hist-who');
  const key = textEl('span', 'hist-key', reqKey(lane.id)); // reqKey: common.js (LIB-1 gibi)
  key.appendChild(textEl('i', `bg-${lane.status}`));
  who.appendChild(key);
  who.appendChild(textEl('b', '', lane.title));
  row.appendChild(who);

  for (const seg of lane.segments) {
    row.appendChild(gridItem('i', `seg s-${seg.status}`, segmentColumn(seg.from, seg.to)));
  }
  for (const node of lane.nodes) {
    if (node.type === 'requirement_created') row.appendChild(gridItem('i', 'nd n-new', nodeColumn(node.seq)));
    if (node.type === 'test_case_created') row.appendChild(gridItem('i', 'nd n-tc', nodeColumn(node.seq)));
    if (node.type === 'test_run') row.appendChild(runNode(node.event));
  }
  return row;
}

// (Kemal)
// Üst satır: "Requirement" başlığı, sprint etiketleri ve sağda "now"
function headRow(model) {
  const row = textEl('div', 'hist-g hist-head');
  row.appendChild(textEl('span', 'lbl', 'Requirement'));
  for (const s of model.sprints) {
    const flag = gridItem('span', 'flag', nodeColumn(s.seq));
    flag.textContent = s.title;
    row.appendChild(flag);
  }
  const now = gridItem('span', 'hist-now mono', `${2 * model.n} / span 2`);
  now.textContent = 'now';
  row.appendChild(now);
  return row;
}

// (Kemal)
// Sprint çizgileri: bütün satırların üstünden geçen kesik dikey çizgiler
function sprintLines(model) {
  const layer = textEl('div', 'hist-g hist-sprintlines');
  layer.setAttribute('aria-hidden', 'true');
  for (const s of model.sprints) layer.appendChild(gridItem('div', '', nodeColumn(s.seq)));
  return layer;
}

// (Kemal)
function formatTime(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

// (Kemal)
// Detay kartındaki bir satır: solda etiket, sağda değer
function detailRow(label, value) {
  const row = textEl('div', 'hist-row');
  row.appendChild(textEl('span', '', label));
  row.appendChild(textEl('span', '', value));
  return row;
}

// (Kemal)
// Sağdaki kart: seçili test koşumunun ayrıntıları + iki buton
function renderRunDetail() {
  historyDetailEl.replaceChildren();
  const event = historyModel && historyModel.events.find((e) => e.id === selectedRunId);
  if (!event) {
    historyDetailEl.appendChild(textEl('span', 'lbl', 'Test run'));
    historyDetailEl.appendChild(textEl('p', 'muted', 'No test runs yet. Run a test on the Test Runs page.'));
    return;
  }
  const lane = historyModel.lanes.find((l) => l.id === event.requirementId);

  const head = textEl('div', 'hist-detail-head');
  head.appendChild(textEl('span', 'lbl', `Test run #${event.runNo}`));
  head.insertAdjacentHTML('beforeend', statusBadge(event.status)); // common.js, sabit durum metni
  historyDetailEl.appendChild(head);
  historyDetailEl.appendChild(textEl('h2', '', event.title));
  historyDetailEl.appendChild(textEl('p', 'hist-note',
    event.run.notes || `${event.run.passedSteps} of ${event.run.totalSteps} steps passed.`));

  const rows = textEl('div');
  rows.appendChild(detailRow('Requirement', `${reqKey(event.requirementId)} ${event.requirementTitle}`));
  rows.appendChild(detailRow('Steps', `${event.run.passedSteps}/${event.run.totalSteps} passed`));
  rows.appendChild(detailRow('When', formatTime(event.at)));
  rows.appendChild(detailRow('Sprint', lane && lane.sprints.length ? lane.sprints.join(', ') : 'Not in a sprint'));
  historyDetailEl.appendChild(rows);

  const actions = textEl('div', 'hist-actions');
  const again = textEl('button', 'btn pri', 'Run again');
  again.type = 'button';
  again.addEventListener('click', () => goRunTest(event.testCaseId)); // requirements.js
  const open = textEl('button', 'btn', 'Open requirement');
  open.type = 'button';
  open.addEventListener('click', () => {
    location.hash = '#/requirements';
    openReqDetail(event.requirementId); // requirements.js
  });
  actions.append(again, open);
  historyDetailEl.appendChild(actions);
}

// (Kemal)
// Bir koşumu seç: halkayı o düğüme taşı ve kartı güncelle
function selectRun(runId) {
  selectedRunId = runId;
  historyGraphEl.querySelectorAll('.n-run').forEach((btn) => {
    btn.classList.toggle('is-selected', btn.dataset.run === runId);
  });
  renderRunDetail();
}

// (Kemal)
// Grafiği çiz. Sütun sayısını CSS değişkeni olarak veriyoruz: 2 yarım sütun x N olay
function renderHistory(data) {
  const model = buildLanes(data.events);
  historyModel = model;
  historyGraphEl.replaceChildren();
  historyCountEl.textContent = `${model.n} events · ${model.lanes.length} requirements`;

  if (model.n === 0) {
    historyGraphEl.appendChild(textEl('p', 'muted', 'No events yet. Add a requirement, a test case or a sprint.'));
    renderRunDetail();
    return;
  }

  historyGraphEl.style.setProperty('--hist-cols', 2 * model.n);
  historyGraphEl.style.setProperty('--hist-n', model.n);
  historyGraphEl.appendChild(headRow(model));
  for (const lane of model.lanes) historyGraphEl.appendChild(laneRow(lane));
  historyGraphEl.appendChild(sprintLines(model));

  // Seçili koşum bu projede yoksa en son koşumu seç
  const runs = model.events.filter((e) => e.type === 'test_run');
  const keep = runs.some((e) => e.id === selectedRunId);
  selectRun(keep ? selectedRunId : (runs.length ? runs[runs.length - 1].id : null));
}

// (Kemal)
// Veriyi çek ve çiz. Yüklenirken eski çizim soluk kalır (sayfa zıplamasın)
async function loadHistory() {
  const projRes = await fetch('/api/projects');
  if (!projRes.ok) return;
  const projectList = await projRes.json();

  // (Kemal) v2: start on the project chosen in the sidebar
  const prev = historyProjectEl.value || currentProjectId;
  historyProjectEl.replaceChildren();
  for (const p of projectList) {
    const option = document.createElement('option');
    option.value = p.id;
    option.textContent = p.name;
    historyProjectEl.appendChild(option);
  }
  if (projectList.some((p) => p.id === prev)) historyProjectEl.value = prev;

  if (projectList.length === 0) {
    historyCountEl.textContent = '';
    historyGraphEl.replaceChildren(textEl('p', 'muted', 'Create a project first.'));
    return;
  }

  historyGraphEl.classList.add('loading');
  const res = await fetch(`/api/projects/${encodeURIComponent(historyProjectEl.value)}/history`);
  historyGraphEl.classList.remove('loading');
  if (!res.ok) return;
  renderHistory(await res.json());
}

// (Kemal)
// History sekmesi açılınca güncel veriyi çek (başka sekmede test koşulmuş olabilir)
function loadHistoryIfVisible() {
  if (currentView() === 'history') loadHistory(); // currentView: nav.js
}

// (Kemal)
historyProjectEl.addEventListener('change', loadHistory);
// Tek dinleyici: grafikte bir test run düğümüne tıklanınca onu seç
historyGraphEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.n-run');
  if (btn) selectRun(btn.dataset.run);
});
document.getElementById('refreshHistoryBtn').addEventListener('click', loadHistory);
window.addEventListener('hashchange', loadHistoryIfVisible);

// (Kemal)
// Sayfa açılırken: önce projects.js'deki load() bitsin (LIB-1 gibi kısa id'ler orada hesaplanıyor),
// sonra History'yi çiz. sprints.js'deki loadBoard sarmalama ile aynı yöntem.
const loadBeforeHistory = load;
load = async function () {
  await loadBeforeHistory();
  loadHistoryIfVisible();
};
