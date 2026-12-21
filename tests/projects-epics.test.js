// (Sinem)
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

describe('FR-01–04 Projects and Epics', () => {
  let server;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('creates, updates, and archives a project hiding it from active list', async () => {
    const created = await request(server, 'POST', '/api/projects', {
      name: 'Tracker Core',
      description: 'Initial project',
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.status, 'active');

    const updated = await request(server, 'PATCH', `/api/projects/${created.json.id}`, {
      name: 'Tracker Core v2',
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.name, 'Tracker Core v2');

    const archived = await request(server, 'POST', `/api/projects/${created.json.id}/archive`);
    assert.equal(archived.status, 200);
    assert.equal(archived.json.status, 'archived');

    const list = await request(server, 'GET', '/api/projects');
    assert.equal(list.status, 200);
    assert.equal(list.json.some((p) => p.id === created.json.id), false);
  });

  it('lists archived projects and restores one with its data', async () => {
    const proj = await request(server, 'POST', '/api/projects', { name: 'Restore Me' });
    const id = proj.json.id;
    const epic = await request(server, 'POST', `/api/projects/${id}/epics`, { title: 'Kept epic' });
    const requirement = await request(server, 'POST', `/api/epics/${epic.json.id}/requirements`, {
      title: 'Kept requirement',
      acceptanceCriteria: 'Still here after restore',
    });
    assert.equal(requirement.status, 201);
    const test = await request(server, 'POST', '/api/test-cases', {
      requirementId: requirement.json.id,
      title: 'Kept test',
      steps: [{ action: 'Do', expectedResult: 'Done' }],
    });
    assert.equal(test.status, 201);

    const has = async (path, wanted) => {
      const res = await request(server, 'GET', path);
      assert.equal(res.status, 200);
      const list = Array.isArray(res.json) ? res.json : Object.values(res.json.columns).flat();
      return list.some((item) => item.id === wanted);
    };

    await request(server, 'POST', `/api/projects/${id}/archive`);
    assert.equal(await has('/api/projects?status=archived', id), true);
    // "All projects" lists skip archived data...
    assert.equal(await has('/api/requirements', requirement.json.id), false);
    assert.equal(await has('/api/test-cases', test.json.id), false);
    assert.equal(await has('/api/board', requirement.json.id), false);
    // ...but nothing is deleted
    assert.equal(await has(`/api/requirements?projectId=${id}`, requirement.json.id), true);

    const restored = await request(server, 'POST', `/api/projects/${id}/restore`);
    assert.equal(restored.status, 200);
    assert.equal(restored.json.status, 'active');
    assert.equal(await has('/api/projects', id), true);
    assert.equal(await has('/api/projects?status=archived', id), false);
    assert.equal(await has('/api/requirements', requirement.json.id), true);
    assert.equal(await has('/api/test-cases', test.json.id), true);
    assert.equal(await has('/api/board', requirement.json.id), true);
  });

  it('rejects an unknown project status and restoring a missing project', async () => {
    assert.equal((await request(server, 'GET', '/api/projects?status=deleted')).status, 400);
    assert.equal((await request(server, 'POST', '/api/projects/missing/restore')).status, 404);
  });

  it('creates and updates an epic with priority under a project', async () => {
    const proj = await request(server, 'POST', '/api/projects', {
      name: 'Epic Host',
    });
    assert.equal(proj.status, 201);

    const createdEpic = await request(
      server,
      'POST',
      `/api/projects/${proj.json.id}/epics`,
      { title: 'Auth Flow', priority: 'high' }
    );
    assert.equal(createdEpic.status, 201);
    assert.equal(createdEpic.json.priority, 'high');

    const updatedEpic = await request(
      server,
      'PATCH',
      `/api/epics/${createdEpic.json.id}`,
      { priority: 'low' }
    );
    assert.equal(updatedEpic.status, 200);
    assert.equal(updatedEpic.json.priority, 'low');

    const epicsList = await request(server, 'GET', `/api/projects/${proj.json.id}/epics`);
    assert.equal(epicsList.status, 200);
    assert.equal(epicsList.json.length, 1);
    assert.equal(epicsList.json[0].priority, 'low');
  });
});
