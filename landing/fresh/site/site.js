(function () {
  var root = document.documentElement, btn = document.querySelector('.theme');

  function paintThemeButton() {
    var dark = root.getAttribute('data-theme') !== 'paper';
    btn.innerHTML = dark ? '<b>dark</b> / paper' : 'dark / <b>paper</b>';
    btn.setAttribute('aria-pressed', String(!dark));
  }

  if (btn) {
    btn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'paper' ? 'dark' : 'paper';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {}
      paintThemeButton();
      document.dispatchEvent(new Event('themechange'));
    });
    paintThemeButton();
  }

  document.querySelectorAll('.det').forEach(function (b, i) {
    setTimeout(function () { b.classList.add('on'); }, 250 + i * 380);
  });

  var robotSlot = document.querySelector('.robot-slot');
  if (robotSlot) {
    var img = robotSlot.querySelector('img');
    img.onload = function () { robotSlot.hidden = false; };
    img.src = img.getAttribute('data-src');
  }
})();
