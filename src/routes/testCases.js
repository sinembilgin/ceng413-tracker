// Module: FR-09–13 Test Cases API Routes
// Description: Test cases linked to requirements, ordered steps, edit, filter, copy.

const express = require('express');
const { crypto, pool, usePg, ensureSchema, projects, epics, requirements, testCases, testRuns } = require('../db');
const { mapTestCaseRow, findTestCase } = require('../services/testCases');

// (Kemal)
const router = express.Router();

// (Deniz)
function normalizeTestSteps(steps, existingSteps = []) {
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new Error('At least one test step is required');
  }

  const existingIds = new Set(
    existingSteps.map((step) => step.id)
  );
  const usedIds = new Set();

  return steps.map((step, index) => {
    if (
      !step ||
      typeof step.action !== 'string' ||
      !step.action.trim() ||
      typeof step.expectedResult !== 'string' ||
      !step.expectedResult.trim()
    ) {
      throw new Error(
        `Step ${index + 1} requires an action and expected result`
      );
    }

    const id = existingIds.has(step.id)
      ? step.id
      : crypto.randomUUID();

    if (usedIds.has(id)) {
      throw new Error('Duplicate step ID');
    }

    usedIds.add(id);

    return {
      id,
      order: index + 1,
      action: step.action.trim(),
      expectedResult: step.expectedResult.trim(),
    };
  });
}

// (Deniz)
async function requirementExists(requirementId) {
  if (usePg) {
    await ensureSchema();

    const result = await pool.query(
      'SELECT id FROM requirements WHERE id = $1',
      [requirementId]
    );

    return result.rowCount > 0;
  }

  return requirements.has(requirementId);
}

// (Deniz)
async function insertTestCase(testCase) {
  if (usePg) {
    await ensureSchema();

    const { rows } = await pool.query(
      `INSERT INTO test_cases
        (id, requirement_id, title, description,
         steps, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
       RETURNING *`,
      [
        testCase.id,
        testCase.requirementId,
        testCase.title,
        testCase.description,
        JSON.stringify(testCase.steps),
        testCase.status,
        testCase.createdAt,
        testCase.updatedAt,
      ]
    );

    return mapTestCaseRow(rows[0]);
  }

  testCases.set(testCase.id, testCase);
  return testCase;
}

// (Deniz)
router.post('/test-cases', async (req, res) => {
  const {
    requirementId,
    title,
    description,
    steps,
  } = req.body || {};

  if (
    typeof requirementId !== 'string' ||
    !requirementId.trim()
  ) {
    return res.status(400).json({
      error: 'Requirement ID is required',
    });
  }

  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({
      error: 'Test case title is required',
    });
  }

  if (
    description !== undefined &&
    typeof description !== 'string'
  ) {
    return res.status(400).json({
      error: 'Invalid description',
    });
  }

  let normalizedSteps;

  try {
    normalizedSteps = normalizeTestSteps(steps);
  } catch (err) {
    return res.status(400).json({
      error: err.message,
    });
  }

  try {
    if (!(await requirementExists(requirementId.trim()))) {
      return res.status(404).json({
        error: 'Requirement not found',
      });
    }

    const now = new Date().toISOString();

    const testCase = {
      id: crypto.randomUUID(),
      requirementId: requirementId.trim(),
      title: title.trim(),
      description: description?.trim() || '',
      steps: normalizedSteps,
      status: 'not_run',
      createdAt: now,
      updatedAt: now,
    };

    const saved = await insertTestCase(testCase);

    return res.status(201).json(saved);
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      error: 'Internal server error',
    });
  }
});

// (Deniz)
// List test cases
router.get('/test-cases', async (req, res) => {
  const { requirementId } = req.query;

  if (
    requirementId !== undefined &&
    typeof requirementId !== 'string'
  ) {
    return res.status(400).json({
      error: 'Invalid requirement filter',
    });
  }

  try {
    let list;

    if (usePg) {
      await ensureSchema();

      const { rows } = requirementId
        ? await pool.query(
            `SELECT * FROM test_cases
             WHERE requirement_id = $1
             ORDER BY created_at DESC`,
            [requirementId]
          )
        : await pool.query(
            // no filter: skip test cases of archived projects
            `SELECT t.* FROM test_cases t
             JOIN requirements r ON r.id = t.requirement_id
             JOIN epics e ON e.id = r.epic_id
             JOIN projects p ON p.id = e.project_id
             WHERE p.status = 'active'
             ORDER BY t.created_at DESC`
          );

      list = rows.map(mapTestCaseRow);
    } else {
      list = Array.from(testCases.values())
        .filter((test) => {
          if (requirementId) return test.requirementId === requirementId;
          // no filter: skip test cases of archived projects
          const epic = epics.get(requirements.get(test.requirementId)?.epicId);
          return projects.get(epic?.projectId)?.status !== 'archived';
        })
        .sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
    }

    return res.status(200).json(list);
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      error: 'Internal server error',
    });
  }
});

