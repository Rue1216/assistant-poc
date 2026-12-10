/* ==========================================================================
   計算公式設定（/member-rule）原型共用邏輯：列表頁與單據頁共用。
   只為原型示意，Vue 版不沿用（狀態切換改由 route / store 負責）。

   - data-set="key=value"：點擊後把狀態 key 設為 value；同時寫到 <body data-key>
   - data-if="key=v1|v2&key2=v3"：所有條件成立時顯示，否則隱藏
   - URL 參數 ?stage=review&case=new 會覆蓋 data-default
   - ?no=MR-… 帶入該筆單據的資料與階段；?from=query 讓「返回」回到單據查詢分頁
   - 權重欄位：即時數字檢核；離開欄位（blur）後才判定合計並停用動作按鈕
   - data-orig：調整前的值；與輸入值不同時標記 .is-changed
   - AuM / LuM 矩陣：同情境各等級權重相同時併成一列（一次改全部等級），
     按「依等級設定」或等級間不同時展開；覆核後，本案有改過的情境一律展開
   - LuM 組成（data-lum-mix）：環圈圖＋產品表，唯讀，來源是產品設定頁；只說明組成，不另乘入公式
   - 銷案：只有申請人員本人、且單據為編輯中 / 退回經辦時可銷案；結果存 sessionStorage，單據頁也看得到
   ========================================================================== */

