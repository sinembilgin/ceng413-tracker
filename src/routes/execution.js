// Module: FR-18–24 Execution & Live Status API Routes
// Description: Run a test step by step, keep execution history, live status board.

const express = require('express');
const {
  crypto,
  pool,
  usePg,
  ensureSchema,
  projects,
  epics,
  requirements,
  testCases,
  testRuns,
  sprintRequirements,
} = require('../db');
const { deriveTestStatus, deriveRequirementStatus, fetchLinkedTests } = require('../services/status');
const { findTestCase } = require('../services/testCases');

// (Kemal)
const router = express.Router();

// (Arda)
function mapTestRunRow(row) {
  return {
    id: row.id,
    testCaseId: row.test_case_id,
    status: row.status,
    stepResults: row.step_results,
    notes: row.notes,
    executedAt: row.executed_at,
  };
}

// (Arda)
function buildStepResults(testSteps, submittedResults) {
  if (!Array.isArray(submittedResults) || submittedResults.length === 0) {
    throw new Error('Step results are required');
  }

  if (submittedResults.length !== testSteps.length) {
    throw new Error('Every test step must have a result');
  }

  const resultByStepId = new Map();
  for (const item of submittedResults) {
    if (!item || typeof item.stepId !== 'string' || !item.stepId.trim()) {
      throw new Error('Each step result requires a valid stepId');
    }
    if (item.status !== 'passed' && item.status !== 'failed') {
      throw new Error('Step status must be passed or failed');
    }
    if (item.actualResult !== undefined && typeof item.actualResult !== 'string') {
      throw new Error('Invalid actualResult');
    }
    if (resultByStepId.has(item.stepId)) {
      throw new Error('Duplicate step result');
    }
    resultByStepId.set(item.stepId, item);
  }

  return testSteps.map((step) => {
    const submitted = resultByStepId.get(step.id);
    if (!submitted) {
      throw new Error(`Missing result for step ${step.order}`);
    }
    return {
      stepId: step.id,
      order: step.order,
      action: step.action,
      expectedResult: step.expectedResult,
      status: submitted.status,
      actualResult: submitted.actualResult ? submitted.actualResult.trim() : '',
    };
  });
}

