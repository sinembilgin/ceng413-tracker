// (Kemal) v2 dropdown: the browser's own <select> list cannot be styled (it shows the
// light system menu), so every <select> gets a dark button + list drawn by us.
// The real <select> stays in the page (hidden) and keeps the value, so every module's
// code (select.value, onchange, form.reset ...) works without any change.
// Keyboard: Enter / Space / ↓ opens, ↑ ↓ Home End move, Enter picks, Esc closes, a letter jumps.

let csCount = 0;

// (Kemal)
// Turn one <select> into the custom dropdown
function enhanceSelect(select) {
  if (select.dataset.cs) return;
  select.dataset.cs = String(++csCount);
  const id = `cs-${select.dataset.cs}`;

  // The project switcher in the sidebar already has its own box: that box is the button
  const ownBox = select.closest('.proj');

  let button;
  if (ownBox) {
    button = ownBox;
    button.tabIndex = 0;
  } else {
    button = document.createElement('button');
    button.type = 'button';
    button.className = `cs-btn ${select.classList.contains('sel') ? 'cs-filter' : 'cs-field'}`;
    button.innerHTML = '<span class="cs-label"></span><svg class="cs-caret" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    select.insertAdjacentElement('afterend', button);
  }
  button.setAttribute('role', 'combobox');
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', id);
  // the label a screen reader says: aria-label of the select, or the <label> around it
  const name = select.getAttribute('aria-label') || select.closest('label')?.firstChild?.textContent?.trim();
  if (name && !ownBox) button.setAttribute('aria-label', name);

  // hide the real select but keep it in the form (value, required check)
  select.classList.add('cs-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const list = document.createElement('ul');
  list.className = 'cs-list';
  list.id = id;
  list.setAttribute('role', 'listbox');
  list.tabIndex = -1;
  list.hidden = true;

  let active = -1; // highlighted row while the list is open

  // Button text = the chosen option's text
  function sync() {
    const opt = select.options[select.selectedIndex];
    if (!ownBox) {
      const label = button.querySelector('.cs-label');
      label.textContent = opt ? opt.textContent.trim() : '';
      // (Kemal) <option data-icon="qa"> shows that icon before the text (icon(): common.js)
      if (opt && opt.dataset.icon) label.insertAdjacentHTML('afterbegin', icon(opt.dataset.icon));
      // the first empty option ("Status", "All Epics") is a placeholder: dimmer text
      button.classList.toggle('cs-empty', !opt || opt.value === '');
    }
    button.disabled = select.disabled;
  }

  function options() {
    return [...select.options];
  }

  function render() {
    list.innerHTML = '';
    options().forEach((opt, i) => {
      const li = document.createElement('li');
      li.id = `${id}-${i}`;
      li.className = 'cs-opt';
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === select.selectedIndex));
      if (opt.disabled) li.setAttribute('aria-disabled', 'true');
      li.innerHTML = '<svg class="cs-tick" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
      if (opt.dataset.icon) li.insertAdjacentHTML('beforeend', icon(opt.dataset.icon));
      li.appendChild(document.createTextNode(opt.textContent.trim()));
      li.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the list
      li.addEventListener('click', () => choose(i));
      li.addEventListener('mousemove', () => highlight(i, false));
      list.appendChild(li);
    });
  }

  function highlight(i, scroll = true) {
    const items = list.children;
    if (!items.length) return;
    active = Math.max(0, Math.min(i, items.length - 1));
    [...items].forEach((li, n) => li.classList.toggle('cs-active', n === active));
    list.setAttribute('aria-activedescendant', items[active].id);
    if (scroll) items[active].scrollIntoView({ block: 'nearest' });
  }

  // Put the list under the button (or above it, if there is no room below)
  function place() {
    const r = button.getBoundingClientRect();
    list.style.minWidth = `${r.width}px`;
    list.style.left = `${Math.min(r.left, window.innerWidth - list.offsetWidth - 8)}px`;
    const below = window.innerHeight - r.bottom;
    const h = Math.min(list.scrollHeight, 320);
    list.style.top = below > h + 12 || below > r.top ? `${r.bottom + 6}px` : `${r.top - h - 6}px`;
  }

  function open() {
    if (select.disabled || !list.hidden) return;
    closeAllSelects();
    render();
    // inside a modal the list must live in the <dialog> (top layer), otherwise in <body>
    (button.closest('dialog') || document.body).appendChild(list);
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    place();
    highlight(Math.max(select.selectedIndex, 0));
    list.focus({ preventScroll: true });
  }

  function close(focusButton = true) {
    if (list.hidden) return;
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focusButton) button.focus({ preventScroll: true });
  }

  function choose(i) {
    const opt = select.options[i];
    if (!opt || opt.disabled) return;
    const changed = select.selectedIndex !== i;
    select.selectedIndex = i;
    sync();
    close();
    // the modules listen to these events (onchange / addEventListener('change'))
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  // (Kemal) open list + click on the button again = close. Without this the mousedown
  // takes focus from the list, the blur handler closes it, and the click opens it again.
  button.addEventListener('mousedown', (e) => {
    if (!list.hidden) e.preventDefault();
  });
  button.addEventListener('click', (e) => {
    e.preventDefault(); // the sidebar box is a <label>: do not open the system list
    if (list.hidden) open(); else close();
  });
  button.addEventListener('keydown', (e) => {
    if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      open();
    }
  });

  list.addEventListener('keydown', (e) => {
    const last = list.children.length - 1;
    if (e.key === 'ArrowDown') highlight(active + 1);
    else if (e.key === 'ArrowUp') highlight(active - 1);
    else if (e.key === 'Home') highlight(0);
    else if (e.key === 'End') highlight(last);
    else if (e.key === 'Enter' || e.key === ' ') choose(active);
    else if (e.key === 'Escape') close(); // closes only the list, not the modal under it
    else if (e.key === 'Tab') { close(false); return; }
    else if (e.key.length === 1) {
      // jump to the next option starting with that letter
      const k = e.key.toLowerCase();
      const opts = options();
      for (let n = 1; n <= opts.length; n += 1) {
        const i = (active + n) % opts.length;
        if (opts[i].textContent.trim().toLowerCase().startsWith(k)) { highlight(i); break; }
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  list.addEventListener('blur', () => setTimeout(() => {
    if (!list.contains(document.activeElement)) close(false);
  }, 0));

  // Code sets select.value / selectedIndex directly (no event): refresh the button text then too
  for (const prop of ['value', 'selectedIndex']) {
    const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
    Object.defineProperty(select, prop, {
      configurable: true,
      get() { return desc.get.call(this); },
      set(v) { desc.set.call(this, v); sync(); },
    });
  }
  // form.reset() puts the first option back
  select.form?.addEventListener('reset', () => setTimeout(sync, 0));
  // a required select left empty: show where the problem is
  select.addEventListener('invalid', () => button.classList.add('cs-invalid'));
  select.addEventListener('change', () => { button.classList.remove('cs-invalid'); sync(); });

  select.csSync = sync;
  select.csClose = close;
  select.csList = list;
  sync();
}

// (Kemal) only one list open at a time
function closeAllSelects() {
  document.querySelectorAll('select[data-cs]').forEach((s) => s.csClose(false));
}

// (Kemal)
// Selects already in index.html now, and every select a module draws later
// (sprint "Add requirement", epic form, test run steps ...), are found by one observer.
// The same observer refreshes the button when a module rewrites a select's options.
document.querySelectorAll('select').forEach(enhanceSelect);
new MutationObserver((mutations) => {
  for (const m of mutations) {
    if (m.target.tagName === 'SELECT' && m.target.csSync) m.target.csSync();
    m.addedNodes.forEach((node) => {
      if (node.nodeType !== 1) return;
      if (node.tagName === 'SELECT') enhanceSelect(node);
      else node.querySelectorAll?.('select').forEach(enhanceSelect);
    });
  }
}).observe(document.body, { childList: true, subtree: true });

// click outside, scroll or resize closes the open list
document.addEventListener('mousedown', (e) => {
  if (!e.target.closest('.cs-list, .cs-btn, .proj')) closeAllSelects();
});
window.addEventListener('resize', closeAllSelects);
document.addEventListener('scroll', (e) => {
  if (!e.target.closest?.('.cs-list')) closeAllSelects();
}, true);
