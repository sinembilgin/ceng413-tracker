// Sign in with a role token (manager / analyst / qa). No accounts: the token is the "key".
// Loaded right after common.js, so every other script's fetch() already sends the token.

const TOKEN_KEY = 'trackerToken';

// Wrap the browser's fetch once, so the 30+ fetch() calls in the other files
// do not each need to add the header themselves.
const realFetch = window.fetch.bind(window);
window.fetch = async (url, options = {}) => {
  const headers = new Headers(options.headers || {});
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.set('Authorization', 'Bearer ' + token);

  const res = await realFetch(url, { ...options, headers });
  // 401: token missing or wrong -> ask for it (no red text on the very first visit)
  if (res.status === 401) showLogin(token ? 'That token is not valid.' : '');
  // 403: token is fine, but this role may not do this action
  if (res.status === 403) alert('Your role is not allowed to do this.');
  return res;
};

const loginDialog = document.getElementById('dlgLogin');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');

function showLogin(message) {
  loginError.textContent = message || '';
  if (!loginDialog.open) loginDialog.showModal();
  document.getElementById('loginToken').focus();
}

// Esc must not close the login box: without a token the app cannot load anything
loginDialog.addEventListener('cancel', (e) => e.preventDefault());

// Ask the server who we are; show the role at the bottom of the menu
async function checkToken() {
  const res = await fetch('/api/me');
  if (!res.ok) return false;
  const me = await res.json();
  document.getElementById('whoRole').textContent = me.openMode ? 'Open mode (no tokens)' : 'Role: ' + me.role;
  // In open mode there is nothing to sign out of
  document.getElementById('signOut').classList.toggle('hidden', me.openMode);
  return true;
}

// Called from main.js: load the data only after the token is accepted
async function startApp() {
  if (await checkToken()) load();
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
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
document.getElementById('signOut').addEventListener('click', () => {
  localStorage.removeItem(TOKEN_KEY);
  location.reload();
});
