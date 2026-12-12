// (İlayda)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/index');

function request(server, method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const addr = server.address();
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload),
            }
          : {},
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            json: raw ? JSON.parse(raw) : null,
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('FR-05–08 Requirements', () => {
  let server;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('creates, edits, filters requirements and returns linked tests', async () => {
    const proj = await request(server, 'POST', '/api/projects', {
      name: 'School OBS',
    });
    assert.equal(proj.status, 201);

    const epic = await request(server, 'POST', `/api/projects/${proj.json.id}/epics`, {
      title: 'Auth Flow',
      priority: 'high',
    });
    assert.equal(epic.status, 201);

    const created = await request(
      server,
      'POST',
      `/api/epics/${epic.json.id}/requirements`,
      {
        title: 'Student Login',
        description: 'Students sign in with university credentials',
        acceptanceCriteria: 'Valid login redirects to dashboard',
        priority: 'high',
      }
    );
    assert.equal(created.status, 201);
    assert.equal(created.json.status, 'waiting_for_tests');
    assert.equal(created.json.priority, 'high');

    const updated = await request(
      server,
      'PATCH',
      `/api/requirements/${created.json.id}`,
      {
        title: 'Student & Advisor Login',
        priority: 'low',
        acceptanceCriteria: 'Updated acceptance criteria',
      }
    );
    assert.equal(updated.status, 200);
    assert.equal(updated.json.title, 'Student & Advisor Login');
    assert.equal(updated.json.priority, 'low');

    const filtered = await request(
      server,
      'GET',
      `/api/requirements?epicId=${epic.json.id}&priority=low&q=Advisor`
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.json.length, 1);
    assert.equal(filtered.json[0].id, created.json.id);

    const detail = await request(server, 'GET', `/api/requirements/${created.json.id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.json.epicTitle, 'Auth Flow');
    assert.ok(Array.isArray(detail.json.linkedTests));
    assert.equal(detail.json.linkedTests.length, 0);
  });

  it('rejects invalid requirement payloads and filters', async () => {
    const badCreate = await request(server, 'POST', '/api/epics/missing-epic/requirements', {
      title: '   ',
    });
    assert.equal(badCreate.status, 400);

    const missingEpic = await request(server, 'POST', '/api/epics/missing-epic/requirements', {
      title: 'Valid Title',
    });
    assert.equal(missingEpic.status, 404);

    const badFilter = await request(server, 'GET', '/api/requirements?status=invalid');
    assert.equal(badFilter.status, 400);
  });
});