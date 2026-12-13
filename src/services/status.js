// Module: Status Service (FR-18–24 core rules, moved from src/index.js)
// Description: Derives test and requirement status. Shared by requirements,
// execution/board and sprints, so the rules live in one place.

const { pool, usePg, testCases } = require('../db');

// (Arda)
// A test: any failed step -> failed, all steps passed -> passed, else not_run
function deriveTestStatus(stepResults) {
  if (!Array.isArray(stepResults) || stepResults.length === 0) {
    return 'not_run';
  }
  if (stepResults.some((step) => step.status === 'failed')) {
    return 'failed';
  }
  if (stepResults.every((step) => step.status === 'passed')) {
    return 'passed';
  }
  return 'not_run';
}

// (İlayda)
// A requirement: no tests -> waiting_for_tests, any failed -> failed,
// all passed -> verified, otherwise waiting_for_tests
function deriveRequirementStatus(tests) {
  if (!Array.isArray(tests) || tests.length === 0) return 'waiting_for_tests';
  if (tests.some((t) => t.status === 'failed')) return 'failed';
  if (tests.every((t) => t.status === 'passed')) return 'verified';
  return 'waiting_for_tests';
}

// (İlayda, Deniz)
// The tests linked to a requirement, with their current status
async function fetchLinkedTests(requirementId) {

  if (!usePg) {
    return Array.from(testCases.values())
      .filter((test) => test.requirementId === requirementId)
      .map((test) => ({
        id: test.id,
        title: test.title,
        status: test.status,
      }));
  }

  try {
    const reg = await pool.query(
      "SELECT to_regclass('public.test_cases') AS table_name"
    );
    if (!reg.rows[0] || !reg.rows[0].table_name) return [];
    const { rows } = await pool.query(
      'SELECT * FROM test_cases WHERE requirement_id = $1',
      [requirementId]
    );
    return rows.map((row) => ({
      id: row.id,
      title: row.title || row.name || 'Untitled test',
      status: row.status || 'not_run',
    }));
  } catch (err) {
    if (err.code === '42P01' || err.code === '42703') return [];
    throw err;
  }
}

// (Kemal)
// How many linked tests passed / failed / not run yet (for the Tests column in the requirements table)
function summarizeTests(linkedTests) {
  const summary = { passed: 0, failed: 0, notRun: 0 };
  for (const t of linkedTests) {
    if (t.status === 'passed') summary.passed += 1;
    else if (t.status === 'failed') summary.failed += 1;
    else summary.notRun += 1;
  }
  return summary;
}

module.exports = { deriveTestStatus, deriveRequirementStatus, fetchLinkedTests, summarizeTests };
