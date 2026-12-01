/* ==========================================================================
   計算引擎（/member-rule）原型共用邏輯：列表頁與 A / B / C 三版單據頁共用。
   只為原型示意，Vue 版不沿用（狀態切換改由 route / store 負責）。

   - data-set="key=value"：點擊後把狀態 key 設為 value；同時寫到 <body data-key>
   - data-if="key=v1|v2&key2=v3"：所有條件成立時顯示，否則隱藏
   - URL 參數 ?stage=review&case=new 會覆蓋 data-default
   - 權重欄位：即時數字檢核；離開欄位（blur）後才判定合計並停用動作按鈕
   - data-orig：目前生效值；與輸入值不同時標記 .is-changed（三版各自決定怎麼呈現）
   ========================================================================== */

(function () {
  var APPLY_DATE = '2026-11-26'; // 原型的「今天」= 申請日 = 放行日

  /* ---- 示範資料 ---- */
  var W_ORIG = [30, 30, 40];
  var W_PROPOSED = [20, 30, 50];
  var W_LABELS = ['T-37～T-26 個月', 'T-25～T-14 個月', 'T-13～T-2 個月'];

  var X = '{X}';
  var MATRIX = [
    { id: 'p-join-5', who: 'p', scene: '入會', level: '會員5', cond: X + ' ≥ 3,000 萬', aum: 100, lum: 0 },
    { id: 'p-join-4', who: 'p', scene: '入會', level: '會員4', cond: '1,000 萬 ≤ ' + X + ' < 3,000 萬', aum: 100, lum: 0 },
    { id: 'p-join-3', who: 'p', scene: '入會', level: '會員3', cond: '300 萬 ≤ ' + X + ' < 1,000 萬', aum: 100, lum: 0 },
    { id: 'p-up-5', who: 'p', scene: '升等', level: '會員5', cond: X + ' ≥ 3,000 萬', aum: 100, lum: 40 },
    { id: 'p-up-4', who: 'p', scene: '升等', level: '會員4', cond: X + ' ≥ 1,000 萬', aum: 100, lum: 40 },
    { id: 'p-up-3', who: 'p', scene: '升等', level: '會員3', cond: X + ' ≥ 300 萬', aum: 100, lum: 40 },
    { id: 'p-down-5', who: 'p', scene: '降等', level: '會員5', cond: '連續 6 個月 ' + X + ' < 3,000 萬', aum: 100, lum: 40, newLum: 35 },
    { id: 'p-down-4', who: 'p', scene: '降等', level: '會員4', cond: '連續 6 個月 ' + X + ' < 1,000 萬', aum: 100, lum: 40, newLum: 35 },
    { id: 'p-down-3', who: 'p', scene: '降等', level: '會員3', cond: '連續 6 個月 ' + X + ' < 300 萬', aum: 100, lum: 40 },
    { id: 'f-up-5', who: 'f', scene: '升等', level: '家庭會員5', cond: '連續 2 個月 ' + X + ' ≥ 6,000 萬', aum: 100, lum: 40, newLum: 50 },
    { id: 'f-down-5', who: 'f', scene: '降等', level: '家庭會員5', cond: '連續 6 個月 ' + X + ' < 6,000 萬', aum: 100, lum: 40 },
    { id: 'f-down-4', who: 'f', scene: '降等', level: '家庭會員4', cond: '連續 6 個月 ' + X + ' < 2,000 萬', aum: 100, lum: 40 },
    { id: 'f-quit-4', who: 'f', scene: '退會', level: '家庭會員4', cond: '前 1 個月 ' + X + ' < 2,000 萬', aum: 100, lum: 40 }
  ];
  var WHO = { p: '個人會員', f: '家庭會員' };

  // done = 已放行、等待生效日；live = 已生效
  var STEP_OF = { draft: 0, returned: 0, review: 1, release: 2, done: 3, live: 4 };
  var DEFAULT_APPROVE = '試算後升降等人數變動在預期範圍內，同意調整。';
  var DEFAULT_OPINION = '家庭會員5 升等的 LuM 權重由 40% 調為 50%，請補充試算後的升等人數影響再送出。';

  var state = {};
  var touched = { w: false };

  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function num(el) { var v = String(el.value).trim(); return v === '' ? NaN : Number(v); }
  function inRange(n) { return !isNaN(n) && n >= 0 && n <= 100; }
  function fmt(n) { return isNaN(n) ? '—' : String(Math.round(n * 100) / 100); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function editable() { return state.stage === 'draft' || state.stage === 'returned'; }

  /* ---------------------------------------------------------------- 狀態 */

  function render() {
    Object.keys(state).forEach(function (k) { document.body.setAttribute('data-' + k, state[k]); });

    qsa('[data-if]').forEach(function (el) {
      el.hidden = !el.getAttribute('data-if').split('&').every(function (cond) {
        var p = cond.split('=');
        return p[1].split('|').indexOf(state[p[0]]) !== -1;
      });
    });
    qsa('[data-set]').forEach(function (el) {
      var p = el.getAttribute('data-set').split('=');
      var on = state[p[0]] === p[1];
      if (el.getAttribute('role') === 'tab') el.setAttribute('aria-selected', String(on));
      else el.setAttribute('aria-pressed', String(on));
    });

    // 列表頁：「內容」連結依目前選的版本
    qsa('[data-case-link]').forEach(function (a) {
      a.href = 'member-rule-' + (state.v || 'a') + '.html?' + a.getAttribute('data-case-link');
    });

    applyStage();
    validateAll();
  }

  function set(key, value) {
    var prev = state[key];
    state[key] = value;
    if (key === 'case' && prev && prev !== value) fillValues();
    if (key === 'rel') applyReleaseDemo();
    render();
  }

  function applyStage() {
    if (!state.stage) return;
    var canEdit = editable();
    qsa('[data-editable]').forEach(function (el) {
      if (el.tagName === 'SELECT') el.disabled = !canEdit;
      else el.readOnly = !canEdit;
      el.tabIndex = canEdit ? 0 : -1;
    });
    qsa('[data-opinion-input]').forEach(function (el) { el.readOnly = state.stage !== 'review'; });

    var cur = STEP_OF[state.stage];
    qsa('[data-step]').forEach(function (el) {
      var i = Number(el.getAttribute('data-step'));
      el.classList.toggle('is-done', i < cur);
      el.classList.toggle('is-current', i === cur);
      if (i === cur) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
    });
  }

  /* ------------------------------------------------------------ 帶入資料 */

  function fillValues() {
    var isNew = state['case'] === 'new';
    qsa('[data-w]').forEach(function (el, i) {
      el.dataset.orig = W_ORIG[i];
      el.value = isNew ? W_ORIG[i] : W_PROPOSED[i];
    });
    MATRIX.forEach(function (r) {
      var row = document.getElementById(r.id);
      if (!row) return;
      qsa('[data-aum]', row).forEach(function (el) { el.value = r.aum; });
      qsa('[data-lum]', row).forEach(function (el) { el.value = isNew ? r.lum : (r.newLum != null ? r.newLum : r.lum); });
    });
    qsa('[data-eff]').forEach(function (el) { el.value = isNew ? '' : '2027-01-01'; });
    qsa('[data-reason]').forEach(function (el) {
      el.value = isNew ? '' : '依 2026 Q3 會員結構檢討，提高近一年貢獻收入權重，並微調個人降等與家庭升等的 LuM 權重。';
    });
    touched.w = false;
  }

  function applyReleaseDemo() {
    qsa('[data-eff]').forEach(function (el) {
      if (state.rel === 'late') { el.dataset.keep = el.value; el.value = '2026-11-20'; }
      else if (el.dataset.keep) { el.value = el.dataset.keep; delete el.dataset.keep; }
    });
  }

  /* ---------------------------------------------------------- 矩陣列產生 */

  function buildMatrix() {
    var tpl = document.querySelector('template[data-row-tpl]');
    if (!tpl) return;
    var html = tpl.innerHTML;
    qsa('[data-matrix]').forEach(function (tbody) {
      var who = tbody.getAttribute('data-matrix');
      var lastScene = '';
      tbody.innerHTML = MATRIX.filter(function (r) { return r.who === who; }).map(function (r) {
        var out = html
          .replace(/\{\{id\}\}/g, r.id)
          .replace(/\{\{who\}\}/g, WHO[r.who])
          .replace(/\{\{scene\}\}/g, r.scene)
          .replace(/\{\{sceneKey\}\}/g, r.scene === lastScene ? 'cont' : 'first')
          .replace(/\{\{level\}\}/g, r.level)
          .replace(/\{\{cond\}\}/g, esc(r.cond.replace(X, '往來')))
          .replace(/\{\{condRaw\}\}/g, esc(r.cond))
          .replace(/\{\{aum\}\}/g, r.aum)
          .replace(/\{\{lum\}\}/g, r.lum);
        lastScene = r.scene;
        return out;
      }).join('');
    });
  }

  /* ------------------------------------------------------------- 公式預覽 */

  function pct(v, orig, mark) {
    var s = fmt(v) + '%';
    return mark && Number(v) !== Number(orig) ? '<mark>' + s + '</mark>' : s;
  }

  function weightFormula(vals, origs, mark) {
    return 'ROUND( ' + vals.map(function (v, i) {
      return pct(v, origs[i], mark) + ' × 貢獻收入<sub>' + W_LABELS[i].replace(' 個月', '') + '</sub>';
    }).join(' + ') + ', 2 )';
  }

  function rowFormula(cond, a, l, ao, lo, mark) {
    var x = l === 0
      ?'AuM × ' + pct(a, ao, mark)
      : '( AuM × ' + pct(a, ao, mark) + ' + LuM × ' + pct(l, lo, mark) + ' )';
    return esc(cond).replace(esc(X), x);
  }

  /* --------------------------------------------------------------- 檢核 */

  function checkWeights() {
    var ins = qsa('[data-w]');
    if (!ins.length) return true;
    var vals = ins.map(num);
    var origs = ins.map(function (el) { return Number(el.dataset.orig); });
    var sum = vals.reduce(function (a, b) { return a + (isNaN(b) ? 0 : b); }, 0);
    var rangeOk = vals.every(inRange);
    var sumOk = Math.abs(sum - 100) < 1e-9;
    var ok = rangeOk && sumOk;

    ins.forEach(function (el, i) { el.classList.toggle('is-invalid', !inRange(vals[i])); });
    qsa('[data-w-sum]').forEach(function (el) { el.textContent = fmt(sum); });
    qsa('[data-w-sumbox]').forEach(function (el) {
      el.classList.toggle('is-ok', ok);
      el.classList.toggle('is-bad', !ok && (touched.w || !rangeOk));
    });

    var msg = '';
    if (!rangeOk) msg = '每個權重需介於 0～100。';
    else if (!sumOk && touched.w) msg = '三個權重合計需為 100%，目前 ' + fmt(sum) + '%（' + (sum > 100 ? '多 ' : '少 ') + fmt(Math.abs(100 - sum)) + '%）。';
    qsa('[data-w-msg]').forEach(function (el) { el.textContent = msg; el.hidden = !msg; });

    qsa('[data-w-formula]').forEach(function (el) { el.innerHTML = weightFormula(vals, origs, true); });
    qsa('[data-w-formula-orig]').forEach(function (el) { el.innerHTML = weightFormula(origs, origs, false); });

    // 三個區間的長條：高度 = 權重，虛線 = 目前生效值
    qsa('[data-w-bar]').forEach(function (el) {
      var i = Number(el.getAttribute('data-w-bar'));
      var v = inRange(vals[i]) ? vals[i] : 0;
      var fill = el.querySelector('.mr-wbar__fill');
      var ghost = el.querySelector('.mr-wbar__ghost');
      var val = el.querySelector('.mr-wbar__val');
      var useOrig = el.hasAttribute('data-orig-only');
      var shown = useOrig ? origs[i] : v;
      if (fill) fill.style.height = shown + '%';
      if (ghost) { ghost.style.bottom = origs[i] + '%'; ghost.hidden = useOrig || origs[i] === v; }
      if (val) val.textContent = fmt(shown) + '%';
      el.title = W_LABELS[i] + '：' + (useOrig ? '目前生效 ' + origs[i] + '%' : '本次 ' + fmt(v) + '%（目前生效 ' + origs[i] + '%）');
    });
    return ok;
  }

  function checkMatrix() {
    var ok = true;
    MATRIX.forEach(function (r) {
      var row = document.getElementById(r.id);
      if (!row) return;
      var a = row.querySelector('[data-aum]');
      var l = row.querySelector('[data-lum]');
      var av = num(a), lv = num(l);
      a.classList.toggle('is-invalid', !inRange(av));
      l.classList.toggle('is-invalid', !inRange(lv));
      var msg = '';
      if (!inRange(av) || !inRange(lv)) msg = '權重需介於 0～100';
      else if (av === 0 && lv === 0) msg = 'AuM 與 LuM 權重不可同時為 0';
      row.classList.toggle('is-invalid', !!msg);
      qsa('[data-row-msg]', row).forEach(function (el) { el.textContent = msg; el.hidden = !msg; });
      qsa('[data-preview]', row).forEach(function (el) { el.innerHTML = rowFormula(r.cond, av, lv, r.aum, r.lum, true); });
      qsa('[data-preview-orig]', row).forEach(function (el) { el.innerHTML = rowFormula(r.cond, r.aum, r.lum, r.aum, r.lum, false); });
      if (msg) ok = false;
    });
    return ok;
  }

  function checkEff() {
    var ok = true, msg = '';
    qsa('[data-eff]').forEach(function (el) {
      if (!editable()) return;
      if (!el.value) { msg = '請選擇預定生效日。'; ok = false; }
      else if (el.value <= APPLY_DATE) { msg = '生效日需晚於申請日（2026/11/26）。'; ok = false; }
      el.classList.toggle('is-invalid', !ok && el.dataset.touched === '1');
    });
    qsa('[data-eff-msg]').forEach(function (el) {
      var show = !ok && qsa('[data-eff]').some(function (i) { return i.dataset.touched === '1'; });
      el.textContent = msg; el.hidden = !show;
    });
    return ok;
  }

  /* ------------------------------------------------------------ 異動追蹤 */

  function trackChanges() {
    var groups = {}, order = [], count = 0;
    qsa('[data-orig]').forEach(function (el) {
      var changed = String(el.value).trim() !== '' && Number(el.value) !== Number(el.dataset.orig);
      el.classList.toggle('is-changed', changed);
      var cell = el.closest('[data-field]');
      if (cell) {
        cell.classList.toggle('is-changed', changed);
        qsa('[data-orig-out]', cell).forEach(function (o) { o.textContent = el.dataset.orig + '%'; });
        qsa('[data-delta-out]', cell).forEach(function (o) {
          var d = Number(el.value) - Number(el.dataset.orig);
          o.textContent = changed && !isNaN(d) ? (d > 0 ? '+' : '−') + fmt(Math.abs(d)) : '—';
          o.classList.toggle('mr-delta', changed && !isNaN(d));
        });
      }
      if (!changed) return;
      count++;
      var g = el.closest('[data-group]');
      var gid = g ? g.id : 'misc';
      if (!groups[gid]) { groups[gid] = { el: g, parts: [] }; order.push(gid); }
      groups[gid].parts.push({ label: el.dataset.part || '', from: Number(el.dataset.orig), to: Number(el.value) });
    });

    qsa('[data-group]').forEach(function (g) { g.classList.toggle('is-changed', !!groups[g.id]); });
    qsa('[data-section]').forEach(function (s) {
      var n = qsa('[data-orig].is-changed', s).length;
      s.classList.toggle('has-changes', n > 0);
      qsa('[data-section-count]', s).forEach(function (c) { c.textContent = n; c.hidden = n === 0; });
    });
    qsa('[data-tab-count]').forEach(function (c) {
      var scope = document.querySelector(c.getAttribute('data-tab-count'));
      var n = scope ? qsa('[data-orig].is-changed', scope).length : 0;
      c.textContent = n; c.hidden = n === 0;
    });
    qsa('[data-change-count]').forEach(function (el) { el.textContent = count; });
    document.body.setAttribute('data-changes', count ? 'some' : 'none');

    qsa('[data-change-list]').forEach(function (list) {
      list.innerHTML = order.map(function (gid) { return diffCard(groups[gid]); }).join('') ||
        '<p class="mr-empty">與目前生效設定相同，沒有任何異動。</p>';
    });
    return count;
  }

  function diffCard(g) {
    var el = g.el;
    var isW = el && el.id === 'grp-weights';
    var r = !isW && el ? MATRIX.filter(function (m) { return m.id === el.id; })[0] : null;
    var scope = isW ? '貢獻價值' : r ? WHO[r.who] + '・' + r.scene : '';
    var title = isW ? '三段區間權重' : r ? r.level + ' AuM / LuM 權重' : '';
    var vals = g.parts.map(function (p) {
      var d = p.to - p.from;
      return '<li><span class="mr-diff__part">' + esc(p.label) + '</span><s>' + fmt(p.from) + '%</s><span aria-hidden="true">→</span><b>' + fmt(p.to) + '%</b>' +
        '<span class="mr-delta ' + (d > 0 ? 'is-up' : 'is-down') + '">' + (d > 0 ? '+' : '−') + fmt(Math.abs(d)) + '</span></li>';
    }).join('');
    var before, after;
    if (isW) {
      var ins = qsa('[data-w]');
      var origs = ins.map(function (i) { return Number(i.dataset.orig); });
      before = weightFormula(origs, origs, false);
      after = weightFormula(ins.map(num), origs, true);
    } else if (r) {
      var row = document.getElementById(r.id);
      before = rowFormula(r.cond, r.aum, r.lum, r.aum, r.lum, false);
      after = rowFormula(r.cond, num(row.querySelector('[data-aum]')), num(row.querySelector('[data-lum]')), r.aum, r.lum, true);
    }
    return '<article class="mr-diff">' +
      '<header class="mr-diff__head"><div><span class="mr-diff__scope">' + scope + '</span><h4>' + title + '</h4></div>' +
      (el ? '<button class="mr-link" type="button" data-jump="' + el.id + '">在設定中查看</button>' : '') + '</header>' +
      '<ul class="mr-diff__vals">' + vals + '</ul>' +
      '<dl class="mr-diff__formula"><div><dt>原</dt><dd>' + before + '</dd></div><div><dt>新</dt><dd>' + after + '</dd></div></dl>' +
      '</article>';
  }

  /* ------------------------------------------------------------ 全部檢核 */

  var lastValid = true;

  function validateAll(fromBlur) {
    var w = checkWeights();
    var m = checkMatrix();
    var e = checkEff();
    trackChanges();
    var valid = w && m && e;
    // 規格：onblur 時才停用動作按鈕（輸入中不閃爍）；範圍錯誤則即時停用
    if (fromBlur || !m || qsa('[data-w]').some(function (el) { return !inRange(num(el)); })) lastValid = valid;
    if (valid) lastValid = true;
    qsa('[data-action="submit"],[data-action="save"]').forEach(function (b) {
      b.disabled = editable() && !lastValid;
    });
    qsa('[data-invalid-hint]').forEach(function (el) { el.hidden = !(editable() && !lastValid); });
    qsa('[data-action="release"]').forEach(function (b) { b.disabled = state.rel === 'late'; });
    return valid;
  }

  /* --------------------------------------------------------------- 動作 */

  function toast(text, kind) {
    var t = document.querySelector('.mr-toast');
    if (!t) { t = document.createElement('div'); t.className = 'mr-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = text;
    t.className = 'mr-toast is-shown' + (kind ? ' is-' + kind : '');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.className = 'mr-toast'; }, 2600);
  }

  function jump(id) {
    var target = document.getElementById(id);
    if (!target) return;
    // 目標在隱藏的分頁 / 區塊內：把那一層的狀態切過去
    var el = target;
    while (el && el !== document.body) {
      if (el.hasAttribute('data-if') && el.hidden) {
        el.getAttribute('data-if').split('&').forEach(function (c) { var p = c.split('='); state[p[0]] = p[1].split('|')[0]; });
        render();
      }
      el = el.parentElement;
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('is-flash');
    void target.offsetWidth;
    target.classList.add('is-flash');
  }

  var cursor = -1;
  function nextChange() {
    var list = qsa('[data-group].is-changed').filter(function (el) { return el.offsetParent !== null || el.closest('[hidden]'); });
    if (!list.length) return;
    cursor = (cursor + 1) % list.length;
    jump(list[cursor].id);
    qsa('[data-next-pos]').forEach(function (el) { el.textContent = (cursor + 1) + ' / ' + list.length; });
  }

  function act(name) {
    var opinion = document.querySelector('[data-opinion-input]');
    if (name === 'save') { toast('已暫存（案件 MR-20261126-003）'); return; }
    if (name === 'submit') {
      touched.w = true;
      qsa('[data-eff]').forEach(function (el) { el.dataset.touched = '1'; });
      if (!validateAll(true)) { toast('還有欄位未通過檢核，請先修正標紅處', 'error'); return; }
      if (!trackChanges()) { toast('設定與目前生效相同，沒有需要送出的異動', 'error'); return; }
      toast('已送出，等待覆核');
      set('stage', 'review');
      return;
    }
    if (name === 'reject') {
      if (!opinion || !opinion.value.trim()) {
        if (opinion) { opinion.classList.add('is-invalid'); opinion.focus(); }
        qsa('[data-opinion-msg]').forEach(function (el) { el.hidden = false; });
        return;
      }
      qsa('[data-opinion-out]').forEach(function (el) { el.textContent = opinion.value.trim(); });
      toast('已退回申請人');
      set('stage', 'returned');
      return;
    }
    if (name === 'approve') {
      if (opinion && opinion.value.trim()) qsa('[data-approve-out]').forEach(function (el) { el.textContent = opinion.value.trim(); });
      toast('已核准，等待放行'); set('stage', 'release'); return;
    }
    if (name === 'release') { toast('已放行，將於 2027/01/01 生效'); set('stage', 'done'); return; }
    if (name === 'back') { window.location.href = 'member-rule.html'; }
  }

  /* --------------------------------------------------------------- 啟動 */

  document.addEventListener('DOMContentLoaded', function () {
    buildMatrix();

    qsa('[data-set][data-default]').forEach(function (el) {
      var p = el.getAttribute('data-set').split('=');
      if (!(p[0] in state)) state[p[0]] = p[1];
    });
    var params = new URLSearchParams(window.location.search);
    params.forEach(function (v, k) { state[k] = v; });

    qsa('[data-opinion-out]').forEach(function (el) { el.textContent = DEFAULT_OPINION; });
    qsa('[data-approve-out]').forEach(function (el) { el.textContent = DEFAULT_APPROVE; });
    qsa('[data-eff]').forEach(function (el) { el.min = '2026-11-27'; });
    fillValues();
    if (state.rel === 'late') applyReleaseDemo();
    render();
    if (state.focus) setTimeout(function () { jump(state.focus); }, 200);

    document.addEventListener('click', function (e) {
      var j = e.target.closest('[data-jump]');
      if (j) { e.preventDefault(); jump(j.getAttribute('data-jump')); return; }
      var a = e.target.closest('[data-action]');
      if (a) { e.preventDefault(); if (!a.disabled) act(a.getAttribute('data-action')); return; }
      if (e.target.closest('[data-next-change]')) { nextChange(); return; }
      if (e.target.closest('[data-proto-collapse]')) {
        var box = e.target.closest('.proto-controls');
        box.classList.toggle('is-collapsed');
        return;
      }
      var d = e.target.closest('[data-demo]');
      if (d) {
        set('stage', 'draft');
        qsa('[data-w]').forEach(function (el) { el.value = 30; });
        touched.w = true;
        validateAll(true);
        jump('grp-weights');
        return;
      }
      if (e.target.matches('input, textarea, select')) return;
      var s = e.target.closest('[data-set]');
      if (!s) return;
      e.preventDefault();
      var p = s.getAttribute('data-set').split('=');
      set(p[0], p[1]);
    });

    document.addEventListener('input', function (e) {
      if (e.target.matches('[data-opinion-input]')) {
        e.target.classList.remove('is-invalid');
        qsa('[data-opinion-msg]').forEach(function (el) { el.hidden = true; });
      }
      if (e.target.matches('[data-w], [data-aum], [data-lum], [data-eff]')) validateAll(false);
    });

    document.addEventListener('focusout', function (e) {
      if (e.target.matches('[data-w]')) {
        // 焦點還在權重群組內就先不判定合計
        setTimeout(function () {
          if (document.activeElement && document.activeElement.matches('[data-w]')) { validateAll(false); return; }
          touched.w = true; validateAll(true);
        }, 0);
      } else if (e.target.matches('[data-eff]')) {
        e.target.dataset.touched = '1'; validateAll(true);
      } else if (e.target.matches('[data-aum], [data-lum]')) {
        validateAll(true);
      }
    });
  });
})();