// (Deniz)
// Get test case details
router.get('/test-cases/:id', async (req, res) => {
  try {
    const testCase = await findTestCase(req.params.id);

    if (!testCase) {
      return res.status(404).json({
        error: 'Test case not found',
      });
    }

    return res.status(200).json(testCase);
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      error: 'Internal server error',
    });
  }
});

// (Deniz)
// Update a test case
router.patch('/test-cases/:id', async (req, res) => {
  const {
    requirementId,
    title,
    description,
    steps,
  } = req.body || {};

  if (
    title !== undefined &&
    (typeof title !== 'string' || !title.trim())
  ) {
    return res.status(400).json({
      error: 'Invalid test case title',
    });
  }

  if (
    description !== undefined &&
    typeof description !== 'string'
  ) {
    return res.status(400).json({
      error: 'Invalid description',
    });
  }

  if (
    requirementId !== undefined &&
    (typeof requirementId !== 'string' ||
      !requirementId.trim())
  ) {
    return res.status(400).json({
      error: 'Invalid requirement ID',
    });
  }

  try {
    const current = await findTestCase(req.params.id);

    if (!current) {
      return res.status(404).json({
        error: 'Test case not found',
      });
    }

    const nextRequirementId =
      requirementId !== undefined
        ? requirementId.trim()
        : current.requirementId;

    if (!(await requirementExists(nextRequirementId))) {
      return res.status(404).json({
        error: 'Requirement not found',
      });
    }

    let nextSteps = current.steps;

    if (steps !== undefined) {
      try {
        nextSteps = normalizeTestSteps(
          steps,
          current.steps
        );
      } catch (err) {
        return res.status(400).json({
          error: err.message,
        });
      }
    }

    const updated = {
      ...current,
      requirementId: nextRequirementId,
      title:
        title !== undefined
          ? title.trim()
          : current.title,
      description:
        description !== undefined
          ? description.trim()
          : current.description,
      steps: nextSteps,
      updatedAt: new Date().toISOString(),
    };

    if (usePg) {
      const { rows } = await pool.query(
        `UPDATE test_cases
         SET requirement_id = $1,
             title = $2,
             description = $3,
             steps = $4::jsonb,
             updated_at = $5
         WHERE id = $6
         RETURNING *`,
        [
          updated.requirementId,
          updated.title,
          updated.description,
          JSON.stringify(updated.steps),
          updated.updatedAt,
          updated.id,
        ]
      );

      if (!rows.length) {
        return res.status(404).json({
          error: 'Test case not found',
        });
      }

      return res.status(200).json(
        mapTestCaseRow(rows[0])
      );
    }

    testCases.set(updated.id, updated);

    return res.status(200).json(updated);
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      error: 'Internal server error',
    });
  }
});

// (Deniz)
// Copy a test case with its ordered steps
router.post('/test-cases/:id/copy', async (req, res) => {
  try {
    const original = await findTestCase(req.params.id);

    if (!original) {
      return res.status(404).json({
        error: 'Test case not found',
      });
    }

    const now = new Date().toISOString();

    const copied = {
      id: crypto.randomUUID(),
      requirementId: original.requirementId,
      title: `${original.title} (Copy)`,
      description: original.description,
      steps: original.steps.map((step, index) => ({
        id: crypto.randomUUID(),
        order: index + 1,
        action: step.action,
        expectedResult: step.expectedResult,
      })),
      status: 'not_run',
      createdAt: now,
      updatedAt: now,
    };

    const saved = await insertTestCase(copied);

    return res.status(201).json(saved);
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      error: 'Internal server error',
    });
  }
});

// (Kemal)
// Delete a test case. Its runs go with it (DB: ON DELETE CASCADE; memory: we remove them here),
// so the requirement's derived status is recalculated from the tests that are left.
router.delete('/test-cases/:id', async (req, res) => {
  try {
    if (usePg) {
      await ensureSchema();
      const result = await pool.query('DELETE FROM test_cases WHERE id = $1', [req.params.id]);
      if (result.rowCount === 0) return res.status(404).json({ error: 'Test case not found' });
      return res.status(204).end();
    }

    if (!testCases.delete(req.params.id)) {
      return res.status(404).json({ error: 'Test case not found' });
    }
    for (const [runId, run] of testRuns) {
      if (run.testCaseId === req.params.id) testRuns.delete(runId);
    }
    return res.status(204).end();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
