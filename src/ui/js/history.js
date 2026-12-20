// FR-24 History (Traceability) view.
// One row per requirement. The X axis is event order (1..N), not clock time.
// The line colour is the requirement's status after each event; the hard part
// (the calculation) is in historyLanes.js -> buildLanes(). This file only draws.

// (Kemal)
const historyProjectEl = document.getElementById('historyProject');
const historyGraphEl = document.getElementById('historyGraph');
const historyCountEl = document.getElementById('historyCount');
const historyDetailEl = document.getElementById('historyDetail');
const historyLogEl = document.getElementById('historyLog');
const historyMoreEl = document.getElementById('historyMore');
const historyInsightsEl = document.getElementById('historyInsights');
const LOG_FIRST = 8; // event log ilk kaç olayı gösterir
let showAllEvents = false;

// (Kemal)
// API'den gelen son veri, onun hesabı (buildLanes sonucu) ve seçili koşumun id'si
let historyData = null;
let historyModel = null;
let selectedRunId = null;

// (Kemal)
// Epic açık mı? { epicAdı: true/false }. Yoksa varsayılan: hepsi verified ise kapalı.
let epicOpen = {};
// "Problems only" açık mı? (verified olanları gizler)
let problemsOnly = false;
const CHEV_RIGHT = '<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const CHEV_DOWN = '<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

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
  const row = textEl('div', 'hist-g hist-lane kid');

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
// Epic başlığındaki aç/kapa butonu
function groupButton(group, open, subText) {
  const btn = textEl('button', 'gbtn');
  btn.type = 'button';
  btn.dataset.epic = group.epic;
  btn.setAttribute('aria-expanded', String(open));
  btn.innerHTML = open ? CHEV_DOWN : CHEV_RIGHT; // sabit SVG
  const text = textEl('span', 'gtext');
  text.appendChild(textEl('b', '', group.epic));
  if (subText) text.appendChild(textEl('span', 'gsub', subText));
  btn.appendChild(text);
  if (open) btn.appendChild(textEl('span', 'mono cntg', String(group.lanes.length)));
  return btn;
}

// (Kemal)
// Açık epic: sadece başlık satırı (altına requirement satırları gelir)
function groupHeadRow(group) {
  const row = textEl('div', 'hist-g hist-grp');
  const who = textEl('div', 'hist-who');
  who.appendChild(groupButton(group, true));
  row.appendChild(who);
  return row;
}

