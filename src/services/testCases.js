// Module: Test Case Lookup Service (FR-09–13, moved from src/index.js)
// Description: Reads a test case from PostgreSQL or memory. Used by the test case
// routes and by the execution routes.

const { pool, usePg, ensureSchema, testCases } = require('../db');

// (Deniz, İlayda)
function mapTestCaseRow(row) {
  return {
    id: row.id,
    requirementId: row.requirement_id,
    title: row.title,
    description: row.description,
    steps: row.steps,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// (Deniz)
async function findTestCase(id) {
  if (usePg) {
    await ensureSchema();

    const { rows } = await pool.query(
      'SELECT * FROM test_cases WHERE id = $1',
      [id]
    );

    return rows.length
      ? mapTestCaseRow(rows[0])
      : null;
  }

  return testCases.get(id) || null;
}

module.exports = { mapTestCaseRow, findTestCase };
