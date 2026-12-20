// FR-24 History: buildLanes(events) turns the event list into one "lane" per requirement.
// Pure function (no DOM, no fetch), so it is easy to test and to explain.
// It runs in the browser (history.js) and in node tests (tests/historyLanes.test.js).

// (Kemal)
// Eşit zamanlı olaylarda sıra: önce sprint, sonra requirement, sonra test case, en son koşum
const LANE_TYPE_ORDER = { sprint_created: 0, requirement_created: 1, test_case_created: 2, test_run: 3 };

// (Kemal)
// Çizgi rengi = requirement'ın durumu. Kural backend'deki deriveRequirementStatus ile aynı
// (src/services/status.js). Tek fark: "test yok" (none) ile "test var ama koşmadı" (wait)
// ayrı renk. İkisi de board'da "waiting for tests" demek.
//   none = hiç test yok, wait = test var ama hepsi geçmedi, ok = verified, bad = failed
function laneStatus(testStatuses) {
  if (testStatuses.length === 0) return 'none';
  if (testStatuses.some((s) => s === 'failed')) return 'bad';
  if (testStatuses.every((s) => s === 'passed')) return 'ok';
  return 'wait';
}

// (Kemal)
// Kapalı epic satırının rengi: içindeki en kötü durum (failed > wait > none > verified)
const WORST_ORDER = ['bad', 'wait', 'none', 'ok'];
function worstStatus(statuses) {
  for (const s of WORST_ORDER) if (statuses.includes(s)) return s;
  return 'none';
}

// (Kemal)
// Girdi: API'den gelen olaylar (yeniden eskiye). Çıktı:
//   events  = eskiden yeniye sıralı olaylar, her birinde seq (1..N) ve koşumlarda runNo
//   lanes   = requirement başına { id, title, epicTitle, sprints, status, segments, nodes }
//   sprints = sprint olayları (dikey çizgi için)
//   n       = olay sayısı
function buildLanes(apiEvents) {
  // 1) Kopyala (girdiyi değiştirmeyelim) ve eskiden yeniye sırala: zaman, sonra tür, sonra id. Sonra 1'den N'e numara ver.
  const events = apiEvents.map((e) => ({ ...e })).sort((a, b) =>
    a.at.localeCompare(b.at)
    || LANE_TYPE_ORDER[a.type] - LANE_TYPE_ORDER[b.type]
    || String(a.id).localeCompare(String(b.id)));
  let runNo = 0;
  events.forEach((e, i) => {
    e.seq = i + 1;
    if (e.type === 'test_run') e.runNo = ++runNo;
  });

  // 2) Her requirement için olaylarını sırayla gez, her olaydan sonra durumu yeniden hesapla
  const lanes = [];
  const laneById = new Map();
  const sprints = [];

  for (const e of events) {
    if (e.type === 'sprint_created') {
      sprints.push(e);
      continue;
    }
    let lane = laneById.get(e.requirementId);
    if (!lane) {
      lane = {
        id: e.requirementId,
        title: e.requirementTitle || e.title,
        epicTitle: e.requirement ? e.requirement.epicTitle : '',
        sprints: e.requirement ? e.requirement.sprints : [],
        tests: new Map(), // testCaseId -> son durum (not_run / passed / failed)
        status: 'none',
        segments: [],     // { from, to, status }  to = null: sona kadar
        nodes: [],        // { seq, type, event }
      };
      laneById.set(e.requirementId, lane);
      lanes.push(lane);
    }

    if (e.type === 'test_case_created') lane.tests.set(e.testCaseId, 'not_run');
    if (e.type === 'test_run') lane.tests.set(e.testCaseId, e.status); // en son koşu kazanır
    lane.nodes.push({ seq: e.seq, type: e.type, event: e });

    // Durum değiştiyse eski parçayı bu olayda bitir, yenisini başlat
    const status = laneStatus([...lane.tests.values()]);
    const last = lane.segments[lane.segments.length - 1];
    if (!last || last.status !== status) {
      if (last) last.to = e.seq;
      lane.segments.push({ from: e.seq, to: null, status });
    }
    lane.status = status;
  }

  for (const lane of lanes) delete lane.tests; // sadece hesap için gerekiyordu
  return { events, lanes, sprints, n: events.length };
}

