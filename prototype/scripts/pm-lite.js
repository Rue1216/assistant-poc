/* ==========================================================================
   Prompt 管理減法版原型（A / B）共用的狀態切換，只為原型示意，Vue 版不沿用。
   - data-set="key=value"：點擊後把狀態 key 設為 value
   - data-if="key=v1|v2"：狀態 key 為其中一個值時顯示，否則隱藏
   - data-compare：版本列表的勾選框，勾滿兩個時啟用 [data-compare-btn]
   ========================================================================== */

(function () {
  var state = {};

  function set(key, value) {
    state[key] = value;
    document.querySelectorAll('[data-if]').forEach(function (el) {
      var parts = el.getAttribute('data-if').split('=');
      if (parts[0] !== key) return;
      el.hidden = parts[1].split('|').indexOf(value) === -1;
    });
    document.querySelectorAll('[data-set]').forEach(function (el) {
      var parts = el.getAttribute('data-set').split('=');
      if (parts[0] !== key) return;
      var on = parts[1] === value;
      if (el.getAttribute('role') === 'tab') el.setAttribute('aria-selected', String(on));
      else el.setAttribute('aria-pressed', String(on));
    });
    syncCompare();
  }

  function syncCompare() {
    var checked = Array.prototype.filter.call(document.querySelectorAll('[data-compare]:checked'), function (el) {
      return !el.closest('[hidden]');
    }).length;
    document.querySelectorAll('[data-compare-btn]').forEach(function (btn) {
      btn.hidden = checked !== 2;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    // 初始狀態：每個 key 取第一個帶 data-default 的 data-set
    document.querySelectorAll('[data-set][data-default]').forEach(function (el) {
      var parts = el.getAttribute('data-set').split('=');
      set(parts[0], parts[1]);
    });
    syncCompare();

    document.addEventListener('click', function (e) {
      if (e.target.matches('input')) return; // 版本列裡的勾選框不切換畫面
      var el = e.target.closest('[data-set]');
      if (!el) return;
      e.preventDefault();
      var parts = el.getAttribute('data-set').split('=');
      set(parts[0], parts[1]);
    });

    document.addEventListener('change', function (e) {
      if (e.target.matches('[data-compare]')) syncCompare();
    });
  });
})();