(function () {
  var TODAY = '2026/11/26'; // 原型的「今天」= 新單據的申請日 = 放行日

  /* ---- 示範資料 ---- */
  var W_LABELS = ['T-37～T-26 個月', 'T-25～T-14 個月', 'T-13～T-2 個月'];

  var WHO = { p: '個人會員', f: '家庭會員' };
  var LEVEL_PREFIX = { p: '會員', f: '家庭會員' };

  // 判斷條件 = pre + 往來 + op + amt；aum / lum = 目前生效值（各單據的原值、新值見 CASES）
  var GROUPS = [
    { id: 'g-p-join', who: 'p', scene: '入會', pre: '連續 2 個月 ', op: '≥', rows: [
      { id: 'p-join-5', level: 5, amt: '3,000 萬', aum: 100, lum: 0 },
      { id: 'p-join-4', level: 4, amt: '1,000 萬', aum: 100, lum: 0 },
      { id: 'p-join-3', level: 3, amt: '300 萬', aum: 100, lum: 0 }] },
    { id: 'g-p-up', who: 'p', scene: '升等', pre: '連續 2 個月 ', op: '≥', rows: [
      { id: 'p-up-5', level: 5, amt: '3,000 萬', aum: 100, lum: 40 },
      { id: 'p-up-4', level: 4, amt: '1,000 萬', aum: 100, lum: 40 },
      { id: 'p-up-3', level: 3, amt: '300 萬', aum: 100, lum: 40 }] },
    { id: 'g-p-down', who: 'p', scene: '降等', pre: '連續 6 個月 ', op: '<', rows: [
      { id: 'p-down-5', level: 5, amt: '3,000 萬', aum: 100, lum: 40 },
      { id: 'p-down-4', level: 4, amt: '1,000 萬', aum: 100, lum: 40 },
      { id: 'p-down-3', level: 3, amt: '300 萬', aum: 100, lum: 40 }] },
    { id: 'g-f-join', who: 'f', scene: '入會', pre: '連續 2 個月 ', op: '≥', rows: [
      { id: 'f-join-5', level: 5, amt: '6,000 萬', aum: 100, lum: 0 },
      { id: 'f-join-4', level: 4, amt: '2,000 萬', aum: 100, lum: 0 }] },
    { id: 'g-f-up', who: 'f', scene: '升等', pre: '連續 2 個月 ', op: '≥', rows: [
      { id: 'f-up-5', level: 5, amt: '6,000 萬', aum: 100, lum: 40 }] },
    { id: 'g-f-down', who: 'f', scene: '降等', pre: '連續 6 個月 ', op: '<', rows: [
      { id: 'f-down-5', level: 5, amt: '6,000 萬', aum: 100, lum: 40 },
      { id: 'f-down-4', level: 4, amt: '2,000 萬', aum: 100, lum: 40 }] },
    { id: 'g-f-quit', who: 'f', scene: '退會', pre: '前 1 個月 ', op: '<', rows: [
      { id: 'f-quit-4', level: 4, amt: '2,000 萬', aum: 100, lum: 40 }] }
  ];
  var ROW = {};
  GROUPS.forEach(function (g) { g.rows.forEach(function (r) { ROW[r.id] = r; r.group = g; r.live = r.lum; }); });

  // LuM 產品占比（合計 100%）；分類與顏色沿用個人 360 的 LuM 卡，但不含信用卡
  var LUM = {
    eff: '2026/06/01',
    nextDate: '2026-12-15',
    products: [
      { name: '房貸・購置', scope: '購置房貸', now: 50, next: 45 },
      { name: '房貸・周轉', scope: '房貸周轉金', now: 20, next: 20 },
      { name: '副擔保', scope: '副擔保貸款', now: 10, next: 12 },
      { name: '信貸', scope: '一次撥付、循環貸', now: 15, next: 18 },
      { name: '金融資產融資', scope: 'LL、PB+', now: 5, next: 5 }
    ],
    excluded: '員工貸款、信貸紓困'
  };

  // 單據查詢：放行前都算「進行中」
  var TAB_OF = { '編輯中': 'ongoing', '退回經辦': 'ongoing', '待覆核': 'ongoing', '待放行': 'ongoing', '已放行・待生效': 'closed', '已生效': 'closed', '已失效': 'closed', '已銷案': 'voided' };
  var TAB_NAME = { ongoing: '進行中', closed: '已結案', voided: '已銷案' };
  var BADGE = { '編輯中': 'draft', '退回經辦': 'error', '待覆核': 'info', '待放行': 'scheduled', '已放行・待生效': 'published', '已生效': 'published', '已失效': 'archived', '已銷案': 'archived' };
  var WANG = '10512 王小明', LIN = '10533 林怡君', CHEN = '10288 陳志豪', HUANG = '10471 黃建宏';

  // w0 → w1：三段權重的原值 → 新值；lum0 / lum1：LuM 權重的原值 / 新值（沒列出的等於目前生效值）
  var W_LIVE = [30, 30, 40], W_NEXT = [20, 30, 50];
  var LUM_NEXT = { 'p-down-5': 35, 'p-down-4': 35, 'f-up-5': 50 };
  var REASON = '依 2026 Q3 會員結構檢討，提高近一年貢獻收入權重，並微調個人降等與家庭升等的 LuM 權重。';
  var ITEMS = '貢獻價值權重、LuM 權重（5）';
  function personal(v) { var o = {}; ['p-up-5', 'p-up-4', 'p-up-3', 'p-down-5', 'p-down-4', 'p-down-3'].forEach(function (id) { o[id] = v; }); return o; }
  var CASES = [
    { no: 'MR-20261126-003', date: '2026/11/26', by: WANG, eff: '2027/01/01', items: ITEMS, status: '編輯中', stage: 'draft', w0: W_LIVE, w1: W_NEXT, lum1: LUM_NEXT, reason: REASON },
    { no: 'MR-20261125-002', date: '2026/11/25', by: LIN, eff: '2027/01/01', items: ITEMS, status: '待覆核', stage: 'review', w0: W_LIVE, w1: W_NEXT, lum1: LUM_NEXT, reason: REASON },
    { no: 'MR-20261124-001', date: '2026/11/24', by: LIN, eff: '2027/01/01', items: '貢獻價值權重（2）', status: '編輯中', stage: 'draft', w0: W_LIVE, w1: W_NEXT, reason: '提高近一年貢獻收入權重。' },
    { no: 'MR-20261122-001', date: '2026/11/22', by: WANG, rdate: '2026/11/24', rby: CHEN, eff: '2027/01/01', items: ITEMS, status: '退回經辦', stage: 'returned', w0: W_LIVE, w1: W_NEXT, lum1: LUM_NEXT, reason: REASON },
    { no: 'MR-20261121-004', date: '2026/11/21', by: LIN, rdate: '2026/11/25', rby: CHEN, eff: '2027/01/01', items: ITEMS, status: '待放行', stage: 'release', w0: W_LIVE, w1: W_NEXT, lum1: LUM_NEXT, reason: REASON },
    { no: 'MR-20261120-001', date: '2026/11/20', by: WANG, rdate: '2026/11/21', rby: CHEN, ldate: '2026/11/22', eff: '2026/12/01', items: '貢獻價值權重（2）', status: '已放行・待生效', stage: 'done', w0: W_LIVE, w1: W_NEXT, reason: '提高近一年貢獻收入權重，讓近期往來更能反映在會員等級。' },
    { no: 'MR-20260520-001', date: '2026/05/20', by: LIN, rdate: '2026/05/22', rby: CHEN, ldate: '2026/05/25', eff: '2026/06/01', items: 'LuM 權重（6）', status: '已生效', stage: 'live', w0: W_LIVE, w1: W_LIVE, lum0: personal(30), lum1: personal(40), reason: '個人升等、降等的 LuM 權重由 30% 調為 40%，與家庭會員一致。' },
    { no: 'MR-20251110-002', date: '2025/11/10', by: WANG, rdate: '2025/11/12', rby: CHEN, ldate: '2025/11/14', eff: '2026/01/01', items: '貢獻價值權重（3）', status: '已失效', stage: 'live', w0: [33, 33, 34], w1: W_LIVE, lum0: personal(30), lum1: personal(30), reason: '三段貢獻收入權重改為 30 / 30 / 40，提高近一年的比重。' },
    { no: 'MR-20261015-001', date: '2026/10/15', by: LIN, eff: '2026/12/01', items: '貢獻價值權重（2）', status: '已銷案', stage: 'voided', w0: W_LIVE, w1: W_NEXT, reason: '誤建單據。' }
  ];
  var STATUS_TEXT = { draft: '編輯中', returned: '退回經辦', review: '待覆核', release: '待放行', done: '已放行・待生效', live: '已生效', voided: '已銷案' };
  var ME = WANG; // 目前登入者（頁首）
  var VOID_KEY = 'mr-voided';

  function voidedNos() { try { return JSON.parse(sessionStorage.getItem(VOID_KEY)) || []; } catch (e) { return []; } }
  function markVoided(c) { c.status = '已銷案'; c.stage = 'voided'; }
  // 編輯與銷案：只限申請人員本人，且單據未曾通過覆核（編輯中 / 退回經辦）
  function canModify(c, stage) { return (stage === 'draft' || stage === 'returned') && c.by === ME; }
  var NEW_CASE = { no: 'MR-20261126-004', date: TODAY, by: WANG, eff: '', w0: W_LIVE, w1: W_LIVE, reason: '' };

  // done = 已放行、等待生效日；live = 已生效；voided = 已銷案，停在申請
  var STEP_OF = { draft: 0, returned: 0, voided: 0, review: 1, release: 2, done: 3, live: 4 };
  var DEFAULT_APPROVE = '試算後升降等人數變動在預期範圍內，同意調整。';
  var DEFAULT_OPINION = '家庭會員5 升等的 LuM 權重由 40% 調為 50%，請補充試算後的升等人數影響再送出。';

  var state = {};
  var touched = { w: false };
  var vals = {};   // 矩陣目前輸入值：{ 列 id: { aum, lum } }，合併 / 展開重畫時不遺失
  var split = {};  // 使用者按「依等級設定」展開的情境
  var query = {};  // 單據查詢條件：{ no, from, to, by }

  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function toNum(v) { v = String(v).trim(); return v === '' ? NaN : Number(v); }
  function num(el) { return toNum(el.value); }
  function inRange(n) { return !isNaN(n) && n >= 0 && n <= 100; }
  function fmt(n) { return isNaN(n) ? '—' : String(Math.round(n * 100) / 100); }
  function slash(d) { return d.replace(/-/g, '/'); }
  function dash(d) { return d.replace(/\//g, '-'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function editable() { return canModify(currentCase(), state.stage); }
  function currentCase() {
    if (state['case'] === 'new') return NEW_CASE;
    return CASES.filter(function (c) { return c.no === state.no; })[0] || CASES[0];
  }
  function backUrl() { return 'member-rule.html' + (state.from === 'query' ? '?tab=query' : ''); }
  function effDate() { var el = document.querySelector('[data-eff]'); return el ? el.value : ''; }

  /* ---------------------------------------------------------------- 狀態 */

  function render() {
    state.edit = editable() ? 'y' : 'n';
    // rv：這張單目前有沒有覆核結果可顯示
    state.rv = ['returned', 'release', 'done', 'live'].indexOf(state.stage) !== -1 || (state.stage === 'voided' && state.reviewed === 'y') ? 'y' : 'n';
    qsa('[data-status]').forEach(function (el) { el.textContent = state.stage === 'live' && state.expired === 'y' ? '已失效' : STATUS_TEXT[state.stage]; });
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

    renderCases();
    renderMatrix();
    applyStage();
    validateAll();
    renderLumMix();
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
      el.readOnly = !canEdit;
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
    var c = currentCase();
    var outs = {
      no: c.no,
      by: c.by,
      date: c.date,
      apply: c.date + '・' + c.by,
      rdate: c.rdate || TODAY,
      rby: c.rby || CHEN,
      review: (c.rdate || TODAY) + '・' + (c.rby || CHEN),
      release: (c.ldate || TODAY) + '・' + HUANG
    };
    qsa('[data-out]').forEach(function (el) { el.textContent = outs[el.getAttribute('data-out')]; });
    qsa('[data-w]').forEach(function (el, i) { el.dataset.orig = c.w0[i]; el.value = c.w1[i]; });
    split = {};
    Object.keys(ROW).forEach(function (id) {
      var r = ROW[id];
      r.lum = c.lum0 && id in c.lum0 ? c.lum0[id] : r.live;
      vals[id] = { aum: String(r.aum), lum: String(c.lum1 && id in c.lum1 ? c.lum1[id] : r.lum) };
    });
    var min = new Date(dash(c.date) + 'T00:00:00Z');
    min.setUTCDate(min.getUTCDate() + 1);
    qsa('[data-eff]').forEach(function (el) { el.min = min.toISOString().slice(0, 10); el.value = dash(c.eff); delete el.dataset.touched; });
    qsa('[data-reason]').forEach(function (el) { el.value = c.reason; });
    touched.w = false;
  }

  function applyReleaseDemo() {
    qsa('[data-eff]').forEach(function (el) {
      if (state.rel === 'late') { el.dataset.keep = el.value; el.value = '2026-11-20'; }
      else if (el.dataset.keep) { el.value = el.dataset.keep; delete el.dataset.keep; }
    });
  }

  /* ----------------------------------------------------- AuM / LuM 矩陣 */

  function sameNum(a, b) {
    var x = toNum(a), y = toNum(b);
    return isNaN(x) || isNaN(y) ? String(a).trim() === String(b).trim() : x === y;
  }

  // 等級間的目前值或原值不同 → 不能用一列表示
  function levelsDiffer(g) {
    var f = g.rows[0];
    return g.rows.some(function (r) {
      return !sameNum(vals[r.id].aum, vals[f.id].aum) || !sameNum(vals[r.id].lum, vals[f.id].lum) || r.aum !== f.aum || r.lum !== f.lum;
    });
  }
  function groupChanged(g) {
    return g.rows.some(function (r) { return !sameNum(vals[r.id].aum, r.aum) || !sameNum(vals[r.id].lum, r.lum); });
  }
  function isSplit(g) {
    if (g.rows.length === 1) return false;
    return levelsDiffer(g) || (editable() ? !!split[g.id] : groupChanged(g));
  }

  function numCell(g, rows, key, label) {
    var r = rows[0];
    var part = key === 'aum' ? 'AuM 權重' : 'LuM 權重';
    return '<td class="is-num" data-field><span class="mr-num mr-num--sm"><input class="input" type="text" inputmode="decimal" data-' + key + ' data-editable' +
      ' data-orig="' + r[key] + '" data-mult="' + rows.length + '" value="' + esc(vals[r.id][key]) + '"' +
      ' aria-label="' + WHO[g.who] + g.scene + ' ' + label + ' ' + part + '"></span>' +
      '<span class="va-was">原 <s>' + r[key] + '%</s></span></td>';
  }

  function matrixRow(g, rows, isFirst, toggle) {
    var merged = rows.length > 1;
    var label = LEVEL_PREFIX[g.who] + rows.map(function (r) { return r.level; }).join('・');
    var limits = merged ? '<span class="mr-limits">' + rows.map(function (r) {
      return '<span>' + LEVEL_PREFIX[g.who] + r.level + ' <b>' + r.amt + '</b></span>';
    }).join('') + '</span>' : '';
    return '<tr id="' + (merged ? g.id : rows[0].id) + '" data-group data-rows="' + rows.map(function (r) { return r.id; }).join(',') + '" data-scene="' + (isFirst ? 'first' : 'cont') + '">' +
      '<td class="mr-scene">' + g.scene + (isFirst ? toggle : '') + '</td>' +
      '<td class="mr-level">' + label + '</td>' +
      numCell(g, rows, 'aum', label) + numCell(g, rows, 'lum', label) +
      '<td><span class="mr-preview" data-preview></span>' + limits + '<span class="mr-msg" data-row-msg hidden></span></td></tr>';
  }

  function renderMatrix() {
    var tbody = document.querySelector('[data-matrix]');
    if (!tbody) return;
    var lastWho = '';
    tbody.innerHTML = GROUPS.map(function (g) {
      var head = g.who === lastWho ? '' : '<tr class="mr-table__group"><td class="mr-group-title" colspan="5">' + WHO[g.who] + '</td></tr>';
      lastWho = g.who;
      var open = isSplit(g);
      var toggle = g.rows.length > 1 && editable()
        ? '<button class="mr-link mr-split" type="button" data-split="' + g.id + '" aria-expanded="' + open + '">' + (open ? '合併設定' : '依等級設定') + '</button>' : '';
      return head + (open ? g.rows.map(function (r, i) { return matrixRow(g, [r], i === 0, toggle); }).join('') : matrixRow(g, g.rows, true, toggle));
    }).join('');
  }

  // 只有各等級權重相同才能合併，避免合併時悄悄覆蓋某一級的值
  function syncSplitButtons() {
    qsa('[data-split][aria-expanded="true"]').forEach(function (b) {
      b.hidden = levelsDiffer(GROUPS.filter(function (g) { return g.id === b.getAttribute('data-split'); })[0]);
    });
  }

  function storeMatrix(el) {
    var key = el.hasAttribute('data-aum') ? 'aum' : 'lum';
    el.closest('[data-rows]').getAttribute('data-rows').split(',').forEach(function (id) { vals[id][key] = el.value; });
  }

  /* ---------------------------------------------------------- LuM 組成 */

  function lumNote() {
    var d = slash(LUM.nextDate), eff = effDate();
    if (!eff) return '<strong>' + d + ' 起改用新占比。</strong>';
    return '<strong>' + d + ' 起改用新占比</strong>，本案 ' + slash(eff) + ' 生效時' + (eff >= LUM.nextDate ? '適用的是新占比。' : '仍適用目前占比。');
  }

  // 環圈圖：每段留 1.5 的間隙；數字一律列在旁邊的表，不只靠顏色或角度判讀
  function donut(key, caption) {
    var R = 46, C = 2 * Math.PI * R, at = 0;
    var ps = LUM.products;
    return '<figure class="mr-donut"><svg viewBox="0 0 120 120" role="img" aria-label="LuM 組成' + (caption ? '（' + caption + '）' : '') + '：' +
      ps.map(function (p) { return p.name + ' ' + p[key] + '%'; }).join('、') + '"><g transform="rotate(-90 60 60)">' +
      ps.map(function (p, i) {
        var len = p[key] / 100 * C, from = at;
        at += len;
        return '<circle class="mr-donut__arc c' + (i + 1) + '" cx="60" cy="60" r="' + R + '" stroke-dasharray="' + Math.max(len - 1.5, 0.5).toFixed(2) + ' ' + C.toFixed(2) + '" stroke-dashoffset="' + (-from).toFixed(2) + '"><title>' + p.name + ' ' + p[key] + '%</title></circle>';
      }).join('') + '</g><text class="mr-donut__name" x="60" y="58" text-anchor="middle">LuM</text><text class="mr-donut__sum" x="60" y="74" text-anchor="middle">合計 100%</text></svg>' +
      (caption ? '<figcaption>' + caption + '</figcaption>' : '') + '</figure>';
  }

  function renderLumMix() {
    qsa('[data-lum-mix]').forEach(function (box) {
      var next = state.mix === 'next';
      var nextLabel = slash(LUM.nextDate) + ' 起';
      box.innerHTML =
        '<div class="mr-lum__head"><h3>LuM 組成</h3><span class="mr-muted">' + LUM.eff + ' 起生效・占比為示意值</span>' +
        '<button class="mr-link" type="button" data-todo="產品設定頁尚未建置">前往產品設定</button></div>' +
        (next ? '<p class="mr-lum__note">' + lumNote() + '</p>' : '') +
        '<div class="mr-lum__body"><div class="mr-lum__charts">' + donut('now', next ? '目前' : '') + (next ? donut('next', nextLabel) : '') + '</div>' +
        '<div class="mr-table-wrap"><table class="mr-table"><thead><tr><th>產品</th><th>計入範圍</th><th class="is-num">' + (next ? '目前占比' : '占比') + '</th>' + (next ? '<th class="is-num">' + nextLabel + '</th>' : '') + '</tr></thead><tbody>' +
        LUM.products.map(function (p, i) {
          return '<tr><td class="mr-level"><span class="legend__swatch mr-lum__swatch c' + (i + 1) + '"></span>' + p.name + '</td><td>' + p.scope + '</td><td class="is-num"><strong>' + p.now + '%</strong></td>' +
            (next ? '<td class="is-num">' + (p.next === p.now ? '<span class="mr-muted">不變</span>' : '<strong>' + p.next + '%</strong>') + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div></div>' +
        '<p class="mr-foot">LuM 為上列產品的月底餘額加總，不計入' + LUM.excluded + '。占比只說明組成，不另外乘入公式。</p>';
    });
  }

  /* ---------------------------------------------------------- 單據查詢 */

  var ICON = {
    view: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    void: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>';
  }

  function actionBtns(c) {
    var canEdit = canModify(c, c.stage);
    var label = canEdit ? '編輯單據' : '查看單據';
    return '<span class="mr-iconbtns"><a class="mr-iconbtn" href="member-rule-a.html?no=' + c.no + '&amp;from=query" title="' + label + '" aria-label="' + label + ' ' + c.no + '">' + icon(canEdit ? 'edit' : 'view') + '</a>' +
      (canEdit ? '<button class="mr-iconbtn mr-iconbtn--danger" type="button" data-void="' + c.no + '" title="銷案" aria-label="銷案 ' + c.no + '">' + icon('void') + '</button>' : '') + '</span>';
  }

  function openVoid(no) {
    var c = CASES.filter(function (x) { return x.no === no; })[0];
    var dlg = document.getElementById('dlg-void');
    dlg.dataset.no = no;
    dlg.querySelector('[data-void-info]').textContent = c.no + '・' + c.status + '・' + c.items;
    dlg.showModal();
  }
  function confirmVoid() {
    var dlg = document.getElementById('dlg-void');
    var c = CASES.filter(function (x) { return x.no === dlg.dataset.no; })[0];
    dlg.close();
    markVoided(c);
    sessionStorage.setItem(VOID_KEY, JSON.stringify(voidedNos().concat(c.no)));
    render();
    toast('已銷案，' + c.no + ' 移至「已銷案」');
  }

  function matchQuery(c) {
    return (!query.no || c.no.toLowerCase().indexOf(query.no.toLowerCase()) !== -1) &&
      (!query.by || c.by.indexOf(query.by) !== -1) &&
      (!query.from || dash(c.date) >= query.from) &&
      (!query.to || dash(c.date) <= query.to);
  }

  function renderCases() {
    var box = document.querySelector('[data-case-table]');
    if (!box) return;
    var found = CASES.filter(matchQuery);
    var rows = found.filter(function (c) { return TAB_OF[c.status] === state.stab; });
    var filtered = Object.keys(query).some(function (k) { return query[k]; });
    var dim = '<span class="mr-muted">—</span>';
    // 筆數跟著查詢條件走，符合的單據在別的分頁時看得出來
    qsa('[data-case-count]').forEach(function (el) {
      var n = found.filter(function (c) { return TAB_OF[c.status] === el.getAttribute('data-case-count'); }).length;
      el.innerHTML = n ? '<span class="ms-subtabs__count">' + n + '</span>' : '';
    });
    box.innerHTML = !rows.length ? '<div class="mr-empty">' + (filtered ? TAB_NAME[state.stab] + '沒有符合條件的單據' : '沒有' + TAB_NAME[state.stab] + '的單據') + '</div>' :
      '<table class="mr-table mr-list"><thead><tr><th>操作</th><th>單據編號</th><th>申請日期</th><th>申請人員</th><th>覆核日期</th><th>覆核人員</th><th>預定生效日</th><th>異動項目</th><th>單據狀態</th></tr></thead><tbody>' +
      rows.map(function (c) {
        return '<tr><td>' + actionBtns(c) + '</td><td class="mr-case">' + c.no + '</td><td>' + c.date + '</td><td>' + c.by + '</td><td>' + (c.rdate || dim) + '</td><td>' + (c.rby || dim) + '</td><td>' + c.eff + '</td><td>' + c.items + '</td>' +
          '<td><span class="badge badge--' + BADGE[c.status] + '">' + c.status + '</span></td></tr>';
      }).join('') + '</tbody></table>';

    // 示範資料每個分頁都不滿 10 筆，固定只有第 1 頁
    var size = state.size || '20';
    document.querySelector('[data-case-pager]').innerHTML =
      '<div class="ms-pager"><span class="ms-pager__info">共 ' + rows.length + ' 筆' + (rows.length ? '・第 1–' + rows.length + ' 筆' : '') + '</span>' +
      '<label class="ms-pager__size">每頁 <select class="input select" data-page-size aria-label="每頁筆數">' +
      ['10', '20', '50', '100'].map(function (n) { return '<option' + (n === size ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select> 筆</label>' +
      '<nav class="ms-pager__nav" aria-label="分頁"><button type="button" disabled aria-label="上一頁">‹</button><button type="button" class="is-current" aria-current="page">1</button><button type="button" disabled aria-label="下一頁">›</button></nav></div>';
  }

  /* ------------------------------------------------------------- 公式預覽 */

  function pct(v, orig, mark) {
    var s = fmt(v) + '%';
    return mark && Number(v) !== Number(orig) ? '<mark>' + s + '</mark>' : s;
  }

  function weightFormula(values, origs, mark) {
    return 'ROUND( ' + values.map(function (v, i) {
      return pct(v, origs[i], mark) + ' × 貢獻收入<sub>' + W_LABELS[i].replace(' 個月', '') + '</sub>';
    }).join(' + ') + ', 2 )';
  }

  function rowFormula(rows, a, l) {
    var r = rows[0], g = r.group;
    var x = l === 0 && r.lum === 0
      ? 'AuM × ' + pct(a, r.aum, true)
      : '( AuM × ' + pct(a, r.aum, true) + ' + LuM × ' + pct(l, r.lum, true) + ' )';
    return g.pre + x + ' ' + esc(g.op) + ' ' + (rows.length > 1 ? '各等級門檻' : r.amt);
  }

  /* --------------------------------------------------------------- 檢核 */

  function checkWeights() {
    var ins = qsa('[data-w]');
    if (!ins.length) return true;
    var values = ins.map(num);
    var origs = ins.map(function (el) { return Number(el.dataset.orig); });
    var sum = values.reduce(function (a, b) { return a + (isNaN(b) ? 0 : b); }, 0);
    var rangeOk = values.every(inRange);
    var sumOk = Math.abs(sum - 100) < 1e-9;
    var ok = rangeOk && sumOk;

    ins.forEach(function (el, i) { el.classList.toggle('is-invalid', !inRange(values[i])); });
    qsa('[data-w-sum]').forEach(function (el) { el.textContent = fmt(sum); });
    qsa('[data-w-sumbox]').forEach(function (el) {
      el.classList.toggle('is-ok', ok);
      el.classList.toggle('is-bad', !ok && (touched.w || !rangeOk));
    });

    var msg = '';
    if (!rangeOk) msg = '每個權重需介於 0～100。';
    else if (!sumOk && touched.w) msg = '三個權重合計需為 100%，目前 ' + fmt(sum) + '%（' + (sum > 100 ? '多 ' : '少 ') + fmt(Math.abs(100 - sum)) + '%）。';
    qsa('[data-w-msg]').forEach(function (el) { el.textContent = msg; el.hidden = !msg; });

    qsa('[data-w-formula]').forEach(function (el) { el.innerHTML = weightFormula(values, origs, true); });
    qsa('[data-w-formula-orig]').forEach(function (el) { el.innerHTML = weightFormula(origs, origs, false); });

    // 三個區間的長條：高度 = 權重，虛線 = 調整前
    qsa('[data-w-bar]').forEach(function (el) {
      var i = Number(el.getAttribute('data-w-bar'));
      var v = inRange(values[i]) ? values[i] : 0;
      var ghost = el.querySelector('.mr-wbar__ghost');
      el.querySelector('.mr-wbar__fill').style.height = v + '%';
      ghost.style.bottom = origs[i] + '%';
      ghost.hidden = origs[i] === v;
      el.querySelector('.mr-wbar__val').textContent = fmt(v) + '%';
      el.title = W_LABELS[i] + '：本次 ' + fmt(v) + '%（調整前 ' + origs[i] + '%）';
    });
    return ok;
  }

  function checkMatrix() {
    var ok = true;
    qsa('[data-rows]').forEach(function (row) {
      var rows = row.getAttribute('data-rows').split(',').map(function (id) { return ROW[id]; });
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
      qsa('[data-preview]', row).forEach(function (el) { el.innerHTML = rowFormula(rows, av, lv); });
      if (msg) ok = false;
    });
    syncSplitButtons();
    return ok;
  }

  function checkEff() {
    var ok = true, msg = '';
    qsa('[data-eff]').forEach(function (el) {
      qsa('[data-eff-out]').forEach(function (o) { o.textContent = el.value ? slash(el.value) : '尚未填寫'; });
      if (!editable()) { el.classList.remove('is-invalid'); return; }
      if (!el.value) { msg = '請選擇預定生效日。'; ok = false; }
      else if (el.value <= dash(currentCase().date)) { msg = '預定生效日需晚於申請日期（' + currentCase().date + '）。'; ok = false; }
      el.classList.toggle('is-invalid', !ok && el.dataset.touched === '1');
    });
    qsa('[data-eff-msg]').forEach(function (el) {
      var show = !ok && qsa('[data-eff]').some(function (i) { return i.dataset.touched === '1'; });
      el.textContent = msg; el.hidden = !show;
    });
    return ok;
  }

  /* ------------------------------------------------------------ 異動追蹤 */

  // 合併列一個欄位代表多個等級，異動數以等級計（data-mult）
  function countChanged(root) {
    return qsa('[data-orig].is-changed', root).reduce(function (n, el) { return n + Number(el.dataset.mult || 1); }, 0);
  }

  function trackChanges() {
    qsa('[data-orig]').forEach(function (el) {
      var changed = String(el.value).trim() !== '' && Number(el.value) !== Number(el.dataset.orig);
      el.classList.toggle('is-changed', changed);
      var cell = el.closest('[data-field]');
      cell.classList.toggle('is-changed', changed);
      qsa('[data-orig-out]', cell).forEach(function (o) { o.textContent = el.dataset.orig + '%'; });
    });
    qsa('[data-group]').forEach(function (g) { g.classList.toggle('is-changed', !!g.querySelector('[data-orig].is-changed')); });
    qsa('[data-section]').forEach(function (s) {
      var n = countChanged(s);
      qsa('[data-section-count]', s).forEach(function (c) { c.textContent = n; c.hidden = n === 0; });
    });
    var count = countChanged(document);
    qsa('[data-change-count]').forEach(function (el) { el.textContent = count; });
    document.body.setAttribute('data-changes', count ? 'some' : 'none');
    return count;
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
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('is-flash');
    void target.offsetWidth;
    target.classList.add('is-flash');
  }

  var cursor = -1;
  function nextChange() {
    var list = qsa('[data-group].is-changed');
    if (!list.length) return;
    cursor = (cursor + 1) % list.length;
    jump(list[cursor].id);
    qsa('[data-next-pos]').forEach(function (el) { el.textContent = (cursor + 1) + ' / ' + list.length; });
  }

  function act(name) {
    var opinion = document.querySelector('[data-opinion-input]');
    if (name === 'save') { toast('已暫存（單據 ' + currentCase().no + '）'); return; }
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
      opinion.value = ''; // 重新送審時不帶入上次的退回意見
      toast('已退回申請人');
      set('stage', 'returned');
      return;
    }
    if (name === 'approve') {
      if (opinion && opinion.value.trim()) qsa('[data-approve-out]').forEach(function (el) { el.textContent = opinion.value.trim(); });
      toast('已核准，等待放行'); set('stage', 'release'); return;
    }
    if (name === 'release') { toast('已放行，將於 ' + slash(effDate()) + ' 生效'); set('stage', 'done'); return; }
    if (name === 'back') { window.location.href = backUrl(); }
  }

  /* --------------------------------------------------------------- 啟動 */

  document.addEventListener('DOMContentLoaded', function () {
    qsa('[data-set][data-default]').forEach(function (el) {
      var p = el.getAttribute('data-set').split('=');
      if (!(p[0] in state)) state[p[0]] = p[1];
    });
    var params = new URLSearchParams(window.location.search);
    params.forEach(function (v, k) { state[k] = v; });
    var voided = voidedNos();
    CASES.forEach(function (c) { if (voided.indexOf(c.no) !== -1) markVoided(c); });
    if (state.no && !params.has('stage')) state.stage = currentCase().stage;
    state.reviewed = currentCase().rby ? 'y' : 'n';
    state.expired = state.no && currentCase().status === '已失效' ? 'y' : 'n';
    qsa('[data-back]').forEach(function (el) { el.href = backUrl(); });

    qsa('[data-opinion-out]').forEach(function (el) { el.textContent = DEFAULT_OPINION; });
    qsa('[data-approve-out]').forEach(function (el) { el.textContent = DEFAULT_APPROVE; });
    fillValues();
    if (state.rel === 'late') applyReleaseDemo();
    render();

    document.addEventListener('click', function (e) {
      var sp = e.target.closest('[data-split]');
      if (sp) {
        var gid = sp.getAttribute('data-split');
        split[gid] = sp.getAttribute('aria-expanded') !== 'true';
        render();
        document.querySelector('[data-split="' + gid + '"]').focus();
        return;
      }
      var vd = e.target.closest('[data-void]');
      if (vd) { openVoid(vd.getAttribute('data-void')); return; }
      if (e.target.closest('[data-void-confirm]')) { confirmVoid(); return; }
      if (e.target.closest('[data-close]')) { e.target.closest('dialog').close(); return; }
      if (e.target.closest('[data-void-reset]')) { sessionStorage.removeItem(VOID_KEY); window.location.href = 'member-rule.html?tab=query'; return; }
      var todo = e.target.closest('[data-todo]');
      if (todo) { toast(todo.getAttribute('data-todo')); return; }
      var a = e.target.closest('[data-action]');
      if (a) { e.preventDefault(); if (!a.disabled) act(a.getAttribute('data-action')); return; }
      if (e.target.closest('[data-next-change]')) { nextChange(); return; }
      if (e.target.closest('[data-proto-collapse]')) {
        e.target.closest('.proto-controls').classList.toggle('is-collapsed');
        return;
      }
      if (e.target.closest('[data-demo]')) {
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

    document.addEventListener('submit', function (e) {
      if (!e.target.matches('[data-case-filter]')) return;
      e.preventDefault();
      var f = e.target.elements;
      if (f.from.value && f.to.value && f.from.value > f.to.value) { toast('申請日(起)不可晚於申請日(訖)', 'error'); return; }
      query = { no: f.no.value.trim(), by: f.by.value.trim(), from: f.from.value, to: f.to.value };
      render();
    });
    document.addEventListener('reset', function (e) {
      if (e.target.matches('[data-case-filter]')) { query = {}; render(); }
    });

    document.addEventListener('change', function (e) {
      if (e.target.matches('[data-page-size]')) set('size', e.target.value);
    });

    document.addEventListener('input', function (e) {
      if (e.target.matches('[data-opinion-input]')) {
        e.target.classList.remove('is-invalid');
        qsa('[data-opinion-msg]').forEach(function (el) { el.hidden = true; });
      }
      if (e.target.matches('[data-aum], [data-lum]')) storeMatrix(e.target);
      if (e.target.matches('[data-w], [data-aum], [data-lum], [data-eff]')) validateAll(false);
      if (e.target.matches('[data-eff]')) renderLumMix();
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
