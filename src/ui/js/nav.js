// (Kemal) Left menu: show one view at a time, chosen by the address (#projects, #board ...).
// Using the URL hash keeps the browser back button and page refresh working.

const VIEWS = ['projects', 'requirements', 'tests', 'sprints', 'board', 'runs', 'history'];

function showView() {
  const wanted = location.hash.replace('#', '');
  const name = VIEWS.includes(wanted) ? wanted : 'projects';

  document.querySelectorAll('.view').forEach((section) => {
    section.classList.toggle('active', section.id === `view-${name}`);
  });
  document.querySelectorAll('#sideNav a').forEach((link) => {
    link.classList.toggle('active', link.dataset.view === name);
  });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', showView);
showView();
