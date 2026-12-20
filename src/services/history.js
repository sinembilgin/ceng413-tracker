// Module: History (traceability timeline) helpers
// Description: Turns a project's sprints, requirements, test cases and test runs
// into one list of events, newest first. Used by GET /api/projects/:id/history.

// (Kemal)
// Aynı anda olan olaylarda sıra: önce sprint, sonra requirement, sonra test, en son koşum
const TYPE_ORDER = {
  sprint_created: 0,
  requirement_created: 1,
  test_case_created: 2,
  test_run: 3,
};

// (Kemal)
// PostgreSQL Date nesnesi döner, bellek modu ISO metni; ikisini de ISO metnine çeviriyoruz
function toIso(value) {
  return value instanceof Date ? value.toISOString() : String(value);
}

// (Kemal)
// Girdi: düz listeler. Çıktı: lane'ler (requirement'lar, eskiden yeniye) + olaylar (yeniden eskiye)
// (v2) Her olayın bir id'si var ("tür:kayıt id"); test olaylarında testCaseId da var.
// History grafiği bunlarla "her testin son koşusu"nu bulur ve eşit zamanlı olayları sıralar.
function buildHistory({ requirements, testCases, runs, sprints, sprintNamesByRequirement }) {
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const testCaseById = new Map(testCases.map((t) => [t.id, t]));
  const events = [];

  for (const s of sprints) {
    events.push({
      type: 'sprint_created',
      id: `sprint:${s.id}`,
      at: toIso(s.createdAt),
      requirementId: null,
      title: s.name,
      sprint: { state: s.state, startDate: s.startDate, endDate: s.endDate },
    });
  }

  for (const r of requirements) {
    events.push({
      type: 'requirement_created',
      id: `requirement:${r.id}`,
      at: toIso(r.createdAt),
      requirementId: r.id,
      title: r.title,
      requirement: {
        epicTitle: r.epicTitle,
        priority: r.priority,
        sprints: sprintNamesByRequirement.get(r.id) || [],
      },
    });
  }

  for (const t of testCases) {
    events.push({
      type: 'test_case_created',
      id: `test_case:${t.id}`,
      at: toIso(t.createdAt),
      requirementId: t.requirementId,
      testCaseId: t.id,
      title: t.title,
      testCase: { stepCount: t.stepCount },
    });
  }

  for (const run of runs) {
    const testCase = testCaseById.get(run.testCaseId);
    if (!testCase) continue; // silinmiş test case'in koşumu gösterilmez
    const steps = Array.isArray(run.stepResults) ? run.stepResults : [];
    events.push({
      type: 'test_run',
      id: `test_run:${run.id}`,
      at: toIso(run.executedAt),
      requirementId: testCase.requirementId,
      testCaseId: testCase.id,
      title: testCase.title,
      status: run.status,
      run: {
        passedSteps: steps.filter((s) => s.status === 'passed').length,
        totalSteps: steps.length,
        notes: run.notes || '',
      },
    });
  }

  // Her olaya requirement adını ekle (ekranda ve ipucunda göstermek için)
  for (const e of events) {
    const reqItem = e.requirementId ? reqById.get(e.requirementId) : null;
    e.requirementTitle = reqItem ? reqItem.title : null;
  }

  // Yeniden eskiye sırala (git grafiğindeki gibi en yeni en üstte)
  events.sort(
    (a, b) => b.at.localeCompare(a.at) || TYPE_ORDER[b.type] - TYPE_ORDER[a.type]
  );

  // Lane sırası = requirement'ın oluşturulma sırası (renk bu sıraya göre sabit kalır)
  const lanes = requirements
    .map((r) => ({ id: r.id, title: r.title, createdAt: toIso(r.createdAt) }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return { lanes, events };
}

module.exports = { buildHistory, toIso };