// (Kemal)
// Bir requirement'ın seq numaralı olaydan sonraki durumu (null = o an henüz yoktu)
function statusAt(lane, seq) {
  let status = null;
  for (const seg of lane.segments) if (seg.from <= seq) status = seg.status;
  return status;
}

// (Kemal)
// Requirement'ları epic'e göre grupla. Her grup kapalıyken tek satır olur:
//   status   = şu anki en kötü durum (Problems only ve "hepsi verified mi?" için)
//   segments = her olaydan sonra gruptaki en kötü durum (kapalı satırın çizgisi)
//   runs     = gruptaki bütün test run düğümleri (kapalı satırda sadece bunlar görünür)
function groupByEpic(lanes) {
  const groups = [];
  const byEpic = new Map();
  for (const lane of lanes) {
    const epic = lane.epicTitle || 'No epic';
    if (!byEpic.has(epic)) {
      byEpic.set(epic, { epic, lanes: [] });
      groups.push(byEpic.get(epic));
    }
    byEpic.get(epic).lanes.push(lane);
  }

  for (const group of groups) {
    group.status = worstStatus(group.lanes.map((l) => l.status));
    // Gruptaki herhangi bir çizginin renk değiştirdiği noktalar
    const points = [...new Set(group.lanes.flatMap((l) => l.segments.map((s) => s.from)))]
      .sort((a, b) => a - b);
    group.segments = [];
    for (const seq of points) {
      const status = worstStatus(group.lanes.map((l) => statusAt(l, seq)).filter(Boolean));
      const last = group.segments[group.segments.length - 1];
      if (!last || last.status !== status) {
        if (last) last.to = seq;
        group.segments.push({ from: seq, to: null, status });
      }
    }
    group.runs = group.lanes.flatMap((l) => l.nodes.filter((node) => node.type === 'test_run'));
  }
  return groups;
}

// (Kemal)
// "What the history says" kartı için üç liste (cümleleri history.js kurar):
//   recovered = önce failed olup sonra verified olan requirement'lar (+ hangi koşumlarda)
//   lastFailed = en son koşusu failed olan requirement'lar
//   neverRun  = hiç koşmamış testler ({ lane, testCaseId })
function historyInsights(model) {
  const runNoAt = (seq) => model.events[seq - 1].runNo;
  const recovered = [];
  const lastFailed = [];
  const neverRun = [];

  for (const lane of model.lanes) {
    const bad = lane.segments.findIndex((s) => s.status === 'bad');
    const okAfter = bad >= 0 ? lane.segments.findIndex((s, i) => i > bad && s.status === 'ok') : -1;
    if (okAfter >= 0) {
      recovered.push({ lane, failedRun: runNoAt(lane.segments[bad].from), passedRun: runNoAt(lane.segments[okAfter].from) });
    }

    const runs = lane.nodes.filter((n) => n.type === 'test_run');
    if (runs.length && runs[runs.length - 1].event.status === 'failed') lastFailed.push(lane);

    const ranTests = new Set(runs.map((n) => n.event.testCaseId));
    for (const node of lane.nodes) {
      if (node.type === 'test_case_created' && !ranTests.has(node.event.testCaseId)) {
        neverRun.push({ lane, testCaseId: node.event.testCaseId });
      }
    }
  }
  return { recovered, lastFailed, neverRun };
}

// (Kemal)
// Grid sütunları: 1. sütun isim (210px), sonra her olaya iki yarım sütun.
// n. olayın düğümü 2n'den başlayıp 2 sütun kaplar, yani tam ortası 2n+1 çizgisi.
// a'dan b'ye giden çizgi 2a+1'den 2b+1'e gider; b yoksa (null) sona (-1) kadar.
function nodeColumn(seq) {
  return `${2 * seq} / span 2`;
}
function segmentColumn(from, to) {
  return `${2 * from + 1} / ${to === null ? -1 : 2 * to + 1}`;
}

// Tarayıcıda global fonksiyon olarak kalır; node testinde require ile alınır
if (typeof module !== 'undefined') {
  module.exports = {
    buildLanes, laneStatus, worstStatus, statusAt, groupByEpic, historyInsights, nodeColumn, segmentColumn,
  };
}
