// Module: FR-14–17 Sprints API Routes
// Description: Open sprints in a project, move them planned -> active -> closed,
// add/remove requirements, and show each requirement's live status.

const express = require('express');
const {
  crypto,
  pool,
  usePg,
  ensureSchema,
  projects,
  epics,
  requirements,
  sprints,
  sprintRequirements,
} = require('../db');
const { deriveRequirementStatus, fetchLinkedTests } = require('../services/status');

// (Kemal)
const router = express.Router();

// (Kemal)
// Sprint durumları ve hangi durumdan hangisine geçilebileceği
const SPRINT_TRANSITIONS = {
  planned: ['active'],
  active: ['closed'],
  closed: [],
};

// (Kemal)
// Tarihleri DB'den "2026-12-12" formatında almak için ::text kullanıyoruz
const SPRINT_COLUMNS = `id, project_id, name, goal,
  start_date::text AS start_date, end_date::text AS end_date,
  state, created_at`;

// (Kemal)
// DB satırını (snake_case) API cevabına (camelCase) çevirir
function mapSprintRow(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    goal: row.goal,
    startDate: row.start_date,
    endDate: row.end_date,
    state: row.state,
    createdAt: row.created_at,
  };
}

// (Kemal)
// "YYYY-MM-DD" formatında gerçek bir tarih mi?
function isValidDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

