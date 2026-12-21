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

// (Kemal) Demo mode (DEMO_ROLES=true, for the class presentation): the role is picked
// with one click in the UI and sent as "X-Demo-Role: qa" instead of a secret token.
// The same write rules apply, so 403 can be shown. Never turn it on for real use.
const ROLES = ['manager', 'analyst', 'qa'];
function isDemoMode() {
  return process.env.DEMO_ROLES === 'true';
}

// Open mode = no token is configured at all and no demo mode (local dev, npm test, seed).
// Then everybody acts as manager, so nothing breaks while developing.
function isOpenMode() {
  return !isDemoMode() && !Object.values(roleTokens()).some(Boolean);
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
function writeRoles(rawPath) {
  // Express treats /Sprints/ and /sprints as the same route, so the rules must too
  const path = rawPath.toLowerCase().replace(/\/+$/, '');
  // Recording a test run = QA's job (manager can too)
  if (/^\/test-cases\/[^/]+\/runs$/.test(path)) return ['manager', 'qa'];
  // Writing test cases and their steps = QA's job too (analyst can help)
  if (path === '/test-cases' || path.startsWith('/test-cases/')) return ['manager', 'analyst', 'qa'];
  // Sprint planning = manager only
  if (path.startsWith('/sprints/') || /^\/projects\/[^/]+\/sprints$/.test(path)) return ['manager'];
  // Everything else: projects, epics, requirements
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
  // (Kemal) in demo mode a picked role counts as signed in; a real token still works too
  const demoRole = isDemoMode() && ROLES.includes(req.get('X-Demo-Role')) ? req.get('X-Demo-Role') : null;
  const role = roleForToken(token) || demoRole;
  if (!role) {
    // demoRoles tells the login box to show the three role buttons
    return res.status(401).json({ error: 'Missing or invalid token', demoRoles: isDemoMode() });
  }

  req.role = role;
  if (req.method === 'GET') return next();
  if (writeRoles(req.path).includes(role)) return next();
  return res.status(403).json({ error: `Role "${role}" is not allowed to do this` });
}

module.exports = { requireRole, isOpenMode, isDemoMode, writeRoles };
