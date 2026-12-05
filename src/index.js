const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
const port = Number(process.env.PORT) || 8080;

app.use(express.json());

const projects = new Map();
const epics = new Map();

app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/readyz', (_req, res) => {
  res.status(200).json({ status: 'ready' });
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'ui', 'index.html'));
});

app.get('/api/projects', (_req, res) => {
  const activeProjects = Array.from(projects.values()).filter(
    (p) => p.status === 'active'
  );
  res.status(200).json(activeProjects);
});

app.post('/api/projects', (req, res) => {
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
  projects.set(id, project);
  return res.status(201).json(project);
});

app.patch('/api/projects/:id', (req, res) => {
  const project = projects.get(req.params.id);
  if (!project) {
    return res.status(404).json({ error: 'Project not found' });
  }
  const { name, description } = req.body || {};
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Invalid project name' });
    }
    project.name = name.trim();
  }
  if (description !== undefined) {
    if (typeof description !== 'string') {
      return res.status(400).json({ error: 'Invalid project description' });
    }
    project.description = description.trim();
  }
  projects.set(project.id, project);
  return res.status(200).json(project);
});

app.post('/api/projects/:id/archive', (req, res) => {
  const project = projects.get(req.params.id);
  if (!project) {
    return res.status(404).json({ error: 'Project not found' });
  }
  project.status = 'archived';
  projects.set(project.id, project);
  return res.status(200).json(project);
});

app.get('/api/projects/:id/epics', (req, res) => {
  const project = projects.get(req.params.id);
  if (!project) {
    return res.status(404).json({ error: 'Project not found' });
  }
  const list = Array.from(epics.values()).filter(
    (e) => e.projectId === project.id
  );
  return res.status(200).json(list);
});

app.post('/api/projects/:id/epics', (req, res) => {
  const project = projects.get(req.params.id);
  if (!project) {
    return res.status(404).json({ error: 'Project not found' });
  }
  const { title, priority } = req.body || {};
  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Epic title is required' });
  }
  const allowedPriorities = ['high', 'medium', 'low'];
  const normalizedPriority = priority || 'medium';
  if (!allowedPriorities.includes(normalizedPriority)) {
    return res.status(400).json({ error: 'Invalid priority' });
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
});

app.patch('/api/epics/:epicId', (req, res) => {
  const epic = epics.get(req.params.epicId);
  if (!epic) {
    return res.status(404).json({ error: 'Epic not found' });
  }
  const { title, priority } = req.body || {};
  if (title !== undefined) {
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Invalid epic title' });
    }
    epic.title = title.trim();
  }
  if (priority !== undefined) {
    const allowedPriorities = ['high', 'medium', 'low'];
    if (!allowedPriorities.includes(priority)) {
      return res.status(400).json({ error: 'Invalid priority' });
    }
    epic.priority = priority;
  }
  epics.set(epic.id, epic);
  return res.status(200).json(epic);
});

if (require.main === module) {
const server = app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, closing HTTP server gracefully...`);
  server.close(() => {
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
