// Light/dark theme. Loaded in <head> so the right colors apply before the page paints.
(function () {
  var root = document.documentElement, os = matchMedia('(prefers-color-scheme: dark)'), saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  function apply() { root.dataset.theme = saved || (os.matches ? 'dark' : 'light'); }
  apply();
  os.addEventListener('change', apply);
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.theme')) return;
    saved = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', saved); } catch (e) {}
    apply();
  });
})();
