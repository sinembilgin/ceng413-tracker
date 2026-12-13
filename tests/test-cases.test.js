// (Deniz)

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/index');

function request(server, method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined
      ? JSON.stringify(body)
      : null;

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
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
          try {
            resolve({
              status: res.statusCode,
              json: raw ? JSON.parse(raw) : null,
            });
          } catch (err) {
            reject(err);
          }
        });
      }
    );

    req.on('error', reject);

    if (payload) req.write(payload);
    req.end();
  });
}

describe('FR-09–13 Test Cases', () => {
  let server;
  let requirementId;

  const sampleSteps = [
    {
      action: 'Open login page',
      expectedResult: 'Login form is displayed',
    },
    {
      action: 'Enter valid credentials',
      expectedResult: 'Credentials are accepted',
    },
    {
      action: 'Click Login',
      expectedResult: 'Dashboard is displayed',
    },
  ];

  before(async () => {
    server = http.createServer(app);

    await new Promise((resolve) =>
      server.listen(0, '127.0.0.1', resolve)
    );

    const project = await request(
      server,
      'POST',
      '/api/projects',
      { name: 'Test Case Project' }
    );

    assert.equal(project.status, 201);

    const epic = await request(
      server,
      'POST',
      `/api/projects/${project.json.id}/epics`,
      { title: 'Authentication' }
    );

    assert.equal(epic.status, 201);

    const requirement = await request(
      server,
      'POST',
      `/api/epics/${epic.json.id}/requirements`,
      {
        title: 'User Login',
        acceptanceCriteria: 'Valid users can log in',
      }
    );

    assert.equal(requirement.status, 201);

    requirementId = requirement.json.id;
  });

  after(async () => {
    await new Promise((resolve) =>
      server.close(resolve)
    );
  });

  async function createTestCase(title = 'Valid Login') {
    const result = await request(
      server,
      'POST',
      '/api/test-cases',
      {
        requirementId,
        title,
        description: 'Verify successful login',
        steps: sampleSteps,
      }
    );

    assert.equal(result.status, 201);

    return result.json;
  }

  it('creates a test case with ordered steps', async () => {
    const created = await createTestCase();

    assert.ok(created.id);
    assert.equal(created.requirementId, requirementId);
    assert.equal(created.title, 'Valid Login');
    assert.equal(created.status, 'not_run');
    assert.equal(created.steps.length, 3);

    assert.deepEqual(
      created.steps.map((step) => step.order),
      [1, 2, 3]
    );

    assert.equal(
      new Set(created.steps.map((step) => step.id)).size,
      3
    );
  });

  it('lists and retrieves test cases', async () => {
    const created = await createTestCase('List Test');

    const list = await request(
      server,
      'GET',
      `/api/test-cases?requirementId=${requirementId}`
    );

    assert.equal(list.status, 200);

    assert.ok(
      list.json.some((item) => item.id === created.id)
    );

    assert.ok(
      list.json.every(
        (item) => item.requirementId === requirementId
      )
    );

    const detail = await request(
      server,
      'GET',
      `/api/test-cases/${created.id}`
    );

    assert.equal(detail.status, 200);
    assert.equal(detail.json.id, created.id);
    assert.equal(detail.json.steps.length, 3);
  });

  it('updates a test case and reorders its steps', async () => {
    const created = await createTestCase('Edit Test');

    const reorderedSteps = [
      created.steps[2],
      created.steps[0],
      created.steps[1],
    ];

    const updated = await request(
      server,
      'PATCH',
      `/api/test-cases/${created.id}`,
      {
        title: 'Updated Login Test',
        description: 'Updated description',
        steps: reorderedSteps,
      }
    );

    assert.equal(updated.status, 200);
    assert.equal(updated.json.title, 'Updated Login Test');

    assert.equal(
      updated.json.description,
      'Updated description'
    );

    assert.deepEqual(
      updated.json.steps.map((step) => step.order),
      [1, 2, 3]
    );

    assert.deepEqual(
      updated.json.steps.map((step) => step.id),
      reorderedSteps.map((step) => step.id)
    );

    const detail = await request(
      server,
      'GET',
      `/api/test-cases/${created.id}`
    );

    assert.equal(detail.status, 200);
    assert.deepEqual(detail.json.steps, updated.json.steps);
  });

  it('copies a test case with independent step IDs', async () => {
    const original = await createTestCase('Copy Test');

    const copied = await request(
      server,
      'POST',
      `/api/test-cases/${original.id}/copy`
    );

    assert.equal(copied.status, 201);
    assert.notEqual(copied.json.id, original.id);
    assert.equal(copied.json.title, 'Copy Test (Copy)');
    assert.equal(copied.json.requirementId, requirementId);
    assert.equal(copied.json.status, 'not_run');
    assert.equal(copied.json.description, original.description);

    assert.equal(
      copied.json.steps.length,
      original.steps.length
    );

    copied.json.steps.forEach((step, index) => {
      assert.notEqual(step.id, original.steps[index].id);

      assert.equal(
        step.action,
        original.steps[index].action
      );

      assert.equal(
        step.expectedResult,
        original.steps[index].expectedResult
      );

      assert.equal(step.order, index + 1);
    });

    const edited = await request(
      server,
      'PATCH',
      `/api/test-cases/${copied.json.id}`,
      { title: 'Edited Copy' }
    );

    assert.equal(edited.status, 200);

    const originalDetail = await request(
      server,
      'GET',
      `/api/test-cases/${original.id}`
    );

    assert.equal(originalDetail.status, 200);
    assert.equal(originalDetail.json.title, 'Copy Test');
  });

  it('shows test cases in linked requirements', async () => {
    const created = await createTestCase('Linked Test');

    const detail = await request(
      server,
      'GET',
      `/api/requirements/${requirementId}`
    );

    assert.equal(detail.status, 200);

    assert.ok(
      detail.json.linkedTests.some(
        (test) => test.id === created.id
      )
    );

    assert.equal(
      detail.json.status,
      'waiting_for_tests'
    );

    const list = await request(
      server,
      'GET',
      '/api/requirements'
    );

    assert.equal(list.status, 200);

    const requirement = list.json.find(
      (item) => item.id === requirementId
    );

    assert.ok(requirement);

    assert.equal(
      requirement.linkedTestCount,
      detail.json.linkedTests.length
    );
  });

  it('rejects invalid test case payloads', async () => {
    const emptyTitle = await request(
      server,
      'POST',
      '/api/test-cases',
      {
        requirementId,
        title: '   ',
        steps: sampleSteps,
      }
    );

    assert.equal(emptyTitle.status, 400);

    const emptySteps = await request(
      server,
      'POST',
      '/api/test-cases',
      {
        requirementId,
        title: 'Invalid Test',
        steps: [],
      }
    );

    assert.equal(emptySteps.status, 400);

    const invalidStep = await request(
      server,
      'POST',
      '/api/test-cases',
      {
        requirementId,
        title: 'Invalid Step',
        steps: [
          {
            action: 'Open page',
            expectedResult: '',
          },
        ],
      }
    );

    assert.equal(invalidStep.status, 400);

    const missingRequirement = await request(
      server,
      'POST',
      '/api/test-cases',
      {
        requirementId: 'missing-requirement',
        title: 'Invalid Requirement',
        steps: sampleSteps,
      }
    );

    assert.equal(missingRequirement.status, 404);
  });

  it('returns 404 for missing test cases', async () => {
    const detail = await request(
      server,
      'GET',
      '/api/test-cases/missing-id'
    );

    assert.equal(detail.status, 404);

    const updated = await request(
      server,
      'PATCH',
      '/api/test-cases/missing-id',
      { title: 'Updated' }
    );

    assert.equal(updated.status, 404);

    const copied = await request(
      server,
      'POST',
      '/api/test-cases/missing-id/copy'
    );

    assert.equal(copied.status, 404);
  });

  // (Kemal)
  it('deletes a test case', async () => {
    const created = await request(server, 'POST', '/api/test-cases', {
      requirementId,
      title: 'To be deleted',
      steps: sampleSteps,
    });
    assert.equal(created.status, 201);

    const deleted = await request(server, 'DELETE', `/api/test-cases/${created.json.id}`);
    assert.equal(deleted.status, 204);

    const detail = await request(server, 'GET', `/api/test-cases/${created.json.id}`);
    assert.equal(detail.status, 404);

    const again = await request(server, 'DELETE', `/api/test-cases/${created.json.id}`);
    assert.equal(again.status, 404);
  });
});
