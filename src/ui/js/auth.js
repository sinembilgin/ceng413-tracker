// Sign in with a role token (manager / analyst / qa). No accounts: the token is the "key".
// Loaded right after common.js, so every other script's fetch() already sends the token.

const TOKEN_KEY = 'trackerToken';
// (Kemal) demo mode (DEMO_ROLES=true on the server): the role picked with one click
const DEMO_KEY = 'trackerDemoRole';

// Wrap the browser's fetch once, so the 30+ fetch() calls in the other files
// do not each need to add the header themselves.
const realFetch = window.fetch.bind(window);
window.fetch = async (url, options = {}) => {
  const headers = new Headers(options.headers || {});
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const demoRole = localStorage.getItem(DEMO_KEY);
  if (demoRole) headers.set('X-Demo-Role', demoRole);

  const res = await realFetch(url, { ...options, headers });
  // 401: token missing or wrong -> ask for it (no red text on the very first visit)
  if (res.status === 401) {
    // clone(): the caller can still read the body itself
    const info = await res.clone().json().catch(() => ({}));
    showLogin(token ? 'That token is not valid.' : '', info.demoRoles);
  }
  // 403: token is fine, but this role may not do this action
  if (res.status === 403) alert('Your role is not allowed to do this.'); // toast, see common.js
  return res;
};

const loginDialog = document.getElementById('dlgLogin');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');

// (Kemal) one line per role under the dropdown, so the audience sees what the role may do
const ROLE_HINT = {
  manager: 'Can do everything, including sprints.',
  analyst: 'Writes projects, epics, requirements and test cases.',
  qa: 'Writes test cases and runs them. Can read everything else.',
};
const loginRole = document.getElementById('loginRole');
let loginDemoMode = false;

function showLogin(message, demoRoles) {
  loginError.textContent = message || '';
  loginDemoMode = Boolean(demoRoles);
  // demo mode: only the role dropdown; normal mode: only the token box
  document.getElementById('demoRoles').classList.toggle('hidden', !loginDemoMode);
  document.getElementById('tokenLogin').classList.toggle('hidden', loginDemoMode);
  document.getElementById('loginRoleHint').textContent = ROLE_HINT[loginRole.value];
  if (!loginDialog.open) loginDialog.showModal();
  if (!loginDemoMode) document.getElementById('loginToken').focus();
}
loginRole.addEventListener('change', () => {
  document.getElementById('loginRoleHint').textContent = ROLE_HINT[loginRole.value];
});

// Esc must not close the login box: without a token the app cannot load anything
loginDialog.addEventListener('cancel', (e) => e.preventDefault());

// Ask the server who we are; show the role at the bottom of the menu
async function checkToken() {
  const res = await fetch('/api/me');
  if (!res.ok) return false;
  const me = await res.json();
  // (Kemal) demo mode: the role dropdown already shows the role, so no extra text
  document.getElementById('whoRole').textContent = me.demoRoles ? '' : (me.openMode ? 'Open mode (no tokens)' : 'Role: ' + me.role);
  // In open mode there is nothing to sign out of
  document.getElementById('signOut').classList.toggle('hidden', me.openMode);
  // (Kemal) demo mode: switch role from the sidebar dropdown
  document.getElementById('roleSwitch').classList.toggle('hidden', !me.demoRoles);
  // demo mode: the bottom row (role text + Sign out) is not needed any more
  document.getElementById('whoRow').classList.toggle('hidden', Boolean(me.demoRoles));
  if (me.demoRoles) document.getElementById('roleSelect').value = me.role;
  return true;
}

// Called from main.js: load the data only after the token is accepted
async function startApp() {
  if (await checkToken()) load();
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  // (Kemal) demo mode: remember the chosen role and start again with it
  if (loginDemoMode) {
    useDemoRole(loginRole.value);
    return;
  }
  localStorage.setItem(TOKEN_KEY, document.getElementById('loginToken').value.trim());
  if (await checkToken()) {
    loginForm.reset();
    loginDialog.close();
    load();
  } else {
    localStorage.removeItem(TOKEN_KEY);
    loginError.textContent = 'Wrong token.';
  }
});

// Sign out = forget the token and start again (the login box opens)
// both Sign out buttons (sidebar bottom in token mode, next to the role picker in demo mode)
document.querySelectorAll('[data-sign-out]').forEach((btn) => btn.addEventListener('click', () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(DEMO_KEY);
  location.reload();
}));

// (Kemal) Demo role (login box + sidebar dropdown): remember the role and reload the data
function useDemoRole(role) {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.setItem(DEMO_KEY, role);
  location.reload();
}
document.getElementById('roleSelect').addEventListener('change', (e) => useDemoRole(e.target.value));
