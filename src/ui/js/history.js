// FR-24 History view: a git-graph style timeline (like VS Code's Git Graph).
// Newest event on top. The left line is the project; every requirement is its own
// coloured line ("lane"). Each dot is one event; hover or click a row to see details.

// (Kemal)
const historyProjectEl = document.getElementById('historyProject');
const historyGraphEl = document.getElementById('historyGraph');
const historyCountEl = document.getElementById('historyCount');
const historyLegendEl = document.getElementById('historyLegend');

// (Kemal)
// Ölçüler (piksel): satır yüksekliği, iki lane arası mesafe, soldaki boşluk
const ROW_H = 44;
const LANE_W = 20;
const PAD_X = 14;

// (Kemal)
// Requirement renkleri: sabit sırada, döngü yok. 7. requirement'tan sonrası gri.
// Yeşil ve kırmızı burada yok, çünkü onlar sadece "passed/failed" için ayrıldı.
// (v2) two colour sets: dark theme and light theme. readHistoryTheme() picks one before drawing.
const HISTORY_THEMES = {
  dark: {
    lanes: ['#60A5FA', '#FB923C', '#A78BFA', '#F472B6', '#FBBF24', '#22D3EE'],
    other: '#6B7280', main: '#C8F169', bg: '#14171D', mark: '#0D0F13',
    status: { passed: '#2DD4BF', failed: '#FF7A7A' },
  },
  light: {
    lanes: ['#2563EB', '#EA580C', '#7C3AED', '#DB2777', '#CA8A04', '#0891B2'],
    other: '#9CA3AF', main: '#4D7C0F', bg: '#FFFFFF', mark: '#FFFFFF',
    status: { passed: '#0D9488', failed: '#DC2626' },
  },
};
let LANE_COLORS, OTHER_COLOR, MAIN_COLOR, BG_COLOR, MARK_COLOR, STATUS_COLOR;
function readHistoryTheme() {
  const t = HISTORY_THEMES[document.documentElement.dataset.theme] || HISTORY_THEMES.dark;
  LANE_COLORS = t.lanes; OTHER_COLOR = t.other; MAIN_COLOR = t.main;
  BG_COLOR = t.bg; MARK_COLOR = t.mark; STATUS_COLOR = t.status;
}
readHistoryTheme();

// (Kemal)
const KIND_LABEL = {
  sprint_created: 'Sprint',
  requirement_created: 'Requirement',
  test_case_created: 'Test case',
  test_run: 'Test run',
};

// (Kemal)
// Hangi satır sabitlendi (tıklandı)? null = hiçbiri
let pinnedRow = null;