// (Arda)
async function recordTestRun(testCase, testRun) {
  if (usePg) {
    await ensureSchema();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const runResult = await client.query(
        `INSERT INTO test_runs (id, test_case_id, status, step_results, notes, executed_at)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6)
         RETURNING *`,
        [
          testRun.id,
          testRun.testCaseId,
          testRun.status,
          JSON.stringify(testRun.stepResults),
          testRun.notes,
          testRun.executedAt,
        ]
      );
      await client.query(
        `UPDATE test_cases SET status = $1, updated_at = $2 WHERE id = $3`,
        [testRun.status, testRun.executedAt, testCase.id]
      );
      await client.query('COMMIT');
      return mapTestRunRow(runResult.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  testRuns.set(testRun.id, testRun);
  testCases.set(testCase.id, {
    ...testCase,
    status: testRun.status,
    updatedAt: testRun.executedAt,
  });
  return testRun;
}

// (Arda)
// Execute a test case and record step results (FR-18–21)
router.post('/test-cases/:id/runs', async (req, res) => {
  const { stepResults, notes } = req.body || {};

  if (notes !== undefined && typeof notes !== 'string') {
    return res.status(400).json({ error: 'Invalid notes' });
  }

  try {
    const testCase = await findTestCase(req.params.id);
    if (!testCase) {
      return res.status(404).json({ error: 'Test case not found' });
    }

    let normalizedStepResults;
    try {
      normalizedStepResults = buildStepResults(testCase.steps, stepResults);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }

    const derivedStatus = deriveTestStatus(normalizedStepResults);
    const executedAt = new Date().toISOString();

    const testRun = {
      id: crypto.randomUUID(),
      testCaseId: testCase.id,
      status: derivedStatus,
      stepResults: normalizedStepResults,
      notes: notes ? notes.trim() : '',
      executedAt,
    };

    const savedRun = await recordTestRun(testCase, testRun);
    const linkedTests = await fetchLinkedTests(testCase.requirementId);
    const requirementStatus = deriveRequirementStatus(linkedTests);

    return res.status(201).json({
      ...savedRun,
      requirementId: testCase.requirementId,
      requirementStatus,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// (Arda)
// List execution history for a test case (FR-24)
router.get('/test-cases/:id/runs', async (req, res) => {
  try {
    const testCase = await findTestCase(req.params.id);
    if (!testCase) {
      return res.status(404).json({ error: 'Test case not found' });
    }

    if (usePg) {
      await ensureSchema();
      const { rows } = await pool.query(
        `SELECT * FROM test_runs
         WHERE test_case_id = $1
         ORDER BY executed_at DESC`,
        [testCase.id]
      );
      return res.status(200).json(rows.map(mapTestRunRow));
    }

    const runs = Array.from(testRuns.values())
      .filter((run) => run.testCaseId === testCase.id)
      .sort((a, b) => b.executedAt.localeCompare(a.executedAt));

    return res.status(200).json(runs);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// (Arda)
// Live status board summary and columns (FR-22–23)
router.get('/board', async (req, res) => {
  const { projectId, epicId, sprintId } = req.query; // sprintId: (Kemal)

  try {
    let items = [];

    if (usePg) {
      await ensureSchema();
      const conditions = [];
      const params = [];

      if (projectId) {
        params.push(projectId);
        conditions.push(`e.project_id = $${params.length}`);
      }
      if (epicId) {
        params.push(epicId);
        conditions.push(`r.epic_id = $${params.length}`);
      }
      // (Kemal) Sadece bu sprintteki requirement'lar
      if (sprintId) {
        params.push(sprintId);
        conditions.push(
          `r.id IN (SELECT requirement_id FROM sprint_requirements WHERE sprint_id = $${params.length})`
        );
      }

      // "All projects": skip requirements of archived projects
      if (!projectId && !epicId && !sprintId) {
        conditions.push("p.status = 'active'");
      }

      const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT r.id, r.epic_id, r.title, r.priority, r.created_at, r.updated_at,
                e.title AS epic_title, e.project_id
         FROM requirements r
         JOIN epics e ON e.id = r.epic_id
         JOIN projects p ON p.id = e.project_id
         ${whereClause}
         ORDER BY r.created_at DESC`,
        params
      );

      items = await Promise.all(
        rows.map(async (row) => {
          const linkedTests = await fetchLinkedTests(row.id);
          return {
            id: row.id,
            epicId: row.epic_id,
            epicTitle: row.epic_title,
            projectId: row.project_id,
            title: row.title,
            priority: row.priority,
            status: deriveRequirementStatus(linkedTests),
            testSummary: {
              total: linkedTests.length,
              passed: linkedTests.filter((t) => t.status === 'passed').length,
              failed: linkedTests.filter((t) => t.status === 'failed').length,
              notRun: linkedTests.filter((t) => t.status === 'not_run').length,
            },
          };
        })
      );
    } else {
      items = Array.from(requirements.values())
        .map((reqItem) => {
          const epic = epics.get(reqItem.epicId);
          const linkedTests = Array.from(testCases.values()).filter(
            (t) => t.requirementId === reqItem.id
          );
          return {
            id: reqItem.id,
            epicId: reqItem.epicId,
            epicTitle: epic ? epic.title : '',
            projectId: epic ? epic.projectId : '',
            title: reqItem.title,
            priority: reqItem.priority,
            status: deriveRequirementStatus(linkedTests),
            createdAt: reqItem.createdAt,
            testSummary: {
              total: linkedTests.length,
              passed: linkedTests.filter((t) => t.status === 'passed').length,
              failed: linkedTests.filter((t) => t.status === 'failed').length,
              notRun: linkedTests.filter((t) => t.status === 'not_run').length,
            },
          };
        })
        .filter((item) => {
          if (projectId && item.projectId !== projectId) return false;
          if (epicId && item.epicId !== epicId) return false;
          // "All projects": skip requirements of archived projects
          if (!projectId && !epicId && !sprintId && projects.get(item.projectId)?.status === 'archived') return false;
          // (Kemal) sprint filtresi
          if (sprintId) {
            const ids = sprintRequirements.get(sprintId) || new Set();
            if (!ids.has(item.id)) return false;
          }
          return true;
        })
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    }

    const columns = {
      waiting_for_tests: items.filter((i) => i.status === 'waiting_for_tests'),
      failed: items.filter((i) => i.status === 'failed'),
      verified: items.filter((i) => i.status === 'verified'),
    };

    return res.status(200).json({
      summary: {
        totalRequirements: items.length,
        waitingForTests: columns.waiting_for_tests.length,
        failed: columns.failed.length,
        verified: columns.verified.length,
      },
      columns,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
