// (Arda)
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

describe('FR-18–24 Execution and Live Status', () => {
  let server;
  let projectId;
  let epicId;
  let requirementId;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    const proj = await request(server, 'POST', '/api/projects', {
      name: 'Execution Tracker Project',
    });
    assert.equal(proj.status, 201);
    projectId = proj.json.id;

    const epic = await request(
      server,
      'POST',
      `/api/projects/${projectId}/epics`,
      { title: 'Checkout Flow', priority: 'high' }
    );
    assert.equal(epic.status, 201);
    epicId = epic.json.id;

    const reqRes = await request(
      server,
      'POST',
      `/api/epics/${epicId}/requirements`,
      {
        title: 'Card Payment Verification',
        acceptanceCriteria: 'Valid payments succeed and invalid cards fail',
        priority: 'high',
      }
    );
    assert.equal(reqRes.status, 201);
    requirementId = reqRes.json.id;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  async function createTwoStepTest(title) {
    const res = await request(server, 'POST', '/api/test-cases', {
      requirementId,
      title,
      steps: [
        { action: 'Enter card details', expectedResult: 'Card format accepted' },
        { action: 'Submit payment', expectedResult: 'Receipt displayed' },
      ],
    });
    assert.equal(res.status, 201);
    return res.json;
  }

  it('marks test failed when any step fails and derives failed requirement status', async () => {
    const tc1 = await createTwoStepTest('Payment Happy Path');
    const tc2 = await createTwoStepTest('Payment Retry Path');

    // Before running tests, requirement is waiting_for_tests on the board
    const initialBoard = await request(
      server,
      'GET',
      `/api/board?projectId=${projectId}`
    );
    assert.equal(initialBoard.status, 200);
    assert.equal(initialBoard.json.summary.waitingForTests, 1);

    // Fail step 2 of tc1 -> test failed -> requirement failed (even though tc2 is not_run)
    const failRun = await request(
      server,
      'POST',
      `/api/test-cases/${tc1.id}/runs`,
      {
        notes: 'Gateway timeout on step 2',
        stepResults: [
          { stepId: tc1.steps[0].id, status: 'passed', actualResult: 'Form valid' },
          { stepId: tc1.steps[1].id, status: 'failed', actualResult: '504 error' },
        ],
      }
    );
    assert.equal(failRun.status, 201);
    assert.equal(failRun.json.status, 'failed');
    assert.equal(failRun.json.requirementStatus, 'failed');

    const updatedTc = await request(server, 'GET', `/api/test-cases/${tc1.id}`);
    assert.equal(updatedTc.json.status, 'failed');

    const failedBoard = await request(
      server,
      'GET',
      `/api/board?projectId=${projectId}`
    );
    assert.equal(failedBoard.json.summary.failed, 1);
    assert.equal(failedBoard.json.columns.failed[0].id, requirementId);

    // Re-run tc1 with all steps passed -> tc1 passed, but tc2 is still not_run -> waiting_for_tests
    const passTc1 = await request(
      server,
      'POST',
      `/api/test-cases/${tc1.id}/runs`,
      {
        notes: 'Fixed gateway timeout',
        stepResults: [
          { stepId: tc1.steps[0].id, status: 'passed' },
          { stepId: tc1.steps[1].id, status: 'passed' },
        ],
      }
    );
    assert.equal(passTc1.status, 201);
    assert.equal(passTc1.json.status, 'passed');
    assert.equal(passTc1.json.requirementStatus, 'waiting_for_tests');

    // Pass all steps of tc2 -> all tests passed -> requirement becomes verified
    const passTc2 = await request(
      server,
      'POST',
      `/api/test-cases/${tc2.id}/runs`,
      {
        stepResults: [
          { stepId: tc2.steps[0].id, status: 'passed' },
          { stepId: tc2.steps[1].id, status: 'passed' },
        ],
      }
    );
    assert.equal(passTc2.status, 201);
    assert.equal(passTc2.json.status, 'passed');
    assert.equal(passTc2.json.requirementStatus, 'verified');

    const verifiedBoard = await request(
      server,
      'GET',
      `/api/board?epicId=${epicId}`
    );
    assert.equal(verifiedBoard.json.summary.verified, 1);
    assert.equal(verifiedBoard.json.columns.verified[0].testSummary.passed, 2);
  });

  it('preserves execution history in reverse chronological order (FR-24)', async () => {
    const tc = await createTwoStepTest('History Tracking Test');

    await request(server, 'POST', `/api/test-cases/${tc.id}/runs`, {
      notes: 'First attempt',
      stepResults: [
        { stepId: tc.steps[0].id, status: 'passed' },
        { stepId: tc.steps[1].id, status: 'failed', actualResult: 'Bug #1' },
      ],
    });

    await new Promise((resolve) => setTimeout(resolve, 15));

    await request(server, 'POST', `/api/test-cases/${tc.id}/runs`, {
      notes: 'Second attempt after fix',
      stepResults: [
        { stepId: tc.steps[0].id, status: 'passed' },
        { stepId: tc.steps[1].id, status: 'passed', actualResult: 'Resolved' },
      ],
    });

    const history = await request(
      server,
      'GET',
      `/api/test-cases/${tc.id}/runs`
    );
    assert.equal(history.status, 200);
    assert.equal(history.json.length, 2);
    assert.equal(history.json[0].status, 'passed');
    assert.equal(history.json[0].notes, 'Second attempt after fix');
    assert.equal(history.json[1].status, 'failed');
    assert.equal(history.json[1].stepResults[1].actualResult, 'Bug #1');
  });

  it('rejects invalid execution payloads and returns 404 for unknown test cases', async () => {
    const tc = await createTwoStepTest('Validation Test');

    // Missing second step result
    const missingStep = await request(
      server,
      'POST',
      `/api/test-cases/${tc.id}/runs`,
      {
        stepResults: [{ stepId: tc.steps[0].id, status: 'passed' }],
      }
    );
    assert.equal(missingStep.status, 400);

    // Invalid status value
    const badStatus = await request(
      server,
      'POST',
      `/api/test-cases/${tc.id}/runs`,
      {
        stepResults: [
          { stepId: tc.steps[0].id, status: 'skipped' },
          { stepId: tc.steps[1].id, status: 'passed' },
        ],
      }
    );
    assert.equal(badStatus.status, 400);

    // Unknown test case
    const notFoundPost = await request(
      server,
      'POST',
      '/api/test-cases/non-existent-id/runs',
      { stepResults: [] }
    );
    assert.equal(notFoundPost.status, 404);

    const notFoundGet = await request(
      server,
      'GET',
      '/api/test-cases/non-existent-id/runs'
    );
    assert.equal(notFoundGet.status, 404);
  });
});