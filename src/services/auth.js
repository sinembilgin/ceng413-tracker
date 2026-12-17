// Simple role-based access with three fixed tokens (no accounts, no signup).
// The tokens come from environment variables (set on VibeHub), never from the code.
// The browser sends one of them as "Authorization: Bearer <token>".

// Read the tokens on every request (not once at start), so tests can set them
// and a missing variable simply means "this role has no token".
function roleTokens() {
  return {
    manager: process.env.MANAGER_TOKEN,
    analyst: process.env.ANALYST_TOKEN,
    qa: process.env.QA_TOKEN,
  };
}

// Open mode = no token is configured at all (local dev, npm test, seed).
// Then everybody acts as manager, so nothing breaks while developing.
function isOpenMode() {
  return !Object.values(roleTokens()).some(Boolean);
}

// Token -> role name, or null if the token matches no role
function roleForToken(token) {
  if (!token) return null;
  for (const [role, value] of Object.entries(roleTokens())) {
    if (value && token === value) return role;
  }
  return null;
}

// Which roles may change data (POST / PATCH / DELETE) at this /api path.
// Reading (GET) is allowed for every role, so it is not listed here.
function writeRoles(path) {
  // Recording a test run = QA's job (manager can too)
  if (/^\/test-cases\/[^/]+\/runs$/.test(path)) return ['manager', 'qa'];
  // Sprint planning = manager only
  if (path.startsWith('/sprints/') || /^\/projects\/[^/]+\/sprints$/.test(path)) return ['manager'];
  // Everything else: projects, epics, requirements, test cases
  return ['manager', 'analyst'];
}

// Express middleware, mounted in front of every /api router.
// 401 = we don't know who you are; 403 = we know, but your role may not do this.
function requireRole(req, res, next) {
  if (isOpenMode()) {
    req.role = 'manager';
    return next();
  }

  const header = req.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const role = roleForToken(token);
  if (!role) {
    return res.status(401).json({ error: 'Missing or invalid token' });
  }

  req.role = role;
  if (req.method === 'GET') return next();
  if (writeRoles(req.path).includes(role)) return next();
  return res.status(403).json({ error: `Role "${role}" is not allowed to do this` });
}

module.exports = { requireRole, isOpenMode, writeRoles };
