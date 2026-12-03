// Обычный (не модульный) скрипт: если 3D-движок не загрузился за 20 секунд, показываем подсказку.
setTimeout(function () {
  if (window.__boot) return;
  var m = document.getElementById('loadMsg');
  if (m) {
    m.hidden = false;
    m.textContent = 'Не удалось загрузить игру. Проверьте интернет и обновите страницу.';
  }
}, 20000);
