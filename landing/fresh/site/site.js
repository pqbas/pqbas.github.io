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

})();

(function () {
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!canHover || reduce) return;
  document.querySelectorAll('.thumb video[data-src]').forEach(function (video) {
    var link = video.closest('.build') || video.parentNode;
    link.addEventListener('mouseenter', function () {
      if (!video.src) video.src = video.getAttribute('data-src');
      var playing = video.play();
      if (playing && playing.catch) playing.catch(function () {});
    });
    link.addEventListener('mouseleave', function () { video.pause(); });
  });
})();

(function () {
  function set(btn, open) {
    var box = document.getElementById(btn.getAttribute('aria-controls'));
    if (!box) return;
    box.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.textContent = open ? 'Show less' : 'Show more';
  }
  var toggles = document.querySelectorAll('.xp-toggle');
  toggles.forEach(function (btn) {
    btn.addEventListener('click', function () { set(btn, btn.getAttribute('aria-expanded') !== 'true'); });
  });
  var hash = location.hash.replace('#', '');
  if (hash.indexOf('role-') === 0) {
    var row = document.getElementById(hash);
    var btn = row && row.querySelector('.xp-toggle');
    if (btn) set(btn, true);
  }
})();

(function () {
  document.querySelectorAll('a[data-back]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var ref;
      try { ref = new URL(document.referrer); } catch (err) { return; }
      if (ref.origin === location.origin && ref.pathname === '/' && history.length > 1) {
        e.preventDefault();
        history.back();
      }
    });
  });
})();
