// (Kemal) "+ New ..." buttons open the create forms in a modal.
// We use the browser's own <dialog> element: showModal() dims the page, traps focus
// and closes with Esc, so no library (and no React) is needed.
// The forms and their submit code did not change; only where they are shown changed.

// (Kemal)
function openModal(id) {
  const dialog = document.getElementById(id);
  if (!dialog.open) dialog.showModal();
  const first = dialog.querySelector('input, select, textarea');
  if (first) first.focus();
}

// (Kemal)
// "+ New ..." butonları: data-open="<dialog id>"
document.querySelectorAll('[data-open]').forEach((btn) => {
  btn.addEventListener('click', () => openModal(btn.dataset.open));
});

// The login box (auth.js) and the search box (search.js) are skipped: it must not close by × or a backdrop click
document.querySelectorAll('dialog.modal:not(#dlgLogin):not(#dlgSearch)').forEach((dialog) => {
  // × butonu kapatır
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());

  // Arka plana (koyu alana) tıklayınca kapat. Kutunun beyaz kenar boşluğu da <dialog>'un
  // parçası olduğu için e.target yetmez: tıklama gerçekten kutunun dışında mı diye bakıyoruz.
  // Basma da bırakma da dışarıda olmalı (yazı seçerken fare dışarı kayarsa kapanmasın).
  const isOutside = (e) => {
    const box = dialog.getBoundingClientRect();
    return e.target === dialog &&
      (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
  };
  let pressedOutside = false;
  dialog.addEventListener('mousedown', (e) => { pressedOutside = isOutside(e); });
  dialog.addEventListener('click', (e) => {
    if (pressedOutside && isOutside(e)) dialog.close();
  });

  // Kayıt başarılı olunca her modülün kodu form.reset() çağırıyor.
  // "reset" olayını dinleyip modalı kapatıyoruz; böylece arkadaşların kodu değişmedi.
  dialog.querySelector('form').addEventListener('reset', () => {
    if (dialog.open) dialog.close();
  });
});

// (Kemal)
// Test case "Edit": Deniz'in kodu formu dolduruyor, biz sadece modalı açıyoruz
document.getElementById('testCases').addEventListener('click', (e) => {
  if (e.target.closest('[data-edit-test]')) openModal('dlgTestCase');
});

// Edit yarıda bırakılıp (Esc, ×) kapatılırsa formu "New Test Case" haline geri döndür
document.getElementById('dlgTestCase').addEventListener('close', () => {
  const cancel = document.getElementById('cancelTestEdit');
  if (!cancel.classList.contains('hidden')) cancel.click();
});
