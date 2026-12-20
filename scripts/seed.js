// (Kemal) Demo data (seed) for trying the app and for the class demo.
// Usage: start the app first (node src/index.js), then in a second terminal: npm run seed
// Another address: npm run seed -- http://localhost:3000
// It only uses the public API, so it works the same with PostgreSQL or the in-memory store.

const BASE = (process.argv[2] || process.env.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');

// Küçük bekleme: olayların zamanları farklı olsun, History grafiğinde sırayla görünsün
const pause = () => new Promise((resolve) => setTimeout(resolve, 150));

// API'ye istek at; hata olursa mesajıyla birlikte dur
async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      // If the app uses role tokens, seed as manager: MANAGER_TOKEN=... npm run seed
      ...(process.env.MANAGER_TOKEN ? { Authorization: 'Bearer ' + process.env.MANAGER_TOKEN } : {}),
      // With DEMO_ROLES=true the app takes this one-click role instead (ignored otherwise)
      'X-Demo-Role': 'manager',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function requirement(epic, title, priority, description, acceptanceCriteria) {
  await pause();
  return api('POST', `/api/epics/${epic.id}/requirements`, {
    title, priority, description, acceptanceCriteria,
  });
}

async function testCase(reqItem, title, steps) {
  await pause();
  return api('POST', '/api/test-cases', {
    requirementId: reqItem.id,
    title,
    steps: steps.map(([action, expectedResult]) => ({ action, expectedResult })),
  });
}

// failSteps: kalacak adımların sırası (0'dan başlar). Boş = hepsi geçti.
async function run(tc, failSteps = [], notes = '') {
  await pause();
  return api('POST', `/api/test-cases/${tc.id}/runs`, {
    stepResults: tc.steps.map((step, i) => ({
      stepId: step.id,
      status: failSteps.includes(i) ? 'failed' : 'passed',
      actualResult: failSteps.includes(i) ? 'Did not match the expected result' : '',
    })),
    notes,
  });
}

async function sprint(project, name, goal, startDate, endDate, reqs) {
  await pause();
  const s = await api('POST', `/api/projects/${project.id}/sprints`, { name, goal, startDate, endDate });
  for (const r of reqs) {
    await api('POST', `/api/sprints/${s.id}/requirements`, { requirementId: r.id });
  }
  return s;
}

async function main() {
  await api('GET', '/healthz'); // sunucu açık mı?

  // ---- Project 1: Library App (main demo) ----
  const lib = await api('POST', '/api/projects', {
    name: 'Library App',
    description: 'Members search, borrow and return books online.',
  });
  const accounts = await api('POST', `/api/projects/${lib.id}/epics`, { title: 'Accounts', priority: 'high' });
  const catalog = await api('POST', `/api/projects/${lib.id}/epics`, { title: 'Catalog', priority: 'medium' });
  const borrowing = await api('POST', `/api/projects/${lib.id}/epics`, { title: 'Borrowing', priority: 'high' });

  const login = await requirement(accounts, 'User can log in', 'high',
    'Members log in with email and password.', 'Valid login opens the dashboard; wrong password shows an error.');
  const loginOk = await testCase(login, 'Login with valid password', [
    ['Open the login page', 'Login form is shown'],
    ['Enter a valid email and password', 'Fields accept the input'],
    ['Click "Log in"', 'Dashboard opens'],
  ]);
  const loginBad = await testCase(login, 'Login with wrong password', [
    ['Open the login page', 'Login form is shown'],
    ['Enter a wrong password', 'Field accepts the input'],
    ['Click "Log in"', '"Wrong email or password" is shown'],
  ]);

  const reset = await requirement(accounts, 'Password reset by email', 'medium',
    'Members can reset a forgotten password.', 'A reset link arrives by email and works once.');

  const sprint1 = await sprint(lib, 'Sprint 1', 'Members can sign in', '2026-12-01', '2026-12-14', [login, reset]);
  await api('PATCH', `/api/sprints/${sprint1.id}/state`, { state: 'active' });

  const resetMail = await testCase(reset, 'Reset link arrives', [
    ['Click "Forgot password"', 'Email form is shown'],
    ['Enter the member email', 'Success message is shown'],
  ]);

  const search = await requirement(catalog, 'Search books by title', 'high',
    'Search box on the catalog page.', 'Matching books are listed within 1 second.');
  const searchTc = await testCase(search, 'Search returns matching books', [
    ['Type "clean code" in the search box', 'Suggestions appear'],
    ['Press Enter', 'Matching books are listed'],
  ]);

  await run(loginOk);
  await run(loginBad, [2], 'No error message was shown on wrong password.');
  await run(resetMail);
  await run(searchTc);

  const filter = await requirement(catalog, 'Filter books by category', 'low',
    'Category filter next to the search box.', 'Only books of the chosen category are listed.');
  await testCase(filter, 'Filter by "Science"', [
    ['Choose "Science" in the category filter', 'Only science books are listed'],
  ]);

  await run(loginBad, [], 'Fixed: error message is shown now.');
  await api('PATCH', `/api/sprints/${sprint1.id}/state`, { state: 'closed' });

  const borrow = await requirement(borrowing, 'Borrow an available book', 'high',
    'Members borrow a book that is on the shelf.', 'Book becomes "borrowed" and due date is 14 days later.');
  const borrowTc = await testCase(borrow, 'Borrow when available', [
    ['Open a book that is available', '"Borrow" button is active'],
    ['Click "Borrow"', 'Book shows as borrowed with a due date'],
  ]);
  const giveBack = await requirement(borrowing, 'Return a book', 'medium',
    'Members return a borrowed book.', 'Book becomes available again.');

  const sprint2 = await sprint(lib, 'Sprint 2', 'Borrow and return', '2026-12-15', '2026-12-28', [borrow, giveBack, search]);
  await api('PATCH', `/api/sprints/${sprint2.id}/state`, { state: 'active' });

  await run(borrowTc, [1], 'Due date was empty after borrowing.');
  await testCase(giveBack, 'Return a borrowed book', [
    ['Open "My books"', 'Borrowed books are listed'],
    ['Click "Return"', 'Book is removed from the list'],
  ]);

  // ---- Project 2: Online Shop (small, so the project filter has a second choice) ----
  const shop = await api('POST', '/api/projects', { name: 'Online Shop', description: 'Small web shop.' });
  const cart = await api('POST', `/api/projects/${shop.id}/epics`, { title: 'Cart', priority: 'high' });
  const addToCart = await requirement(cart, 'Add product to cart', 'high',
    'Product page has an "Add to cart" button.', 'Cart count goes up by one.');
  const cartTc = await testCase(addToCart, 'Add one product', [
    ['Open a product page', 'Product is shown'],
    ['Click "Add to cart"', 'Cart count is 1'],
  ]);
  await sprint(shop, 'Sprint 1', 'First shopping flow', '2026-12-08', '2026-12-21', [addToCart]);
  await run(cartTc);

  console.log(`Seed done on ${BASE}: 2 projects (Library App, Online Shop).`);
  console.log(`Open ${BASE}/#history to see the history graph.`);
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  console.error('Is the app running? Start it with: node src/index.js');
  process.exit(1);
});