// (Kemal)
// FR-14: Projeye yeni sprint aç
router.post('/projects/:id/sprints', async (req, res) => {
  const { name, goal, startDate, endDate } = req.body || {};

  // 1) Gelen veriyi kontrol et
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Sprint name is required' });
  }
  if (goal !== undefined && typeof goal !== 'string') {
    return res.status(400).json({ error: 'Invalid goal' });
  }
  if (startDate !== undefined && !isValidDate(startDate)) {
    return res.status(400).json({ error: 'Invalid startDate (use YYYY-MM-DD)' });
  }
  if (endDate !== undefined && !isValidDate(endDate)) {
    return res.status(400).json({ error: 'Invalid endDate (use YYYY-MM-DD)' });
  }
  if (startDate && endDate && endDate < startDate) {
    return res.status(400).json({ error: 'endDate cannot be before startDate' });
  }

  // 2) Yeni sprint nesnesi (her sprint 'planned' başlar)
  const sprint = {
    id: crypto.randomUUID(),
    projectId: req.params.id,
    name: name.trim(),
    goal: typeof goal === 'string' ? goal.trim() : '',
    startDate: startDate || null,
    endDate: endDate || null,
    state: 'planned',
    createdAt: new Date().toISOString(),
  };

  try {
    // 3a) Veritabanı modu
    if (usePg) {
      await ensureSchema();
      const projectCheck = await pool.query(
        'SELECT id FROM projects WHERE id = $1',
        [req.params.id]
      );
      if (projectCheck.rowCount === 0) {
        return res.status(404).json({ error: 'Project not found' });
      }
      const { rows } = await pool.query(
        `INSERT INTO sprints (id, project_id, name, goal, start_date, end_date, state)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${SPRINT_COLUMNS}`,
        [sprint.id, sprint.projectId, sprint.name, sprint.goal,
         sprint.startDate, sprint.endDate, sprint.state]
      );
      return res.status(201).json(mapSprintRow(rows[0]));
    }

    // 3b) Hafıza modu
    if (!projects.has(req.params.id)) {
      return res.status(404).json({ error: 'Project not found' });
    }
    sprints.set(sprint.id, sprint);
    sprintRequirements.set(sprint.id, new Set()); // boş requirement listesi
    return res.status(201).json(sprint);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// (Kemal)
// Projenin sprintlerini listele
router.get('/projects/:id/sprints', async (req, res) => {
  try {
    if (usePg) {
      await ensureSchema();
      const { rows } = await pool.query(
        `SELECT ${SPRINT_COLUMNS} FROM sprints
         WHERE project_id = $1 ORDER BY created_at`,
        [req.params.id]
      );
      return res.status(200).json(rows.map(mapSprintRow));
    }
    const list = Array.from(sprints.values())
      .filter((s) => s.projectId === req.params.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return res.status(200).json(list);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// (Kemal)
// FR-17: Sprint durumunu değiştir (planned -> active -> closed)
router.patch('/sprints/:id/state', async (req, res) => {
  const { state } = req.body || {};

  // 1) İstenen durum geçerli mi?
  if (!Object.keys(SPRINT_TRANSITIONS).includes(state)) {
    return res.status(400).json({ error: 'State must be planned, active or closed' });
  }

  try {
    if (usePg) {
      await ensureSchema();
      const found = await pool.query(
        `SELECT ${SPRINT_COLUMNS} FROM sprints WHERE id = $1`,
        [req.params.id]
      );
      if (found.rowCount === 0) {
        return res.status(404).json({ error: 'Sprint not found' });
      }
      const current = found.rows[0];

      // 2) Bu geçişe izin var mı?
      if (!SPRINT_TRANSITIONS[current.state].includes(state)) {
        return res.status(409).json({
          error: `Cannot move sprint from ${current.state} to ${state}`,
        });
      }

      // 3) Bir projede aynı anda tek aktif sprint olabilir
      if (state === 'active') {
        const active = await pool.query(
          "SELECT id FROM sprints WHERE project_id = $1 AND state = 'active'",
          [current.project_id]
        );
        if (active.rowCount > 0) {
          return res.status(409).json({ error: 'Project already has an active sprint' });
        }
      }

      // 4) Kaydet
      const { rows } = await pool.query(
        `UPDATE sprints SET state = $1 WHERE id = $2 RETURNING ${SPRINT_COLUMNS}`,
        [state, req.params.id]
      );
      return res.status(200).json(mapSprintRow(rows[0]));
    }

    // Hafıza modu: aynı kurallar
    const sprint = sprints.get(req.params.id);
    if (!sprint) {
      return res.status(404).json({ error: 'Sprint not found' });
    }
    if (!SPRINT_TRANSITIONS[sprint.state].includes(state)) {
      return res.status(409).json({
        error: `Cannot move sprint from ${sprint.state} to ${state}`,
      });
    }
    if (state === 'active') {
      const hasActive = Array.from(sprints.values()).some(
        (s) => s.projectId === sprint.projectId && s.state === 'active'
      );
      if (hasActive) {
        return res.status(409).json({ error: 'Project already has an active sprint' });
      }
    }
    sprint.state = state;
    return res.status(200).json(sprint);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ---- Yardımcı fonksiyonlar (iki modda da çalışır) ----

// (Kemal)
// Sprinti bul; yoksa null döner
async function getSprint(sprintId) {
  if (usePg) {
    await ensureSchema();
    const { rows } = await pool.query(
      `SELECT ${SPRINT_COLUMNS} FROM sprints WHERE id = $1`,
      [sprintId]
    );
    return rows[0] ? mapSprintRow(rows[0]) : null;
  }
  return sprints.get(sprintId) || null;
}

// (Kemal)
// Requirement'ın hangi projeye ait olduğunu bul (requirement -> epic -> proje)
async function getRequirementProjectId(requirementId) {
  if (usePg) {
    const { rows } = await pool.query(
      `SELECT e.project_id FROM requirements r
       JOIN epics e ON e.id = r.epic_id
       WHERE r.id = $1`,
      [requirementId]
    );
    return rows[0] ? rows[0].project_id : null;
  }
  const reqItem = requirements.get(requirementId);
  const epic = reqItem ? epics.get(reqItem.epicId) : null;
  return epic ? epic.projectId : null;
}

// (Kemal)
// Sprint detayı + içindeki requirement'lar ve canlı durumları
router.get('/sprints/:id', async (req, res) => {
  try {
    const sprint = await getSprint(req.params.id);
    if (!sprint) {
      return res.status(404).json({ error: 'Sprint not found' });
    }

    let items = [];
    if (usePg) {
      const { rows } = await pool.query(
        `SELECT r.id, r.title, r.priority FROM sprint_requirements sr
         JOIN requirements r ON r.id = sr.requirement_id
         WHERE sr.sprint_id = $1 ORDER BY sr.added_at`,
        [sprint.id]
      );
      items = rows;
    } else {
      const ids = sprintRequirements.get(sprint.id) || new Set();
      items = Array.from(ids)
        .map((id) => requirements.get(id))
        .filter(Boolean)
        .map((r) => ({ id: r.id, title: r.title, priority: r.priority }));
    }

    // Her requirement'ın durumunu bağlı testlerden hesapla (Arda'nın kuralı)
    const withStatus = await Promise.all(
      items.map(async (r) => ({
        ...r,
        status: deriveRequirementStatus(await fetchLinkedTests(r.id)),
      }))
    );

    return res.status(200).json({ ...sprint, requirements: withStatus });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// (Kemal)
// FR-15: Sprinte requirement ekle
router.post('/sprints/:id/requirements', async (req, res) => {
  const { requirementId } = req.body || {};
  if (!requirementId || typeof requirementId !== 'string') {
    return res.status(400).json({ error: 'requirementId is required' });
  }

  try {
    const sprint = await getSprint(req.params.id);
    if (!sprint) {
      return res.status(404).json({ error: 'Sprint not found' });
    }
    if (sprint.state === 'closed') {
      return res.status(409).json({ error: 'Closed sprint cannot be changed' });
    }

    const reqProjectId = await getRequirementProjectId(requirementId);
    if (!reqProjectId) {
      return res.status(404).json({ error: 'Requirement not found' });
    }
    if (reqProjectId !== sprint.projectId) {
      return res.status(400).json({ error: 'Requirement belongs to another project' });
    }

    if (usePg) {
      const result = await pool.query(
        `INSERT INTO sprint_requirements (sprint_id, requirement_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [sprint.id, requirementId]
      );
      if (result.rowCount === 0) {
        return res.status(409).json({ error: 'Requirement already in sprint' });
      }
    } else {
      const ids = sprintRequirements.get(sprint.id);
      if (ids.has(requirementId)) {
        return res.status(409).json({ error: 'Requirement already in sprint' });
      }
      ids.add(requirementId);
    }

    return res.status(201).json({ sprintId: sprint.id, requirementId });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// (Kemal)
// FR-16: Sprintten requirement çıkar
router.delete('/sprints/:id/requirements/:requirementId', async (req, res) => {
  try {
    const sprint = await getSprint(req.params.id);
    if (!sprint) {
      return res.status(404).json({ error: 'Sprint not found' });
    }
    if (sprint.state === 'closed') {
      return res.status(409).json({ error: 'Closed sprint cannot be changed' });
    }

    let removed;
    if (usePg) {
      const result = await pool.query(
        'DELETE FROM sprint_requirements WHERE sprint_id = $1 AND requirement_id = $2',
        [sprint.id, req.params.requirementId]
      );
      removed = result.rowCount > 0;
    } else {
      removed = sprintRequirements.get(sprint.id).delete(req.params.requirementId);
    }

    if (!removed) {
      return res.status(404).json({ error: 'Requirement is not in this sprint' });
    }
    return res.status(204).send();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
