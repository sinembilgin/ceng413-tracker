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
