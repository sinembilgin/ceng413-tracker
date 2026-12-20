// Module: History (traceability) API Route
// Description: GET /api/projects/:id/history returns every event of one project
// (sprint, requirement, test case, test run) for the git-graph style History view.

const express = require('express');
const {
  pool,
  usePg,
  ensureSchema,
  projects,
  epics,
  requirements,
  testCases,
  testRuns,
  sprints,
  sprintRequirements,
} = require('../db');
const { buildHistory } = require('../services/history');

// (Kemal)
const router = express.Router();

// (Kemal)
// PostgreSQL modu: her tabloyu proje id'sine göre süz (requirement -> epic -> proje)
async function loadFromPg(projectId) {
  const reqRes = await pool.query(
    `SELECT r.id, r.title, r.priority, r.created_at, e.title AS epic_title
     FROM requirements r JOIN epics e ON e.id = r.epic_id
     WHERE e.project_id = $1`,
    [projectId]
  );
  const tcRes = await pool.query(
    `SELECT tc.id, tc.title, tc.requirement_id, tc.created_at,
            jsonb_array_length(tc.steps) AS step_count
     FROM test_cases tc
     JOIN requirements r ON r.id = tc.requirement_id
     JOIN epics e ON e.id = r.epic_id
     WHERE e.project_id = $1`,
    [projectId]
  );
  const runRes = await pool.query(
    `SELECT tr.id, tr.test_case_id, tr.status, tr.step_results, tr.notes, tr.executed_at
     FROM test_runs tr
     JOIN test_cases tc ON tc.id = tr.test_case_id
     JOIN requirements r ON r.id = tc.requirement_id
     JOIN epics e ON e.id = r.epic_id
     WHERE e.project_id = $1`,
    [projectId]
  );
  const sprintRes = await pool.query(
    `SELECT id, name, state, start_date::text AS start_date,
            end_date::text AS end_date, created_at
     FROM sprints WHERE project_id = $1`,
    [projectId]
  );
  const linkRes = await pool.query(
    `SELECT sr.requirement_id, s.name
     FROM sprint_requirements sr JOIN sprints s ON s.id = sr.sprint_id
     WHERE s.project_id = $1 ORDER BY s.created_at`,
    [projectId]
  );

  const sprintNamesByRequirement = new Map();
  for (const row of linkRes.rows) {
    const list = sprintNamesByRequirement.get(row.requirement_id) || [];
    list.push(row.name);
    sprintNamesByRequirement.set(row.requirement_id, list);
  }

  return {
    requirements: reqRes.rows.map((r) => ({
      id: r.id, title: r.title, priority: r.priority,
      createdAt: r.created_at, epicTitle: r.epic_title,
    })),
    testCases: tcRes.rows.map((t) => ({
      id: t.id, title: t.title, requirementId: t.requirement_id,
      createdAt: t.created_at, stepCount: Number(t.step_count),
    })),
    runs: runRes.rows.map((run) => ({
      id: run.id, testCaseId: run.test_case_id, status: run.status,
      stepResults: run.step_results, notes: run.notes, executedAt: run.executed_at,
    })),
    sprints: sprintRes.rows.map((s) => ({
      id: s.id, name: s.name, state: s.state, startDate: s.start_date,
      endDate: s.end_date, createdAt: s.created_at,
    })),
    sprintNamesByRequirement,
  };
}

// (Kemal)
// Bellek modu: aynı veriyi Map'lerden topla
function loadFromMemory(projectId) {
  const epicTitle = new Map();
  for (const e of epics.values()) {
    if (e.projectId === projectId) epicTitle.set(e.id, e.title);
  }

  const reqList = Array.from(requirements.values())
    .filter((r) => epicTitle.has(r.epicId))
    .map((r) => ({ ...r, epicTitle: epicTitle.get(r.epicId) }));
  const reqIds = new Set(reqList.map((r) => r.id));

  const tcList = Array.from(testCases.values())
    .filter((t) => reqIds.has(t.requirementId))
    .map((t) => ({ ...t, stepCount: (t.steps || []).length }));
  const tcIds = new Set(tcList.map((t) => t.id));

  const runList = Array.from(testRuns.values()).filter((run) => tcIds.has(run.testCaseId));
  const sprintList = Array.from(sprints.values())
    .filter((s) => s.projectId === projectId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const sprintNamesByRequirement = new Map();
  for (const s of sprintList) {
    for (const reqId of sprintRequirements.get(s.id) || []) {
      const list = sprintNamesByRequirement.get(reqId) || [];
      list.push(s.name);
      sprintNamesByRequirement.set(reqId, list);
    }
  }

  return {
    requirements: reqList,
    testCases: tcList,
    runs: runList,
    sprints: sprintList,
    sprintNamesByRequirement,
  };
}

// (Kemal)
// Projenin tüm geçmişi: lane'ler (requirement'lar) + olaylar (yeniden eskiye)
router.get('/projects/:id/history', async (req, res) => {
  try {
    const projectId = req.params.id;
    let project;
    let data;

    if (usePg) {
      await ensureSchema();
      const { rows } = await pool.query('SELECT id, name FROM projects WHERE id = $1', [projectId]);
      project = rows[0];
      if (project) data = await loadFromPg(projectId);
    } else {
      project = projects.get(projectId);
      if (project) data = loadFromMemory(projectId);
    }

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const { lanes, events } = buildHistory(data);
    return res.status(200).json({
      project: { id: project.id, name: project.name },
      lanes,
      events,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
