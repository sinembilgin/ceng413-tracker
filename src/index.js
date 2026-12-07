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
  if (!usePg) return [];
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
          return {
            ...item,
            epicTitle: epic ? epic.title : '',
            projectId: epic ? epic.projectId : '',
            linkedTestCount: 0,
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
    return res.status(200).json({
      ...item,
      epicTitle: epic ? epic.title : '',
      projectId: epic ? epic.projectId : '',
      linkedTests: [],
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
    return res.status(200).json(item);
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
