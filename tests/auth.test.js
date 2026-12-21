// Role tokens: 401 without/with a wrong token, 403 for a role that may not write, 200/201 when allowed.
// Run: npm test  (the tokens below are fake test values, set only inside this test file)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/index');

let server;
let base;

// Send a request with an optional token; return { status, json }
async function api(method, path, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(base + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

describe('Role tokens', () => {
  before(() => {
    process.env.MANAGER_TOKEN = 'test-manager';
    process.env.ANALYST_TOKEN = 'test-analyst';
    process.env.QA_TOKEN = 'test-qa';
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => {
    delete process.env.MANAGER_TOKEN;
    delete process.env.ANALYST_TOKEN;
    delete process.env.QA_TOKEN;
    server.close();
  });

  it('/healthz stays public', async () => {
    assert.equal((await api('GET', '/healthz')).status, 200);
  });

  it('401 without a token or with a wrong token', async () => {
    assert.equal((await api('GET', '/api/projects')).status, 401);
    assert.equal((await api('GET', '/api/projects', 'wrong')).status, 401);
  });

  it('/api/me tells the role of the token', async () => {
    const res = await api('GET', '/api/me', 'test-qa');
    assert.equal(res.status, 200);
    assert.equal(res.json.role, 'qa');
    assert.equal(res.json.openMode, false);
  });

  it('every role can read', async () => {
    for (const token of ['test-manager', 'test-analyst', 'test-qa']) {
      assert.equal((await api('GET', '/api/projects', token)).status, 200);
    }
  });

  it('analyst can create a project, qa gets 403', async () => {
    assert.equal((await api('POST', '/api/projects', 'test-analyst', { name: 'A' })).status, 201);
    assert.equal((await api('POST', '/api/projects', 'test-qa', { name: 'B' })).status, 403);
  });

  it('sprints: manager only', async () => {
    const project = (await api('POST', '/api/projects', 'test-manager', { name: 'P' })).json;
    const path = `/api/projects/${project.id}/sprints`;
    assert.equal((await api('POST', path, 'test-analyst', { name: 'S1' })).status, 403);
    assert.equal((await api('POST', path, 'test-manager', { name: 'S1' })).status, 201);
  });

  it('test runs: qa allowed, analyst gets 403', async () => {
    const m = 'test-manager';
    const project = (await api('POST', '/api/projects', m, { name: 'P2' })).json;
    const epic = (await api('POST', `/api/projects/${project.id}/epics`, m, { title: 'E' })).json;
    const reqItem = (await api('POST', `/api/epics/${epic.id}/requirements`, m, { title: 'R' })).json;
    const tc = (await api('POST', '/api/test-cases', m, {
      requirementId: reqItem.id,
      title: 'T',
      steps: [{ action: 'Open', expectedResult: 'Opens' }],
    })).json;
    const body = { stepResults: [{ stepId: tc.steps[0].id, status: 'passed' }] };
    const path = `/api/test-cases/${tc.id}/runs`;

    assert.equal((await api('POST', path, 'test-analyst', body)).status, 403);
    assert.equal((await api('POST', path, 'test-qa', body)).status, 201);
    // the same route written differently must not skip the rule
    assert.equal((await api('POST', `${path}/`, 'test-analyst', body)).status, 403);
    assert.equal((await api('POST', path.replace('test-cases', 'Test-Cases'), 'test-analyst', body)).status, 403);
  });

  it('test cases: qa can write, copy and delete them, but not requirements', async () => {
    const m = 'test-manager';
    const qa = 'test-qa';
    const project = (await api('POST', '/api/projects', m, { name: 'P3' })).json;
    const epic = (await api('POST', `/api/projects/${project.id}/epics`, m, { title: 'E' })).json;
    const reqPath = `/api/epics/${epic.id}/requirements`;
    assert.equal((await api('POST', reqPath, qa, { title: 'R' })).status, 403);
    const reqItem = (await api('POST', reqPath, m, { title: 'R' })).json;
    assert.equal((await api('PATCH', `/api/requirements/${reqItem.id}`, qa, { title: 'X' })).status, 403);

    const created = await api('POST', '/api/test-cases', qa, {
      requirementId: reqItem.id,
      title: 'T',
      steps: [{ action: 'Open', expectedResult: 'Opens' }],
    });
    assert.equal(created.status, 201);
    const path = `/api/test-cases/${created.json.id}`;
    assert.equal((await api('PATCH', path, qa, { title: 'T2' })).status, 200);
    assert.equal((await api('POST', `${path}/copy`, qa)).status, 201);
    assert.ok((await api('DELETE', path, qa)).status < 300);
  });
});

describe('Open mode (no tokens set)', () => {
  before(() => {
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it('works without a token and acts as manager', async () => {
    assert.equal((await api('GET', '/api/projects')).status, 200);
    const me = (await api('GET', '/api/me')).json;
    assert.equal(me.role, 'manager');
    assert.equal(me.openMode, true);
  });
});

describe('Demo roles (DEMO_ROLES=true)', () => {
  // Send a request with the one-click demo role header
  async function demo(method, path, role, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (role) headers['X-Demo-Role'] = role;
    const res = await fetch(base + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null };
  }

  before(() => {
    process.env.DEMO_ROLES = 'true';
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => {
    delete process.env.DEMO_ROLES;
    server.close();
  });

  it('401 without a picked role, and says demo roles are on', async () => {
    const res = await demo('GET', '/api/projects');
    assert.equal(res.status, 401);
    assert.equal(res.json.demoRoles, true);
    assert.equal((await demo('GET', '/api/projects', 'admin')).status, 401);
  });

  it('the picked role gets the same rules as its token', async () => {
    const me = (await demo('GET', '/api/me', 'qa')).json;
    assert.equal(me.role, 'qa');
    assert.equal(me.openMode, false);
    assert.equal(me.demoRoles, true);
    assert.equal((await demo('POST', '/api/projects', 'qa', { name: 'X' })).status, 403);
    assert.equal((await demo('POST', '/api/projects', 'analyst', { name: 'Y' })).status, 201);
  });

  it('the header is ignored when demo mode is off', async () => {
    delete process.env.DEMO_ROLES;
    process.env.QA_TOKEN = 'test-qa';
    assert.equal((await demo('GET', '/api/projects', 'manager')).status, 401);
    delete process.env.QA_TOKEN;
    process.env.DEMO_ROLES = 'true';
  });
});