// (Kemal)
// Kapalı epic: tek satır. Çizgi = gruptaki en kötü durum, düğüm = sadece test run'lar
function groupClosedRow(group) {
  const row = textEl('div', 'hist-g hist-lane');
  const count = `${group.lanes.length} requirement${group.lanes.length === 1 ? '' : 's'}`;
  const state = group.status === 'ok' ? 'all verified' : `${group.lanes.filter((l) => l.status !== 'ok').length} need attention`;
  const who = textEl('div', 'hist-who');
  who.appendChild(groupButton(group, false, `${count} · ${state}`));
  row.appendChild(who);
  for (const seg of group.segments) {
    row.appendChild(gridItem('i', `seg s-${seg.status}`, segmentColumn(seg.from, seg.to)));
  }
  for (const node of group.runs) row.appendChild(runNode(node.event));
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
// Event log satırının solundaki küçük işaret ve tür yazısı (grafikteki düğümlerle aynı)
const FLAG_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>';
function logIcon(event) {
  const box = textEl('span', 'ei');
  if (event.type === 'sprint_created') box.innerHTML = FLAG_SVG;
  else if (event.type === 'requirement_created') box.appendChild(textEl('i', 'nd n-new'));
  else if (event.type === 'test_case_created') box.appendChild(textEl('i', 'nd n-tc'));
  else box.appendChild(textEl('i', `nd n-dot ${event.status === 'passed' ? 'bg-ok' : 'bg-bad'}`));
  return box;
}
function logKind(event) {
  if (event.type === 'test_run') return event.status === 'passed' ? 'Run passed' : 'Run failed';
  return { sprint_created: 'Sprint', requirement_created: 'Requirement', test_case_created: 'Test case' }[event.type];
}

// (Kemal)
// Altta event log: en yeni olay en üstte, önce 8 tane, butonla hepsi
function renderEventLog() {
  const newestFirst = [...historyModel.events].reverse();
  const shown = showAllEvents ? newestFirst : newestFirst.slice(0, LOG_FIRST);
  historyLogEl.replaceChildren();
  for (const event of shown) {
    const li = textEl('li', 'ev');
    li.appendChild(logIcon(event));
    li.appendChild(textEl('span', `ev-kind ${event.type === 'test_run' ? `ev-${event.status}` : ''}`, logKind(event)));
    li.appendChild(textEl('span', 'ev-title', event.type === 'sprint_created' ? `${event.title} created` : event.title));
    li.appendChild(textEl('span', 'mono idt', event.requirementId ? reqKey(event.requirementId) : '—'));
    li.appendChild(textEl('span', 'mono ev-time', new Date(event.at).toLocaleTimeString('en-GB')));
    historyLogEl.appendChild(li);
  }
  document.getElementById('historyLogDate').textContent = newestFirst.length
    ? new Date(newestFirst[0].at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
  const hidden = newestFirst.length - shown.length;
  historyMoreEl.hidden = newestFirst.length <= LOG_FIRST;
  historyMoreEl.textContent = hidden > 0 ? `Show ${hidden} earlier event${hidden === 1 ? '' : 's'}` : 'Show fewer';
}

// (Kemal)
// "A, B ve C" gibi okunur bir liste
function joinKeys(keys) {
  return keys.length <= 1 ? keys.join('') : `${keys.slice(0, -1).join(', ')} and ${keys[keys.length - 1]}`;
}

// (Kemal)
// "What the history says": historyInsights() listelerinden üç cümle
function renderInsights() {
  const { recovered, lastFailed, neverRun } = historyInsights(historyModel);
  const lines = [];

  if (recovered.length === 1) {
    const r = recovered[0];
    lines.push(['ok', `${reqKey(r.lane.id)} recovered.`, ` It failed at run ${r.failedRun} and passed again at run ${r.passedRun}.`]);
  } else if (recovered.length > 1) {
    lines.push(['ok', `${recovered.length} requirements recovered.`, ` ${joinKeys(recovered.map((r) => reqKey(r.lane.id)))} failed once and are verified now.`]);
  } else {
    lines.push(['ok', 'Nothing failed and then recovered.', '']);
  }

  if (lastFailed.length) {
    const keys = joinKeys(lastFailed.map((l) => reqKey(l.id)));
    lines.push(['bad', `${lastFailed.length} requirement${lastFailed.length === 1 ? '' : 's'} failed ${lastFailed.length === 1 ? 'its' : 'their'} latest run.`, ` ${keys} ${lastFailed.length === 1 ? 'needs' : 'need'} a fix.`]);
  } else {
    const anyRun = historyModel.events.some((e) => e.type === 'test_run');
    lines.push(['bad', anyRun ? 'No latest run is failing.' : 'No test runs yet.', '']);
  }

  if (neverRun.length) {
    const keys = joinKeys([...new Set(neverRun.map((x) => reqKey(x.lane.id)))]);
    lines.push(['wait', `${neverRun.length} test${neverRun.length === 1 ? ' has' : 's have'} never run.`, ` ${keys} ${neverRun.length === 1 ? 'is' : 'are'} still waiting.`]);
  } else {
    const anyTest = historyModel.events.some((e) => e.type === 'test_case_created');
    lines.push(['wait', anyTest ? 'Every test has run at least once.' : 'No test cases yet.', '']);
  }

  historyInsightsEl.replaceChildren();
  for (const [status, bold, rest] of lines) {
    const row = textEl('div', 'hist-says');
    row.appendChild(textEl('i', `bg-${status}`));
    const text = textEl('span');
    text.appendChild(textEl('b', '', bold));
    text.appendChild(document.createTextNode(rest));
    row.appendChild(text);
    historyInsightsEl.appendChild(row);
  }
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
  historyData = data;
  historyModel = model;
  historyGraphEl.replaceChildren();
  const epicCount = new Set(model.lanes.map((l) => l.epicTitle)).size;
  historyCountEl.textContent = `${model.n} events · ${model.lanes.length} requirement${model.lanes.length === 1 ? '' : 's'} in ${epicCount} epic${epicCount === 1 ? '' : 's'}`;

  if (model.n === 0) {
    historyGraphEl.appendChild(textEl('p', 'muted', 'No events yet. Add a requirement, a test case or a sprint.'));
    renderRunDetail();
    renderEventLog();
    renderInsights();
    return;
  }

  historyGraphEl.style.setProperty('--hist-cols', 2 * model.n);
  historyGraphEl.style.setProperty('--hist-n', model.n);
  historyGraphEl.appendChild(headRow(model));

  // Problems only: verified olanları gizle; boş kalan epic'i de gizle
  const problems = model.lanes.filter((l) => l.status !== 'ok');
  document.getElementById('historyProblems').textContent = problems.length;
  for (const group of groupByEpic(problemsOnly ? problems : model.lanes)) {
    const open = epicOpen[group.epic] ?? group.status !== 'ok';
    if (open) {
      historyGraphEl.appendChild(groupHeadRow(group));
      for (const lane of group.lanes) historyGraphEl.appendChild(laneRow(lane));
    } else {
      historyGraphEl.appendChild(groupClosedRow(group));
    }
  }
  historyGraphEl.appendChild(sprintLines(model));
  updateToggleAllLabel();
  renderEventLog();
  renderInsights();

  // Seçili koşum bu projede yoksa en son koşumu seç
  const runs = model.events.filter((e) => e.type === 'test_run');
  const keep = runs.some((e) => e.id === selectedRunId);
  selectRun(keep ? selectedRunId : (runs.length ? runs[runs.length - 1].id : null));
}

// (Kemal)
// "Collapse all / Expand all" butonunun yazısı: açık epic varsa "Collapse all"
function updateToggleAllLabel() {
  const anyOpen = historyGraphEl.querySelector('.gbtn[aria-expanded="true"]');
  document.getElementById('historyToggleAll').textContent = anyOpen ? 'Collapse all' : 'Expand all';
}

// (Kemal)
// Seçimler değişince sadece yeniden çiz (veriyi tekrar çekmeye gerek yok)
function redrawHistory() {
  if (historyData) renderHistory(historyData);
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
historyProjectEl.addEventListener('change', () => {
  epicOpen = {}; // başka projenin epic'leri, varsayılana dön
  loadHistory();
});
// Tek dinleyici: grafikte bir test run düğümüne veya epic başlığına tıklanınca
historyGraphEl.addEventListener('click', (e) => {
  const run = e.target.closest('.n-run');
  if (run) selectRun(run.dataset.run);
  const group = e.target.closest('.gbtn');
  if (group) {
    epicOpen[group.dataset.epic] = group.getAttribute('aria-expanded') !== 'true';
    redrawHistory();
  }
});
// All / Problems only
document.querySelectorAll('[data-hist-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    problemsOnly = btn.dataset.histFilter === 'problems';
    document.querySelectorAll('[data-hist-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    redrawHistory();
  });
});
// Event log: hepsini göster / ilk 8'e dön
historyMoreEl.addEventListener('click', () => {
  showAllEvents = !showAllEvents;
  renderEventLog();
});
// Hepsini aç / hepsini kapat
document.getElementById('historyToggleAll').addEventListener('click', () => {
  const openAll = !historyGraphEl.querySelector('.gbtn[aria-expanded="true"]');
  historyGraphEl.querySelectorAll('.gbtn').forEach((b) => { epicOpen[b.dataset.epic] = openAll; });
  redrawHistory();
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
