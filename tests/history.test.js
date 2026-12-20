// (Kemal)
// History (FR-24) testleri: GET /api/projects/:id/history ve buildHistory sıralaması
// Çalıştırma: npm test   (DATABASE_URL olmadan, hafıza modunda çalışır)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/index');
const { buildHistory } = require('../src/services/history');

let server;
let base;

// Küçük yardımcı: API'ye istek at, { status, json } döndür
async function api(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

describe('History (FR-24)', () => {
  before(() => {
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it('returns 404 for an unknown project', async () => {
    const res = await api('GET', '/api/projects/nope/history');
    assert.equal(res.status, 404);
  });

  it('lists requirement, test case, run and sprint events of one project only', async () => {
    const project = (await api('POST', '/api/projects', { name: 'History Project' })).json;
    const epic = (await api('POST', `/api/projects/${project.id}/epics`, { title: 'Epic' })).json;
    const reqItem = (await api('POST', `/api/epics/${epic.id}/requirements`, { title: 'Login' })).json;
    const testCase = (await api('POST', '/api/test-cases', {
      requirementId: reqItem.id,
      title: 'Login works',
      steps: [{ action: 'Open page', expectedResult: 'Form shows' }, { action: 'Submit', expectedResult: 'Welcome' }],
    })).json;
    await api('POST', `/api/test-cases/${testCase.id}/runs`, {
      stepResults: [
        { stepId: testCase.steps[0].id, status: 'passed' },
        { stepId: testCase.steps[1].id, status: 'failed' },
      ],
      notes: 'No welcome text',
    });
    const sprint = (await api('POST', `/api/projects/${project.id}/sprints`, { name: 'Sprint 1' })).json;
    await api('POST', `/api/sprints/${sprint.id}/requirements`, { requirementId: reqItem.id });

    // Başka bir projenin verisi bu geçmişte görünmemeli
    const other = (await api('POST', '/api/projects', { name: 'Other' })).json;
    const otherEpic = (await api('POST', `/api/projects/${other.id}/epics`, { title: 'E' })).json;
    await api('POST', `/api/epics/${otherEpic.id}/requirements`, { title: 'Not mine' });

    const res = await api('GET', `/api/projects/${project.id}/history`);
    assert.equal(res.status, 200);
    assert.equal(res.json.project.name, 'History Project');
    assert.deepEqual(res.json.lanes.map((l) => l.title), ['Login']);

    const types = res.json.events.map((e) => e.type).sort();
    assert.deepEqual(types, ['requirement_created', 'sprint_created', 'test_case_created', 'test_run']);

    const run = res.json.events.find((e) => e.type === 'test_run');
    assert.equal(run.status, 'failed');
    assert.equal(run.requirementTitle, 'Login');
    assert.deepEqual(run.run, { passedSteps: 1, totalSteps: 2, notes: 'No welcome text' });
    // (v2) the graph needs to know which test a run belongs to
    assert.equal(run.testCaseId, testCase.id);
    assert.ok(run.id.startsWith('test_run:'));

    const created = res.json.events.find((e) => e.type === 'requirement_created');
    assert.deepEqual(created.requirement.sprints, ['Sprint 1']);

    // (Kemal) requirements list carries a test summary for the Tests column
    const reqs = await api('GET', `/api/requirements?projectId=${project.id}`);
    assert.deepEqual(reqs.json[0].testSummary, { passed: 0, failed: 1, notRun: 0 });
  });

  it('sorts newest first, and same-time events by type', () => {
    const t = '2026-12-12T10:00:00.000Z';
    const { events } = buildHistory({
      requirements: [{ id: 'r1', title: 'R', priority: 'high', createdAt: t, epicTitle: 'E' }],
      testCases: [{ id: 't1', title: 'T', requirementId: 'r1', createdAt: t, stepCount: 1 }],
      runs: [{ testCaseId: 't1', status: 'passed', stepResults: [], notes: '', executedAt: '2026-12-12T11:00:00.000Z' }],
      sprints: [{ name: 'S', state: 'planned', createdAt: new Date('2026-12-12T09:00:00.000Z') }],
      sprintNamesByRequirement: new Map(),
    });
    assert.deepEqual(
      events.map((e) => e.type),
      ['test_run', 'test_case_created', 'requirement_created', 'sprint_created']
    );
  });
});
