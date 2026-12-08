const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const port = Number(process.env.PORT) || 8080;
const databaseUrl = process.env.DATABASE_URL;
const usePg = Boolean(databaseUrl);

app.use(express.json());

const pool = usePg
  ? new Pool({
      connectionString: databaseUrl,
      ssl:
        process.env.PGSSLMODE === 'require'
          ? { rejectUnauthorized: false }
          : undefined,
    })
  : null;

const projects = new Map();
const epics = new Map();
const requirements = new Map();
const testCases = new Map();
const testRuns = new Map();

let dbInitialized = !usePg;
let initPromise = null;

async function ensureSchema() {
  if (!usePg || dbInitialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active'
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS epics (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          priority TEXT NOT NULL DEFAULT 'medium'
        );
      `);
            await pool.query(`
        CREATE TABLE IF NOT EXISTS requirements (
          id TEXT PRIMARY KEY,
          epic_id TEXT NOT NULL REFERENCES epics(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          acceptance_criteria TEXT NOT NULL DEFAULT '',
          priority TEXT NOT NULL DEFAULT 'medium',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS test_cases (
          id TEXT PRIMARY KEY,
          requirement_id TEXT NOT NULL REFERENCES requirements(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          steps JSONB NOT NULL DEFAULT '[]'::jsonb,
          status TEXT NOT NULL DEFAULT 'not_run',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

            await pool.query(`
        CREATE TABLE IF NOT EXISTS test_runs (
          id TEXT PRIMARY KEY,
          test_case_id TEXT NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
          status TEXT NOT NULL,
          step_results JSONB NOT NULL DEFAULT '[]'::jsonb,
          notes TEXT NOT NULL DEFAULT '',
          executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      dbInitialized = true;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

function mapEpicRow(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    priority: row.priority,
  };
}
function deriveRequirementStatus(tests) {
  if (!Array.isArray(tests) || tests.length === 0) return 'waiting_for_tests';
  if (tests.some((t) => t.status === 'failed')) return 'failed';
  if (tests.every((t) => t.status === 'passed')) return 'verified';
  return 'waiting_for_tests';
}

function mapRequirementRow(row, linkedTests = []) {
  return {
    id: row.id,
    epicId: row.epic_id,
    title: row.title,
    description: row.description,
    acceptanceCriteria: row.acceptance_criteria,
    priority: row.priority,
    status: deriveRequirementStatus(linkedTests),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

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
app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/readyz', async (_req, res) => {
  try {
    if (usePg) {
      await ensureSchema();
      await pool.query('SELECT 1');
    }
    res.status(200).json({ status: 'ready', storage: usePg ? 'postgres' : 'memory' });
  } catch (err) {
    res.status(503).json({ status: 'not_ready', error: err.message });
  }
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'ui', 'index.html'));
});

app.get('/api/projects', async (_req, res) => {
  try {
    if (usePg) {
      await ensureSchema();
      const { rows } = await pool.query(
        "SELECT id, name, description, status FROM projects WHERE status = 'active'"
      );
      return res.status(200).json(rows);
    }
    const activeProjects = Array.from(projects.values()).filter(
      (p) => p.status === 'active'
    );
    return res.status(200).json(activeProjects);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects', async (req, res) => {
  const { name, description } = req.body || {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Project name is required' });
  }
  const id = crypto.randomUUID();
  const project = {
    id,
    name: name.trim(),
    description: typeof description === 'string' ? description.trim() : '',
    status: 'active',
  };
  try {
    if (usePg) {
      await ensureSchema();
      const { rows } = await pool.query(
        `INSERT INTO projects (id, name, description, status)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, description, status`,
        [project.id, project.name, project.description, project.status]
      );
      return res.status(201).json(rows[0]);
    }
    projects.set(id, project);
    return res.status(201).json(project);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/projects/:id', async (req, res) => {
  const { name, description } = req.body || {};
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    return res.status(400).json({ error: 'Invalid project name' });
  }
  if (description !== undefined && typeof description !== 'string') {
    return res.status(400).json({ error: 'Invalid project description' });
  }

  try {
    if (usePg) {
      await ensureSchema();
      const existing = await pool.query(
        'SELECT id, name, description, status FROM projects WHERE id = $1',
        [req.params.id]
      );
      if (existing.rowCount === 0) {
        return res.status(404).json({ error: 'Project not found' });
      }
      const current = existing.rows[0];
      const nextName = name !== undefined ? name.trim() : current.name;
      const nextDesc =
        description !== undefined ? description.trim() : current.description;
      const { rows } = await pool.query(
        `UPDATE projects SET name = $1, description = $2 WHERE id = $3
         RETURNING id, name, description, status`,
        [nextName, nextDesc, req.params.id]
      );
      return res.status(200).json(rows[0]);
    }

    const project = projects.get(req.params.id);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    if (name !== undefined) project.name = name.trim();
    if (description !== undefined) project.description = description.trim();
    projects.set(project.id, project);
    return res.status(200).json(project);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/archive', async (req, res) => {
  try {
    if (usePg) {
      await ensureSchema();
      const { rows } = await pool.query(
        `UPDATE projects SET status = 'archived' WHERE id = $1
         RETURNING id, name, description, status`,
        [req.params.id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Project not found' });
      }
      return res.status(200).json(rows[0]);
    }

    const project = projects.get(req.params.id);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    project.status = 'archived';
    projects.set(project.id, project);
    return res.status(200).json(project);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/epics', async (req, res) => {
  try {
    if (usePg) {
      await ensureSchema();
      const proj = await pool.query('SELECT id FROM projects WHERE id = $1', [
        req.params.id,
      ]);
      if (proj.rowCount === 0) {
        return res.status(404).json({ error: 'Project not found' });
      }
      const { rows } = await pool.query(
        'SELECT id, project_id, title, priority FROM epics WHERE project_id = $1',
        [req.params.id]
      );
      return res.status(200).json(rows.map(mapEpicRow));
    }

    const project = projects.get(req.params.id);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    const list = Array.from(epics.values()).filter(
      (e) => e.projectId === project.id
    );
    return res.status(200).json(list);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/epics', async (req, res) => {
  const { title, priority } = req.body || {};
  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Epic title is required' });
  }
  const allowedPriorities = ['high', 'medium', 'low'];
  const normalizedPriority = priority || 'medium';
  if (!allowedPriorities.includes(normalizedPriority)) {
    return res.status(400).json({ error: 'Invalid priority' });
  }

  try {
    if (usePg) {
      await ensureSchema();
      const proj = await pool.query('SELECT id FROM projects WHERE id = $1', [
        req.params.id,
      ]);
      if (proj.rowCount === 0) {
        return res.status(404).json({ error: 'Project not found' });
      }
      const id = crypto.randomUUID();
      const { rows } = await pool.query(
        `INSERT INTO epics (id, project_id, title, priority)
         VALUES ($1, $2, $3, $4)
         RETURNING id, project_id, title, priority`,
        [id, req.params.id, title.trim(), normalizedPriority]
      );
      return res.status(201).json(mapEpicRow(rows[0]));
    }

    const project = projects.get(req.params.id);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    const id = crypto.randomUUID();
    const epic = {
      id,
      projectId: project.id,
      title: title.trim(),
      priority: normalizedPriority,
    };
    epics.set(id, epic);
    return res.status(201).json(epic);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/epics/:epicId', async (req, res) => {
  const { title, priority } = req.body || {};
  const allowedPriorities = ['high', 'medium', 'low'];
  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return res.status(400).json({ error: 'Invalid epic title' });
  }
  if (priority !== undefined && !allowedPriorities.includes(priority)) {
    return res.status(400).json({ error: 'Invalid priority' });
  }

  try {
    if (usePg) {
      await ensureSchema();
      const existing = await pool.query(
        'SELECT id, project_id, title, priority FROM epics WHERE id = $1',
        [req.params.epicId]
      );
      if (existing.rowCount === 0) {
        return res.status(404).json({ error: 'Epic not found' });
      }
      const current = existing.rows[0];
      const nextTitle = title !== undefined ? title.trim() : current.title;
      const nextPriority =
        priority !== undefined ? priority : current.priority;
      const { rows } = await pool.query(
        `UPDATE epics SET title = $1, priority = $2 WHERE id = $3
         RETURNING id, project_id, title, priority`,
        [nextTitle, nextPriority, req.params.epicId]
      );
      return res.status(200).json(mapEpicRow(rows[0]));
    }

    const epic = epics.get(req.params.epicId);
    if (!epic) {
      return res.status(404).json({ error: 'Epic not found' });
    }
    if (title !== undefined) epic.title = title.trim();
    if (priority !== undefined) epic.priority = priority;
    epics.set(epic.id, epic);
    return res.status(200).json(epic);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});
app.get('/api/requirements', async (req, res) => {
  const { epicId, projectId, priority, status, q } = req.query;
  const allowedPriorities = ['high', 'medium', 'low'];
  const allowedStatuses = ['waiting_for_tests', 'verified', 'failed'];

  if (priority && !allowedPriorities.includes(priority)) {
    return res.status(400).json({ error: 'Invalid priority filter' });
  }
  if (status && !allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid status filter' });
  }

  try {
    let list = [];
    if (usePg) {
      await ensureSchema();
      const conditions = [];
      const params = [];

      if (epicId) {
        params.push(epicId);
        conditions.push(`r.epic_id = $${params.length}`);
      }
      if (projectId) {
        params.push(projectId);
        conditions.push(`e.project_id = $${params.length}`);
      }
      if (priority) {
        params.push(priority);
        conditions.push(`r.priority = $${params.length}`);
      }
      if (q && String(q).trim()) {
        params.push(`%${String(q).trim()}%`);
        const idx = params.length;
        conditions.push(
          `(r.title ILIKE $${idx} OR r.description ILIKE $${idx} OR r.acceptance_criteria ILIKE $${idx})`
        );
      }

      const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT r.id, r.epic_id, r.title, r.description, r.acceptance_criteria,
                r.priority, r.created_at, r.updated_at,
                e.title AS epic_title, e.project_id
         FROM requirements r
         JOIN epics e ON e.id = r.epic_id
         ${whereClause}
         ORDER BY r.created_at DESC`,
        params
      );

      list = await Promise.all(
        rows.map(async (row) => {
          const linkedTests = await fetchLinkedTests(row.id);
          return {
            ...mapRequirementRow(row, linkedTests),
            epicTitle: row.epic_title,
            projectId: row.project_id,
            linkedTestCount: linkedTests.length,
          };
        })
      );
    } else {
      const search = q && String(q).trim().toLowerCase();
      list = Array.from(requirements.values())

        .map((item) => {
          const epic = epics.get(item.epicId);

          const linkedTests = Array.from(testCases.values())
            .filter((test) => test.requirementId === item.id);

          return {
            ...item,
            epicTitle: epic ? epic.title : '',
            projectId: epic ? epic.projectId : '',
            status: deriveRequirementStatus(linkedTests),
            linkedTestCount: linkedTests.length,
          };
        })

        .filter((item) => {
          if (epicId && item.epicId !== epicId) return false;
          if (projectId && item.projectId !== projectId) return false;
          if (priority && item.priority !== priority) return false;
          if (search) {
            const haystack =
              `${item.title} ${item.description} ${item.acceptanceCriteria}`.toLowerCase();
            if (!haystack.includes(search)) return false;
          }
          return true;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    if (status) {
      list = list.filter((item) => item.status === status);
    }

    return res.status(200).json(list);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/requirements/:id', async (req, res) => {
  try {
    if (usePg) {
      await ensureSchema();
      const { rows } = await pool.query(
        `SELECT r.id, r.epic_id, r.title, r.description, r.acceptance_criteria,
                r.priority, r.created_at, r.updated_at,
                e.title AS epic_title, e.project_id
         FROM requirements r
         JOIN epics e ON e.id = r.epic_id
         WHERE r.id = $1`,
        [req.params.id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Requirement not found' });
      }
      const linkedTests = await fetchLinkedTests(rows[0].id);
      return res.status(200).json({
        ...mapRequirementRow(rows[0], linkedTests),
        epicTitle: rows[0].epic_title,
        projectId: rows[0].project_id,
        linkedTests,
      });
    }

    const item = requirements.get(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Requirement not found' });
    }

    const epic = epics.get(item.epicId);
    const linkedTests = await fetchLinkedTests(item.id);

    return res.status(200).json({
      ...item,
      epicTitle: epic ? epic.title : '',
      projectId: epic ? epic.projectId : '',
      status: deriveRequirementStatus(linkedTests),
      linkedTests,
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/epics/:epicId/requirements', async (req, res) => {
  const { title, description, acceptanceCriteria, priority } = req.body || {};
  const allowedPriorities = ['high', 'medium', 'low'];

  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Requirement title is required' });
  }
  if (description !== undefined && typeof description !== 'string') {
    return res.status(400).json({ error: 'Invalid description' });
  }
  if (acceptanceCriteria !== undefined && typeof acceptanceCriteria !== 'string') {
    return res.status(400).json({ error: 'Invalid acceptance criteria' });
  }
  const normalizedPriority = priority || 'medium';
  if (!allowedPriorities.includes(normalizedPriority)) {
    return res.status(400).json({ error: 'Invalid priority' });
  }

  const cleanDesc = typeof description === 'string' ? description.trim() : '';
  const cleanCriteria =
    typeof acceptanceCriteria === 'string' ? acceptanceCriteria.trim() : '';
  const now = new Date().toISOString();

  try {
    if (usePg) {
      await ensureSchema();
      const epicCheck = await pool.query('SELECT id FROM epics WHERE id = $1', [
        req.params.epicId,
      ]);
      if (epicCheck.rowCount === 0) {
        return res.status(404).json({ error: 'Epic not found' });
      }
      const id = crypto.randomUUID();
      const { rows } = await pool.query(
        `INSERT INTO requirements
           (id, epic_id, title, description, acceptance_criteria, priority, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, epic_id, title, description, acceptance_criteria, priority, created_at, updated_at`,
        [
          id,
          req.params.epicId,
          title.trim(),
          cleanDesc,
          cleanCriteria,
          normalizedPriority,
          now,
          now,
        ]
      );
      return res.status(201).json(mapRequirementRow(rows[0], []));
    }

    const epic = epics.get(req.params.epicId);
    if (!epic) {
      return res.status(404).json({ error: 'Epic not found' });
    }
    const id = crypto.randomUUID();
    const requirement = {
      id,
      epicId: epic.id,
      title: title.trim(),
      description: cleanDesc,
      acceptanceCriteria: cleanCriteria,
      priority: normalizedPriority,
      status: 'waiting_for_tests',
      createdAt: now,
      updatedAt: now,
    };
    requirements.set(id, requirement);
    return res.status(201).json(requirement);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

app.patch('/api/requirements/:id', async (req, res) => {
  const { epicId, title, description, acceptanceCriteria, priority } =
    req.body || {};
  const allowedPriorities = ['high', 'medium', 'low'];

  if (epicId !== undefined && (typeof epicId !== 'string' || !epicId.trim())) {
    return res.status(400).json({ error: 'Invalid epic ID' });
  }
  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return res.status(400).json({ error: 'Invalid requirement title' });
  }
  if (description !== undefined && typeof description !== 'string') {
    return res.status(400).json({ error: 'Invalid description' });
  }
  if (acceptanceCriteria !== undefined && typeof acceptanceCriteria !== 'string') {
    return res.status(400).json({ error: 'Invalid acceptance criteria' });
  }
  if (priority !== undefined && !allowedPriorities.includes(priority)) {
    return res.status(400).json({ error: 'Invalid priority' });
  }

  try {
    if (usePg) {
      await ensureSchema();
      const existing = await pool.query(
        `SELECT id, epic_id, title, description, acceptance_criteria, priority, created_at, updated_at
         FROM requirements WHERE id = $1`,
        [req.params.id]
      );
      if (existing.rowCount === 0) {
        return res.status(404).json({ error: 'Requirement not found' });
      }
      const current = existing.rows[0];
      const nextEpicId = epicId !== undefined ? epicId.trim() : current.epic_id;
      if (epicId !== undefined) {
        const epicCheck = await pool.query('SELECT id FROM epics WHERE id = $1', [
          nextEpicId,
        ]);
        if (epicCheck.rowCount === 0) {
          return res.status(404).json({ error: 'Epic not found' });
        }
      }
      const nextTitle = title !== undefined ? title.trim() : current.title;
      const nextDesc =
        description !== undefined ? description.trim() : current.description;
      const nextCriteria =
        acceptanceCriteria !== undefined
          ? acceptanceCriteria.trim()
          : current.acceptance_criteria;
      const nextPriority = priority !== undefined ? priority : current.priority;
      const now = new Date().toISOString();

      const { rows } = await pool.query(
        `UPDATE requirements
         SET epic_id = $1, title = $2, description = $3,
             acceptance_criteria = $4, priority = $5, updated_at = $6
         WHERE id = $7
         RETURNING id, epic_id, title, description, acceptance_criteria, priority, created_at, updated_at`,
        [
          nextEpicId,
          nextTitle,
          nextDesc,
          nextCriteria,
          nextPriority,
          now,
          req.params.id,
        ]
      );
      const linkedTests = await fetchLinkedTests(req.params.id);
      return res.status(200).json(mapRequirementRow(rows[0], linkedTests));
    }

    const item = requirements.get(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Requirement not found' });
    }
    if (epicId !== undefined) {
      const epic = epics.get(epicId.trim());
      if (!epic) return res.status(404).json({ error: 'Epic not found' });
      item.epicId = epic.id;
    }
    if (title !== undefined) item.title = title.trim();
    if (description !== undefined) item.description = description.trim();
    if (acceptanceCriteria !== undefined) {
      item.acceptanceCriteria = acceptanceCriteria.trim();
    }
    if (priority !== undefined) item.priority = priority;
    item.updatedAt = new Date().toISOString();

        requirements.set(item.id, item);

    const linkedTests = await fetchLinkedTests(item.id);

    return res.status(200).json({
      ...item,
      status: deriveRequirementStatus(linkedTests),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Test Cases (FR-09–13)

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

app.post('/api/test-cases', async (req, res) => {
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


// List test cases
app.get('/api/test-cases', async (req, res) => {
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
            `SELECT * FROM test_cases
             ORDER BY created_at DESC`
          );

      list = rows.map(mapTestCaseRow);
    } else {
      list = Array.from(testCases.values())
        .filter((test) =>
          !requirementId ||
          test.requirementId === requirementId
        )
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

// Get test case details
app.get('/api/test-cases/:id', async (req, res) => {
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


// Update a test case
app.patch('/api/test-cases/:id', async (req, res) => {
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


// Copy a test case with its ordered steps
app.post('/api/test-cases/:id/copy', async (req, res) => {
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

// Execution & Live Status (FR-18–24)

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

// Execute a test case and record step results (FR-18–21)
app.post('/api/test-cases/:id/runs', async (req, res) => {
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

// List execution history for a test case (FR-24)
app.get('/api/test-cases/:id/runs', async (req, res) => {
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

// Live status board summary and columns (FR-22–23)
app.get('/api/board', async (req, res) => {
  const { projectId, epicId } = req.query;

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

      const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT r.id, r.epic_id, r.title, r.priority, r.created_at, r.updated_at,
                e.title AS epic_title, e.project_id
         FROM requirements r
         JOIN epics e ON e.id = r.epic_id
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

if (require.main === module) {
  const server = app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });

  function shutdown(signal) {
    console.log(`Received ${signal}, closing HTTP server gracefully...`);
    server.close(async () => {
      if (pool) {
        await pool.end().catch(() => {});
      }
      console.log('HTTP server closed.');
      process.exit(0);
    });

    setTimeout(() => {
      console.error('Graceful shutdown timed out after 20s, forcing exit.');
      process.exit(1);
    }, 20000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = app;
