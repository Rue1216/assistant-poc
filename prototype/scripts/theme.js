/* ==========================================================================
   深色模式：在 <html> 加上 .dark，色票由 tokens.css 的 html.dark 覆蓋
   放在 <head> 同步載入，避免閃爍。Vue 版可改為 useTheme() composable。
   ========================================================================== */

(function () {
  var KEY = 'proto-theme';
  var root = document.documentElement;

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  function apply(dark) {
    root.classList.toggle('dark', dark);
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(dark));
      btn.setAttribute('aria-label', dark ? '切換淺色模式' : '切換深色模式');
    });
  }

  var pref = saved();
  apply(pref ? pref === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);

  document.addEventListener('DOMContentLoaded', function () {
    apply(root.classList.contains('dark'));
    document.addEventListener('click', function (e) {
      if (!e.target.closest('[data-theme-toggle]')) return;
      var dark = !root.classList.contains('dark');
      apply(dark);
      try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch (err) { /* 無痕模式等 */ }
    });
  });
})();
