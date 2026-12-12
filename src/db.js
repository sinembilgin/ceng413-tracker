// Module: Shared Database & In-Memory Store
// Refactored by: Sinem Bilgin
// Description: Centralized PostgreSQL connection pool, schema initialization, and fallback in-memory Maps.

const crypto = require('crypto');
const { Pool } = require('pg');

const databaseUrl = process.env.DATABASE_URL;
const usePg = Boolean(databaseUrl);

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

module.exports = {
  crypto,
  pool,
  usePg,
  ensureSchema,
  projects,
  epics,
  requirements,
  testCases,
  testRuns,
};
