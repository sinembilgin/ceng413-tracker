// (Kemal)
// Sprint testleri (FR-14–17) + board sprint filtresi
// Çalıştırma: npm test   (DATABASE_URL olmadan, hafıza modunda çalışır)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/index');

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

// Her test kendi projesini kurar; testler birbirini etkilemez
async function setupProject() {
  const project = (await api('POST', '/api/projects', { name: 'Sprint Test Project' })).json;
  const epic = (await api('POST', `/api/projects/${project.id}/epics`, { title: 'Epic' })).json;
  const req1 = (await api('POST', `/api/epics/${epic.id}/requirements`, { title: 'Req 1' })).json;
  const req2 = (await api('POST', `/api/epics/${epic.id}/requirements`, { title: 'Req 2' })).json;
  return { project, epic, req1, req2 };
}

describe('Sprints (FR-14–17)', () => {
  before(() => {
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it('FR-14: creates a sprint in planned state', async () => {
    const { project } = await setupProject();
    const res = await api('POST', `/api/projects/${project.id}/sprints`, {
      name: '  Sprint 1  ',
      startDate: '2026-12-14',
      endDate: '2026-12-21',
    });
    assert.equal(res.status, 201);
    assert.equal(res.json.name, 'Sprint 1'); // trim çalıştı
    assert.equal(res.json.state, 'planned');

    const list = await api('GET', `/api/projects/${project.id}/sprints`);
    assert.equal(list.json.length, 1);
  });

  it('FR-14: rejects bad input', async () => {
    const { project } = await setupProject();
    assert.equal((await api('POST', `/api/projects/${project.id}/sprints`, { name: '   ' })).status, 400);
    assert.equal(
      (await api('POST', `/api/projects/${project.id}/sprints`, {
        name: 'S', startDate: '2026-12-21', endDate: '2026-12-14',
      })).status,
      400
    );
    assert.equal((await api('POST', '/api/projects/nope/sprints', { name: 'S' })).status, 404);
  });

  it('FR-15/16: adds and removes requirements', async () => {
    const { project, req1 } = await setupProject();
    const sprint = (await api('POST', `/api/projects/${project.id}/sprints`, { name: 'S' })).json;

    const add = await api('POST', `/api/sprints/${sprint.id}/requirements`, { requirementId: req1.id });
    assert.equal(add.status, 201);

    // Aynı requirement ikinci kez eklenemez
    const again = await api('POST', `/api/sprints/${sprint.id}/requirements`, { requirementId: req1.id });
    assert.equal(again.status, 409);

    const detail = await api('GET', `/api/sprints/${sprint.id}`);
    assert.equal(detail.json.requirements.length, 1);
    assert.equal(detail.json.requirements[0].status, 'waiting_for_tests');

    const del = await api('DELETE', `/api/sprints/${sprint.id}/requirements/${req1.id}`);
    assert.equal(del.status, 204);
    const delAgain = await api('DELETE', `/api/sprints/${sprint.id}/requirements/${req1.id}`);
    assert.equal(delAgain.status, 404);
  });

  it('FR-15: rejects a requirement from another project', async () => {
    const a = await setupProject();
    const b = await setupProject();
    const sprint = (await api('POST', `/api/projects/${a.project.id}/sprints`, { name: 'S' })).json;
    const res = await api('POST', `/api/sprints/${sprint.id}/requirements`, { requirementId: b.req1.id });
    assert.equal(res.status, 400);
  });

  it('FR-17: state only moves forward, one active sprint per project', async () => {
    const { project, req1 } = await setupProject();
    const s1 = (await api('POST', `/api/projects/${project.id}/sprints`, { name: 'S1' })).json;
    const s2 = (await api('POST', `/api/projects/${project.id}/sprints`, { name: 'S2' })).json;

    // Geçersiz durum adı -> 400, planned'dan closed'a atlama -> 409
    assert.equal((await api('PATCH', `/api/sprints/${s1.id}/state`, { state: 'done' })).status, 400);
    assert.equal((await api('PATCH', `/api/sprints/${s1.id}/state`, { state: 'closed' })).status, 409);

    assert.equal((await api('PATCH', `/api/sprints/${s1.id}/state`, { state: 'active' })).status, 200);
    // İkinci aktif sprint olamaz
    assert.equal((await api('PATCH', `/api/sprints/${s2.id}/state`, { state: 'active' })).status, 409);

    assert.equal((await api('PATCH', `/api/sprints/${s1.id}/state`, { state: 'closed' })).status, 200);
    // Kapalı sprint geri açılamaz ve içeriği değişmez
    assert.equal((await api('PATCH', `/api/sprints/${s1.id}/state`, { state: 'active' })).status, 409);
    const add = await api('POST', `/api/sprints/${s1.id}/requirements`, { requirementId: req1.id });
    assert.equal(add.status, 409);
  });

  it('board can be filtered by sprint', async () => {
    const { project, req1 } = await setupProject();
    const sprint = (await api('POST', `/api/projects/${project.id}/sprints`, { name: 'S' })).json;
    await api('POST', `/api/sprints/${sprint.id}/requirements`, { requirementId: req1.id });

    const all = await api('GET', `/api/board?projectId=${project.id}`);
    const onlySprint = await api('GET', `/api/board?projectId=${project.id}&sprintId=${sprint.id}`);
    assert.equal(all.json.summary.totalRequirements, 2);
    assert.equal(onlySprint.json.summary.totalRequirements, 1);
  });
});
