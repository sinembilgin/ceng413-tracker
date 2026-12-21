// Module: FR-05–08 Requirements API Routes
// Description: Create, edit, filter and view requirements with their linked tests.

const express = require('express');
const { crypto, pool, usePg, ensureSchema, projects, epics, requirements, testCases } = require('../db');
const { deriveRequirementStatus, fetchLinkedTests, summarizeTests } = require('../services/status');

// (Kemal)
const router = express.Router();

// (İlayda)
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

// (İlayda)
router.get('/requirements', async (req, res) => {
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
      // "All projects": skip requirements of archived projects
      if (!projectId && !epicId) {
        conditions.push("p.status = 'active'");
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
         JOIN projects p ON p.id = e.project_id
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
            testSummary: summarizeTests(linkedTests), // (Kemal)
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
            testSummary: summarizeTests(linkedTests), // (Kemal)
          };
        })

        .filter((item) => {
          if (epicId && item.epicId !== epicId) return false;
          if (projectId && item.projectId !== projectId) return false;
          // "All projects": skip requirements of archived projects
          if (!projectId && !epicId && projects.get(item.projectId)?.status === 'archived') return false;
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

// (İlayda)
router.get('/requirements/:id', async (req, res) => {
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

// (İlayda)
router.post('/epics/:epicId/requirements', async (req, res) => {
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

// (İlayda)
router.patch('/requirements/:id', async (req, res) => {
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

module.exports = router;
