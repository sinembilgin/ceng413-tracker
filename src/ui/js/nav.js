// (Kemal) Left menu: show one view at a time, chosen by the address (#/projects, #/board ...).
// Using the URL hash keeps the browser back button and page refresh working.
// Links look like "#/board": with the slash the browser does not jump to the element whose id is "board".

const VIEWS = ['projects', 'requirements', 'tests', 'sprints', 'board', 'runs', 'history'];

// "#/board" or "#board" -> "board"
function currentView() {
  return location.hash.replace(/^#\/?/, '');
}

function showView() {
  const wanted = currentView();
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