// (Kemal)
// SVG elemanı oluşturmak için küçük yardımcı (SVG'nin kendi "namespace"i gerekir)
function svgEl(tag, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

// (Kemal)
// Kısa yardımcı: metni textContent ile koy (innerHTML değil, XSS olmasın diye)
function textEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

// (Kemal)
function formatTime(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

// (Kemal)
// Bir olayın noktasını çiz. Şekil olayın türünü söyler, renk ise hangi requirement olduğunu.
function drawDot(svg, event, x, y, color, rowIndex) {
  const g = svgEl('g', { class: 'hist-dot', 'data-row': rowIndex });

  if (event.type === 'sprint_created') {
    // Baklava (eşkenar dörtgen) = sprint
    g.appendChild(svgEl('rect', {
      x: x - 6, y: y - 6, width: 12, height: 12, rx: 2,
      transform: `rotate(45 ${x} ${y})`, fill: MAIN_COLOR, stroke: BG_COLOR, 'stroke-width': 2,
    }));
  } else if (event.type === 'requirement_created') {
    // İçi boş halka = requirement'ın başladığı yer (dalın başı)
    g.appendChild(svgEl('circle', { cx: x, cy: y, r: 6, fill: BG_COLOR, stroke: color, 'stroke-width': 3 }));
  } else if (event.type === 'test_case_created') {
    // Dolu nokta = bu requirement'a test case eklendi
    g.appendChild(svgEl('circle', { cx: x, cy: y, r: 6, fill: color, stroke: BG_COLOR, 'stroke-width': 2 }));
  } else {
    // Koşum: yeşil ✓ veya kırmızı ✕ (renk tek başına anlam taşımasın diye işaret de var)
    const passed = event.status === 'passed';
    g.appendChild(svgEl('circle', {
      cx: x, cy: y, r: 9, fill: passed ? STATUS_COLOR.passed : STATUS_COLOR.failed,
      stroke: BG_COLOR, 'stroke-width': 2,
    }));
    const mark = svgEl('text', {
      x, y: y + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: MARK_COLOR,
    });
    mark.textContent = passed ? '✓' : '✕';
    g.appendChild(mark);
  }
  svg.appendChild(g);
}

// (Kemal)
// İpucu kutusunun satırları: önce en önemli bilgi (kalın), sonra ayrıntılar
function tipLines(event) {
  const lines = [];
  if (event.type === 'sprint_created') {
    lines.push(['Sprint', event.title]);
    lines.push(['State', event.sprint.state]);
    if (event.sprint.startDate || event.sprint.endDate) {
      lines.push(['Dates', `${event.sprint.startDate || '?'} → ${event.sprint.endDate || '?'}`]);
    }
  } else if (event.type === 'requirement_created') {
    lines.push(['Epic', event.requirement.epicTitle]);
    lines.push(['Priority', event.requirement.priority]);
    const inSprints = event.requirement.sprints;
    lines.push(['Sprint', inSprints.length ? inSprints.join(', ') : 'not in a sprint']);
  } else if (event.type === 'test_case_created') {
    lines.push(['Requirement', event.requirementTitle]);
    lines.push(['Steps', String(event.testCase.stepCount)]);
  } else {
    lines.push(['Test case', event.title]);
    lines.push(['Requirement', event.requirementTitle]);
    if (event.run.notes) lines.push(['Notes', event.run.notes]);
  }
  lines.push(['Time', formatTime(event.at)]);
  return lines;
}

// (Kemal)
function tipHeadline(event) {
  if (event.type === 'test_run') {
    const word = event.status === 'passed' ? 'Passed' : 'Failed';
    return `${word} · ${event.run.passedSteps}/${event.run.totalSteps} steps passed`;
  }
  if (event.type === 'sprint_created') return 'Sprint created';
  return event.title;
}

// (Kemal)
// İpucunu göster: olayın noktasının hemen altına (yer yoksa üstüne) koy
function showTip(state, rowIndex) {
  const { events, laneOf, colorOf, tip } = state;
  const event = events[rowIndex];
  tip.replaceChildren();
  tip.appendChild(textEl('div', 'hist-tip-kind', KIND_LABEL[event.type]));
  tip.appendChild(textEl('strong', 'hist-tip-head', tipHeadline(event)));

  for (const [label, value] of tipLines(event)) {
    const row = document.createElement('div');
    row.className = 'hist-tip-row';
    if (label === 'Requirement' && event.requirementId) {
      // Kısa renkli çizgi: bu requirement'ın lane rengi
      const key = document.createElement('span');
      key.className = 'hist-key';
      key.style.borderColor = colorOf(event.requirementId);
      row.appendChild(key);
    }
    row.appendChild(textEl('span', 'muted', `${label}: `));
    row.appendChild(textEl('span', '', value));
    tip.appendChild(row);
  }
  if (pinnedRow === rowIndex) {
    tip.appendChild(textEl('div', 'hist-tip-foot', 'Pinned · click again or press Esc to close'));
  }

  const lane = event.requirementId ? laneOf.get(event.requirementId) : 0;
  const x = PAD_X + lane * LANE_W;
  const rowTop = rowIndex * ROW_H;
  tip.style.left = `${x + 16}px`;
  tip.classList.add('show');
  // Aşağıda yer yoksa kutuyu satırın üstüne al
  const below = rowTop + ROW_H;
  const fitsBelow = below + tip.offsetHeight <= historyGraphEl.scrollHeight;
  tip.style.top = `${fitsBelow ? below : rowTop - tip.offsetHeight}px`;

  // Satırı ve noktayı vurgula
  historyGraphEl.querySelectorAll('.hot').forEach((el) => el.classList.remove('hot'));
  historyGraphEl.querySelectorAll(`[data-row="${rowIndex}"]`).forEach((el) => el.classList.add('hot'));
}

// (Kemal)
function hideTip(state) {
  state.tip.classList.remove('show');
  historyGraphEl.querySelectorAll('.hot').forEach((el) => el.classList.remove('hot'));
}

// (Kemal)
// Grafiği çiz: önce çizgiler, sonra noktalar, sonra her olay için bir satır
function renderHistory(data) {
  readHistoryTheme();
  const { lanes, events } = data;
  pinnedRow = null;
  historyGraphEl.replaceChildren();
  historyCountEl.textContent = `${events.length} events · ${lanes.length} requirements`;

  if (events.length === 0) {
    historyGraphEl.appendChild(textEl('p', 'muted', 'No events yet. Add a requirement, a test case or a sprint.'));
    return;
  }

  // Her requirement'a bir lane (1, 2, 3 ...). 0 numaralı lane projenin kendisi.
  const laneOf = new Map(lanes.map((lane, i) => [lane.id, i + 1]));
  const colorOf = (reqId) => {
    const lane = laneOf.get(reqId);
    return lane && lane <= LANE_COLORS.length ? LANE_COLORS[lane - 1] : OTHER_COLOR;
  };
  const xOf = (lane) => PAD_X + lane * LANE_W;
  const yOf = (row) => row * ROW_H + ROW_H / 2;

  const graphW = PAD_X * 2 + lanes.length * LANE_W;
  const height = events.length * ROW_H;
  const svg = svgEl('svg', { class: 'hist-svg', width: graphW, height, 'aria-hidden': 'true' });

  // 1) Proje çizgisi: en baştan en sona
  svg.appendChild(svgEl('line', {
    x1: xOf(0), y1: 0, x2: xOf(0), y2: height, stroke: MAIN_COLOR, 'stroke-width': 2,
  }));

  // 2) Her requirement'ın çizgisi: oluşturulduğu satırdan en son olayına kadar,
  //    altta proje çizgisinden kıvrılarak çıkar (git'teki dal gibi)
  for (const lane of lanes) {
    const rows = events
      .map((e, i) => (e.requirementId === lane.id ? i : -1))
      .filter((i) => i >= 0);
    if (rows.length === 0) continue;
    const x = xOf(laneOf.get(lane.id));
    const top = yOf(Math.min(...rows));
    const bottom = yOf(Math.max(...rows));
    const color = colorOf(lane.id);
    const forkY = Math.min(bottom + ROW_H / 2, height);
    const mid = (bottom + forkY) / 2;
    svg.appendChild(svgEl('path', {
      d: `M ${xOf(0)} ${forkY} C ${xOf(0)} ${mid}, ${x} ${mid}, ${x} ${bottom}`,
      fill: 'none', stroke: color, 'stroke-width': 2,
    }));
    if (top < bottom) {
      svg.appendChild(svgEl('line', { x1: x, y1: top, x2: x, y2: bottom, stroke: color, 'stroke-width': 2 }));
    }
  }

  // 3) Noktalar (çizgilerin üstünde kalsın diye en son)
  events.forEach((event, i) => {
    const lane = event.requirementId ? laneOf.get(event.requirementId) : 0;
    drawDot(svg, event, xOf(lane), yOf(i), colorOf(event.requirementId), i);
  });

  // 4) Satırlar: olayın yazıyla anlatımı. Tüm satır fareyle/klavyeyle seçilebilir
  //    (sadece küçük noktaya nişan almak zor olmasın diye).
  const rowsEl = document.createElement('div');
  rowsEl.className = 'hist-rows';
  events.forEach((event, i) => {
    const row = document.createElement('div');
    row.className = 'hist-row';
    row.dataset.row = i;
    row.tabIndex = 0;
    row.style.paddingLeft = `${graphW + 8}px`;
    row.style.height = `${ROW_H}px`;

    row.appendChild(textEl('span', 'hist-kind', KIND_LABEL[event.type]));
    if (event.type === 'test_run') {
      row.appendChild(textEl('span', `badge status-${event.status}`, STATUS_LABEL[event.status] || event.status));
    }
    row.appendChild(textEl('span', 'hist-title', event.title));

    // Hangi requirement'a ait? Renkli nokta + adı (renk tek başına kalmasın)
    if (event.requirementId && event.type !== 'requirement_created') {
      const chip = document.createElement('span');
      chip.className = 'hist-chip';
      const dot = document.createElement('i');
      dot.style.background = colorOf(event.requirementId);
      chip.appendChild(dot);
      chip.appendChild(document.createTextNode(event.requirementTitle || ''));
      row.appendChild(chip);
    } else if (event.type === 'requirement_created') {
      row.appendChild(textEl('span', 'hist-chip muted', `epic: ${event.requirement.epicTitle}`));
    }
    row.appendChild(textEl('span', 'hist-time', formatTime(event.at)));
    rowsEl.appendChild(row);
  });

  const tip = document.createElement('div');
  tip.className = 'hist-tip';
  tip.setAttribute('role', 'tooltip');

  historyGraphEl.appendChild(rowsEl);
  historyGraphEl.appendChild(svg);
  historyGraphEl.appendChild(tip);

  const state = { events, laneOf, colorOf, tip };
  const rowIndexOf = (target) => {
    const row = target.closest('.hist-row');
    return row ? Number(row.dataset.row) : null;
  };

  // Fare üstüne gelince göster (bir satır sabitlenmişse onu bozma)
  rowsEl.addEventListener('mouseover', (e) => {
    const i = rowIndexOf(e.target);
    if (i !== null && pinnedRow === null) showTip(state, i);
  });
  rowsEl.addEventListener('mouseleave', () => {
    if (pinnedRow === null) hideTip(state);
  });
  // Klavye ile gezerken de aynı bilgi görünsün
  rowsEl.addEventListener('focusin', (e) => {
    const i = rowIndexOf(e.target);
    if (i !== null && pinnedRow === null) showTip(state, i);
  });
  // Tıklayınca sabitle, tekrar tıklayınca kaldır
  const togglePin = (i) => {
    pinnedRow = pinnedRow === i ? null : i;
    showTip(state, i);
  };
  rowsEl.addEventListener('click', (e) => {
    const i = rowIndexOf(e.target);
    if (i !== null) togglePin(i);
  });
  rowsEl.addEventListener('keydown', (e) => {
    const i = rowIndexOf(e.target);
    if (i === null) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      togglePin(i);
    } else if (e.key === 'Escape') {
      pinnedRow = null;
      hideTip(state);
    }
  });
}

// (Kemal)
// Lejant: her şeklin ne anlama geldiği (bir kez çizilir)
function renderHistoryLegend() {
  readHistoryTheme();
  const items = [
    ['requirement_created', 'Requirement created'],
    ['test_case_created', 'Test case added'],
    ['passed', 'Test run passed'],
    ['failed', 'Test run failed'],
    ['sprint_created', 'Sprint created'],
  ];
  historyLegendEl.replaceChildren();
  for (const [type, label] of items) {
    const item = document.createElement('span');
    const svg = svgEl('svg', { width: 22, height: 22, 'aria-hidden': 'true' });
    const fake = type === 'passed' || type === 'failed'
      ? { type: 'test_run', status: type }
      : { type };
    drawDot(svg, fake, 11, 11, OTHER_COLOR, -1);
    item.appendChild(svg);
    item.appendChild(document.createTextNode(label));
    historyLegendEl.appendChild(item);
  }
  historyLegendEl.appendChild(textEl('span', 'muted', 'Each coloured line is one requirement'));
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
document.getElementById('refreshHistoryBtn').addEventListener('click', loadHistory);
window.addEventListener('hashchange', loadHistoryIfVisible);
// (v2) redraw with the other colours when the theme changes
document.addEventListener('themechange', () => {
  renderHistoryLegend();
  loadHistoryIfVisible();
});
document.addEventListener('click', (e) => {
  // Grafiğin dışına tıklanınca sabitlenmiş ipucunu kapat
  if (pinnedRow !== null && !historyGraphEl.contains(e.target)) {
    pinnedRow = null;
    historyGraphEl.querySelector('.hist-tip')?.classList.remove('show');
    historyGraphEl.querySelectorAll('.hot').forEach((el) => el.classList.remove('hot'));
  }
});
renderHistoryLegend();
loadHistoryIfVisible();
