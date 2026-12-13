// Module: App entry point (server setup, probes, UI, route mounting)
// Each feature lives in its own router under src/routes/; shared rules in src/services/.

const express = require('express');
const path = require('path');
const { pool, usePg, ensureSchema } = require('./db');

const projectRoutes = require('./routes/projects');
const requirementRoutes = require('./routes/requirements');
const testCaseRoutes = require('./routes/testCases');
const executionRoutes = require('./routes/execution');
const sprintRoutes = require('./routes/sprints');
const historyRoutes = require('./routes/history');

// (Sinem)
const app = express();
const port = Number(process.env.PORT) || 8080;

app.use(express.json());

// (Sinem)
// Health probes first (VibeHub checks these; no auth in front of them)
app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// (Sinem)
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

// (Sinem)
// UI: index.html plus its CSS/JS files from src/ui
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'ui', 'index.html'));
});
// (Kemal)
app.use('/ui', express.static(path.join(__dirname, 'ui')));

// (Kemal)
// Feature routers, all under /api
app.use('/api', projectRoutes);      // FR-01–04
app.use('/api', requirementRoutes);  // FR-05–08
app.use('/api', testCaseRoutes);     // FR-09–13
app.use('/api', sprintRoutes);       // FR-14–17
app.use('/api', executionRoutes);    // FR-18–24
app.use('/api', historyRoutes);      // FR-24 history (traceability graph)

// (Sinem)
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
