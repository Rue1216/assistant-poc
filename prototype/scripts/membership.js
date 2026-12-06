/* ==========================================================================
   會員經營原型共用邏輯：個人會員（individual-member）、家庭會員明細（family-member）、
   異動歷程查詢（member-history）。名單上傳見 member-upload.js、家庭會員申請見 family-apply.js（皆依賴本檔的 MS.h）。
   只為原型示意，Vue 版不沿用（狀態改由 route / store 負責）。

   - data-set="key=value;key2=value2"：點擊後設定狀態，同步寫到 <body data-key>
   - data-if="key=v1|v2&key2!=v3"：條件全部成立才顯示
   - data-render="name"：每次狀態改變時以 MS.R[name] 重新產生內容
   - data-action / data-open / data-close：按鈕行為、開關 <dialog>
   - URL 參數（?screen=detail&cust=A）會覆蓋 data-default
   - MS.actions / MS.setHooks / MS.initHooks：讓其他模組掛上動作與狀態處理
   ========================================================================== */

(function () {
  var MS = (window.MS = { R: {}, actions: {}, setHooks: [], initHooks: [] });
  var cfg = { page: 'individual' };
  var state = {};

  /* ------------------------------------------------------------ 小工具 */

  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fmt(n) { return n == null ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 }); }
  function amt(n, unit) { return n == null ? '<span class="mr-muted">—</span>' : '<span class="ms-amt">' + fmt(n) + '<small>' + (unit || '萬') + '</small></span>'; }
  function pct(a, b) { return Math.round((a / b) * 100); }
  function initial(name) { return name ? name.charAt(0) : '?'; }

  var LV_CLASS = {
    '會員1': '1', '會員2': '2', '會員3': '3', '會員4': '4', '會員5': '5', '極致': 'x', '極致家庭成員': 'x', '私銀會員': 'x', '私銀關係戶': 'x', '非會員': '0',
    '家庭會員4': '4 lv--fam', '家庭會員5': '5 lv--fam', '極致家庭': 'x lv--fam', '非家庭會員': '0'
  };
  function lv(name) { return name ? '<span class="lv lv--' + (LV_CLASS[name] || '0') + '">' + name + '</span>' : '<span class="mr-muted">—</span>'; }
  function lvPair(a, b) { return lv(a) + '<span class="ms-arrow">→</span>' + lv(b); }
  function chg(c) {
    if (c === 'up') return '<span class="ms-chg ms-chg--up">▲ 升等</span>';
    if (c === 'down') return '<span class="ms-chg ms-chg--down">▼ 降等</span>';
    return '<span class="ms-chg ms-chg--none">無異動</span>';
  }
  function who(name, id) { return '<span class="ms-who"><strong>' + (name || '<span class="mr-muted">—</span>') + '</strong><small>' + id + '</small></span>'; }
  function rate(r) { return r == null ? '<span class="mr-muted">—</span>' : '<span class="ms-rate ' + (r < 100 ? 'is-low' : 'is-ok') + '">' + r + '%</span>'; }
  function special(s) {
    if (!s) return '<span class="mr-muted">—</span>';
    return '<span class="ms-tag' + (s.type === '卡控名單' ? ' ms-tag--block' : '') + '">' + s.type + ' <small>' + (s.until === '9999/12/31' ? '永久' : '至 ' + s.until) + '</small></span>';
  }

  /* ------------------------------------------------------------ 示範資料 */

  var TODAY = '2026/11/30';
  var DATA_DATE = '2026/11/05';
  var DEAL_TH = { '會員3': 300, '會員4': 1000, '會員5': 3000, '家庭會員4': 2000, '家庭會員5': 6000 };
  var CONTRIB_AVG = { '會員3': 8.2, '會員4': 24.6, '會員5': 68.3, '家庭會員4': 52.0, '家庭會員5': 145.0 };
  var NEXT = { '會員1': '會員2', '會員2': '會員3', '會員3': '會員4', '會員4': '會員5', '非家庭會員': '家庭會員4', '家庭會員4': '家庭會員5' };
  var BENEFITS = {
    '會員1': ['跨行提款 3 次／月', '生日禮'],
    '會員2': ['跨行提款、轉帳各 5 次／月', '生日禮'],
    '會員3': ['跨提、跨轉各 10 次／月', '基金手續費 7 折', '機場接送 1 次／年'],
    '會員4': ['跨提、跨轉各 15 次／月', '基金手續費 5 折', '機場接送 2 次／年', '入會禮'],
    '會員5': ['跨提、跨轉不限次數', '基金手續費 3 折', '機場接送 4 次／年', '高貢獻禮'],
    '非家庭會員': ['—'],
    '家庭會員4': ['家庭共享機場接送 2 次／年', '家庭成員外幣優惠匯率'],
    '家庭會員5': ['家庭共享機場接送 4 次／年', '家庭年度健康檢查', '專屬家族理財講座']
  };

  // 個人會員
  var PEOPLE = [
    { key: 'A', name: '王大明', id: 'A123***789', lv: '會員4', join: '2025/01/01', last: '2026/10/01', chg: 'up', deal: [1250, 1280], contrib: 31.2, special: null, rm: '10533 林怡君', aum: 1050, lum: 575 },
    { key: 'B', name: '陳美玲', id: 'B223***456', lv: '會員3', join: '2025/01/01', last: '2026/11/01', chg: 'down', deal: [270, 260], contrib: 9.1, special: null, rm: '10288 陳志豪', aum: 240, lum: 50 },
    { key: 'C', name: '李志強', id: 'C101***321', lv: '會員5', join: '2025/01/01', last: '2025/01/01', chg: 'none', deal: [3380, 3450], contrib: 72.4, special: null, rm: '10533 林怡君', aum: 3100, lum: 875 },
    { key: 'D', name: '張雅婷', id: 'D202***654', lv: '會員2', join: '2025/04/01', last: '2025/04/01', chg: 'none', deal: [118, 120], contrib: null, special: null, rm: '10471 黃建宏', aum: 120, lum: 0 },
    { key: 'E', name: '林俊傑', id: 'E105***987', lv: '會員4', join: '2025/01/01', last: '2026/06/01', chg: 'none', deal: [940, 910], contrib: 19.8, special: { type: '體驗名單', from: '2026/06/01', until: '2027/11/30', grade: '2-僅可升等' }, rm: '10288 陳志豪', aum: 850, lum: 150 },
    { key: 'F', name: '吳淑芬', id: 'F208***147', lv: '非會員', join: '—', last: '2026/03/15', chg: 'none', deal: [840, 850], contrib: null, special: { type: '卡控名單', from: '2026/03/15', until: '9999/12/31' }, rm: '10471 黃建宏', aum: 850, lum: 0 },
    { key: 'G', name: '周子豪', id: 'G110***258', lv: '極致', join: '2025/01/01', last: '2025/01/01', chg: 'none', deal: [4150, 4200], contrib: 88.0, special: { type: '白名單', from: '2025/01/01', until: '2027/12/31', grade: '1-維持原等級' }, rm: '10533 林怡君', aum: 3900, lum: 750 },
    { key: 'H', name: '許文華', id: 'H221***369', lv: '會員1', join: '2025/01/01', last: '2026/11/01', chg: 'down', deal: [36, 32], contrib: null, special: null, rm: '10288 陳志豪', aum: 32, lum: 0 },
    { key: 'K', name: '鄭家豪', id: 'K103***741', lv: '會員3', join: '2025/02/01', last: '2026/11/01', chg: 'up', deal: [380, 410], contrib: 6.8, special: null, rm: '10471 黃建宏', aum: 330, lum: 200 }
  ];
  PEOPLE.forEach(function (p) {
    p.rate = p.contrib != null && CONTRIB_AVG[p.lv] ? pct(p.contrib, CONTRIB_AVG[p.lv]) : null;
  });
  function person(key) { return PEOPLE.filter(function (p) { return p.key === key || p.id === key; })[0] || PEOPLE[0]; }

  // 家庭會員（成員順序 = 主戶在前）
  var FAMILIES = [
    { key: 'F1', no: 'FM-000123', head: 'A', lv: '家庭會員4', join: '2025/03/01', last: '2025/03/01', chg: 'none', deal: [2580, 2640], contrib: 58.4, rm: '10533 林怡君',
      members: [
        { name: '王大明', rel: '主戶', id: 'A123***789', birth: '1980/03/12', aum: 1050, deal: 1280, contrib: 31.2, lv: '會員4' },
        { name: '王林秀英', rel: '配偶', id: 'B220***135', birth: '1982/06/18', aum: 820, deal: 860, contrib: 18.1, lv: '會員3' },
        { name: '王小安', rel: '父子', id: 'A131***246', birth: '2008/01/09', aum: 480, deal: 500, contrib: 9.1, lv: '會員3' }
      ] },
    { key: 'F2', no: 'FM-000087', head: 'C', lv: '家庭會員5', join: '2025/01/01', last: '2026/11/01', chg: 'up', deal: [7600, 7820], contrib: 168.5, rm: '10533 林怡君',
      members: [
        { name: '李志強', rel: '主戶', id: 'C101***321', birth: '1972/11/02', aum: 3100, deal: 3450, contrib: 72.4, lv: '會員5' },
        { name: '李黃美惠', rel: '配偶', id: 'D211***864', birth: '1974/05/20', aum: 2200, deal: 2400, contrib: 51.0, lv: '會員4' },
        { name: '李宗憲', rel: '父子', id: 'C120***975', birth: '1999/08/08', aum: 1100, deal: 1250, contrib: 30.6, lv: '會員4' },
        { name: '李宜庭', rel: '父女', id: 'C221***357', birth: '2002/12/12', aum: 650, deal: 720, contrib: 14.5, lv: '會員3' }
      ] },
    { key: 'F3', no: 'FM-000140', head: 'G', lv: '極致家庭', join: '2025/01/01', last: '2025/01/01', chg: 'none', deal: [4850, 4900], contrib: 101.2, rm: '10533 林怡君', protect: '2027/12/31',
      members: [
        { name: '周子豪', rel: '主戶', id: 'G110***258', birth: '1975/12/01', aum: 3900, deal: 4200, contrib: 88.0, lv: '極致' },
        { name: '周李明珠', rel: '配偶', id: 'G220***147', birth: '1977/02/02', aum: 650, deal: 700, contrib: 13.2, lv: '會員3' }
      ] },
    { key: 'F4', no: 'FM-000102', head: 'L', headName: '黃志明', headId: 'L104***852', lv: '家庭會員4', join: '2025/01/01', last: '2026/11/01', chg: 'down', deal: [1950, 1880], contrib: 49.0, rm: '10288 陳志豪',
      members: [
        { name: '黃志明', rel: '主戶', id: 'L104***852', birth: '1968/07/07', aum: 1100, deal: 1180, contrib: 30.5, lv: '會員4' },
        { name: '黃陳淑惠', rel: '配偶', id: 'L203***741', birth: '1970/10/10', aum: 640, deal: 700, contrib: 18.5, lv: '會員3' }
      ] },
    { key: 'F5', no: 'FM-000156', head: 'M', headName: '蔡宜蓁', headId: 'M209***963', lv: '家庭會員4', join: '2025/06/01', last: '2025/06/01', chg: 'none', deal: [2300, 2350], contrib: 55.2, rm: '10471 黃建宏',
      members: [
        { name: '蔡宜蓁', rel: '主戶', id: 'M209***963', birth: '1979/09/19', aum: 900, deal: 980, contrib: 21.0, lv: '會員3' },
        { name: '蔡明哲', rel: '配偶', id: 'M108***258', birth: '1977/01/30', aum: 620, deal: 700, contrib: 16.2, lv: '會員3' },
        { name: '蔡承恩', rel: '母子', id: 'M130***369', birth: '2006/04/04', aum: 260, deal: 300, contrib: 7.4, lv: '會員3' },
        { name: '蔡承瑜', rel: '母女', id: 'M231***470', birth: '2009/06/16', aum: 180, deal: 210, contrib: 6.1, lv: '會員2' },
        { name: '林秀蘭', rel: '其他', id: 'M250***581', birth: '1955/03/03', aum: 150, deal: 160, contrib: 4.5, lv: '會員2' }
      ] }
  ];
  FAMILIES.forEach(function (f) {
    f.headName = f.headName || f.members[0].name;
    f.headId = f.headId || f.members[0].id;
    f.rate = CONTRIB_AVG[f.lv] ? pct(f.contrib, CONTRIB_AVG[f.lv]) : null;
  });
  function familyOf(p) { return FAMILIES.filter(function (f) { return f.members.some(function (m) { return m.id === p.id; }); })[0]; }
  function family(key) { return FAMILIES.filter(function (f) { return f.key === key; })[0] || FAMILIES[0]; }

  // 異動歷程
  var HIST_IND = [
    { cid: 'A123***789', name: '王大明', date: '2026/10/01', src: '系統異動', app: '', type: '升等', from: '會員3', to: '會員4', aum: 1050, lum: 575, contrib: 31.2, deal: 1280, list: '', reason: '達往來總額門檻', until: '', note: '', by: '', rel: '' },
    { cid: 'K103***741', name: '鄭家豪', date: '2026/11/01', src: '系統異動', app: '', type: '升等', from: '會員2', to: '會員3', aum: 330, lum: 200, contrib: 6.8, deal: 410, list: '', reason: '達往來總額門檻', until: '', note: '', by: '', rel: '' },
    { cid: 'B223***456', name: '陳美玲', date: '2026/11/01', src: '系統異動', app: '', type: '降等', from: '會員4', to: '會員3', aum: 240, lum: 50, contrib: 9.1, deal: 260, list: '', reason: '符合降等條件', until: '', note: '', by: '', rel: '' },
    { cid: 'H221***369', name: '許文華', date: '2026/11/01', src: '系統異動', app: '', type: '降等', from: '會員2', to: '會員1', aum: 32, lum: 0, contrib: null, deal: 32, list: '', reason: '符合降等條件', until: '', note: '', by: '', rel: '' },
    { cid: 'E105***987', name: '林俊傑', date: '2026/06/01', src: '上傳名單', app: 'APP-202605-004', type: '上傳名單', from: '會員3', to: '會員4', aum: 850, lum: 150, contrib: 19.8, deal: 910, list: '白名單', reason: '上傳名單', until: '2027/11/30', note: '2026 年中潛力名單', by: '10533 林怡君', rel: '10288 陳志豪' },
    { cid: 'F208***147', name: '吳淑芬', date: '2026/03/15', src: '上傳名單', app: 'APP-202603-002', type: '上傳名單', from: '會員3', to: '非會員', aum: 850, lum: 0, contrib: null, deal: 850, list: '卡控名單', reason: '上傳名單', until: '9999/12/31', note: '顧客 3/10 申請不加入會員', by: '10512 王小明', rel: '10288 陳志豪' },
    { cid: 'J117***802', name: '蘇志成', date: '2026/09/01', src: '系統異動', app: '', type: '退會', from: '會員1', to: '非會員', aum: 4, lum: 0, contrib: null, deal: 4, list: '', reason: '符合退會資格', until: '', note: '', by: '', rel: '' },
    { cid: 'A123***789', name: '王大明', date: '2025/01/01', src: '系統異動', app: '', type: '初始化', from: '非會員', to: '會員3', aum: 760, lum: 300, contrib: 21.0, deal: 880, list: '', reason: '初始化', until: '', note: '', by: '', rel: '' }
  ];
  var HIST_FAM = [
    { cid: 'A123***789', name: '王大明', rel: '主戶', head: 'A123***789', fno: 'FM-000123', date: '2025/03/01', src: '系統異動', app: '', type: '入會', from: '非家庭會員', to: '家庭會員4', aum: 1050, lum: 575, contrib: 58.4, deal: 2140, list: '', reason: '達往來總額門檻', until: '', note: '', by: '', relp: '' },
    { cid: 'B220***135', name: '王林秀英', rel: '配偶', head: 'A123***789', fno: 'FM-000123', date: '2025/03/01', src: '系統異動', app: '', type: '入會', from: '非家庭會員', to: '家庭會員4', aum: 820, lum: 100, contrib: 58.4, deal: 2140, list: '', reason: '達往來總額門檻', until: '', note: '', by: '', relp: '' },
    { cid: 'A131***246', name: '王小安', rel: '父子', head: 'A123***789', fno: 'FM-000123', date: '2026/08/01', src: '上傳名單', app: 'APP-202607-009', type: '上傳名單', from: '非家庭會員', to: '家庭會員4', aum: 480, lum: 50, contrib: 58.4, deal: 2640, list: '白名單', reason: '上傳名單（補件）', until: '', note: '補件新增成員', by: '10533 林怡君', relp: '10288 陳志豪' },
    { cid: 'C101***321', name: '李志強', rel: '主戶', head: 'C101***321', fno: 'FM-000087', date: '2026/11/01', src: '系統異動', app: '', type: '升等', from: '家庭會員4', to: '家庭會員5', aum: 3100, lum: 875, contrib: 168.5, deal: 7820, list: '', reason: '達往來總額門檻', until: '', note: '', by: '', relp: '' },
    { cid: 'L104***852', name: '黃志明', rel: '主戶', head: 'L104***852', fno: 'FM-000102', date: '2026/11/01', src: '系統異動', app: '', type: '降等', from: '家庭會員5', to: '家庭會員4', aum: 1100, lum: 200, contrib: 49.0, deal: 1880, list: '', reason: '符合降等條件', until: '', note: '', by: '', relp: '' },
    { cid: 'G110***258', name: '周子豪', rel: '主戶', head: 'G110***258', fno: 'FM-000140', date: '2025/01/01', src: '上傳名單', app: 'APP-202412-001', type: '上傳名單', from: '非家庭會員', to: '極致家庭', aum: 3900, lum: 750, contrib: 101.2, deal: 4900, list: '白名單', reason: '上傳名單', until: '2027/12/31', note: '極致家庭成員保留一年', by: '10512 王小明', relp: '10288 陳志豪' }
  ];

  MS.data = { PEOPLE: PEOPLE, FAMILIES: FAMILIES, HIST_IND: HIST_IND, HIST_FAM: HIST_FAM };

  /* ------------------------------------------------------------ 狀態 */

  function evalIf(expr) {
    return expr.split('&').every(function (cond) {
      var neg = cond.indexOf('!=') !== -1;
      var p = cond.split(neg ? '!=' : '=');
      var hit = p[1].split('|').indexOf(String(state[p[0]])) !== -1;
      return neg ? !hit : hit;
    });
  }

  function render() {
    Object.keys(state).forEach(function (k) { document.body.setAttribute('data-' + k, state[k]); });
    qsa('[data-if]').forEach(function (el) { el.hidden = !evalIf(el.getAttribute('data-if')); });
    qsa('[data-set]').forEach(function (el) {
      var on = el.getAttribute('data-set').split(';').every(function (pair) {
        var p = pair.split('=');
        return state[p[0]] === p[1];
      });
      if (el.getAttribute('role') === 'tab') el.setAttribute('aria-selected', String(on));
      else if (!el.hasAttribute('data-noactive')) el.setAttribute('aria-pressed', String(on));
    });
    qsa('[data-render]').forEach(function (el) {
      if (el.closest('[hidden]')) return;
      var fn = MS.R[el.getAttribute('data-render')];
      if (fn) el.innerHTML = fn(el);
    });
  }
  MS.render = render;

  function set(pairs) {
    pairs.split(';').forEach(function (pair) {
      var p = pair.split('=');
      state[p[0]] = p[1];
      MS.setHooks.forEach(function (fn) { fn(p[0], p[1], state); });
    });
    render();
  }
  MS.set = set;
  MS.state = state;

  /* ------------------------------------------------------------ 分頁（12/07：每頁 10／20／50／100，預設 20） */

  var PAGE_SIZES = [10, 20, 50, 100];
  MS.pg = {};
  MS.pageTotal = {};
  function pgState(key) { return MS.pg[key] || (MS.pg[key] = { page: 1, size: 20 }); }

  // 列表 renderer 先呼叫 paginate 取得目前頁的資料；同一個 key 的 pager 放在列表後面（DOM 順序在後）
  MS.paginate = function (key, rows) {
    var p = pgState(key);
    MS.pageTotal[key] = rows.length;
    var pages = Math.max(1, Math.ceil(rows.length / p.size));
    if (p.page > pages) p.page = pages;
    return rows.slice((p.page - 1) * p.size, p.page * p.size);
  };
  MS.resetPage = function (key) { pgState(key).page = 1; };

  MS.R.pager = function (el) {
    var key = el.getAttribute('data-key');
    var p = pgState(key), total = MS.pageTotal[key] || 0;
    var pages = Math.max(1, Math.ceil(total / p.size));
    var from = total ? (p.page - 1) * p.size + 1 : 0, to = Math.min(total, p.page * p.size);
    var nums = [];
    for (var i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || Math.abs(i - p.page) <= 1) nums.push(i);
      else if (nums[nums.length - 1] !== '…') nums.push('…');
    }
    var btn = function (label, page, cls, disabled, aria) {
      return '<button type="button" class="' + (cls || '') + '" data-action="pg-go" data-key="' + key + '" data-page="' + page + '"' + (disabled ? ' disabled' : '') + (aria ? ' aria-label="' + aria + '"' : '') + (cls === 'is-current' ? ' aria-current="page"' : '') + '>' + label + '</button>';
    };
    return '<div class="ms-pager"><span class="ms-pager__info">共 ' + total + ' 筆' + (total ? '・第 ' + from + '–' + to + ' 筆' : '') + '</span>' +
      '<label class="ms-pager__size">每頁 <select class="input select" data-pg-size="' + key + '" aria-label="每頁筆數">' +
      PAGE_SIZES.map(function (n) { return '<option value="' + n + '"' + (n === p.size ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select> 筆</label>' +
      '<nav class="ms-pager__nav" aria-label="分頁">' + btn('‹', p.page - 1, '', p.page <= 1, '上一頁') +
      nums.map(function (n) { return n === '…' ? '<span class="ms-pager__gap">…</span>' : btn(n, n, n === p.page ? 'is-current' : '', false); }).join('') +
      btn('›', p.page + 1, '', p.page >= pages, '下一頁') + '</nav></div>';
  };

  MS.actions['pg-go'] = function (t) {
    var p = pgState(t.getAttribute('data-key'));
    p.page = Math.max(1, Number(t.getAttribute('data-page')));
    render();
  };
  document.addEventListener('change', function (e) {
    var key = e.target.getAttribute && e.target.getAttribute('data-pg-size');
    if (!key) return;
    var p = pgState(key);
    p.size = Number(e.target.value); p.page = 1;
    render();
  });
  // 切換分頁、查詢對象時回到第 1 頁
  MS.setHooks.push(function (key) {
    if (key === 'tab1' || key === 'stab') { MS.resetPage('cases'); MS.resetPage('fam'); }
    if (key === 'hmode' || key === 'cid' || key === 'head') MS.resetPage('history');
  });

  /* ------------------------------------------------------------ 共用片段 */

  function tierSteps(levels, current, progress, labels) {
    var idx = levels.indexOf(current);
    return '<ol class="tier' + (levels.length === 3 ? ' tier--3' : '') + '" aria-label="會員等級：目前為 ' + current + '">' +
      levels.map(function (l, i) {
        var cls = i < idx ? ' is-done' : i === idx ? ' is-current' : '';
        return '<li class="tier__step' + cls + '"' + (i === idx ? ' aria-current="step"' : '') + '><span class="tier__dot" aria-hidden="true"></span>' +
          '<button class="ms-tipbtn" type="button"><strong>' + l + '</strong><span>' + labels[i] + '</span></button>' +
          '<span class="ms-tip" role="tooltip"><b>' + l + ' 權益</b><ul>' + (BENEFITS[l] || []).map(function (b) { return '<li>' + b + '</li>'; }).join('') + '</ul><em>文案由後台「權益代碼」維護</em></span></li>';
      }).join('') +
      '<span class="tier__fill" style="--tier-progress:' + progress + '%" aria-hidden="true"></span></ol>';
  }

  function personTier(p) {
    var levels = ['會員1', '會員2', '會員3', '會員4', '會員5'];
    var labels = ['AuM < 50 萬', 'AuM 50 萬', '300 萬', '1,000 萬', '3,000 萬'];
    var cur = levels.indexOf(p.lv);
    if (cur < 0) return '<p class="mr-muted">' + p.lv + '不適用會員進度。</p>';
    var bounds = [0, 50, 300, 1000, 3000, 6000];
    var d = p.deal[1];
    var frac = Math.max(0, Math.min(1, (d - bounds[cur]) / (bounds[cur + 1] - bounds[cur])));
    var progress = cur === 4 ? 100 : ((cur + frac) / 4) * 100;
    return tierSteps(levels, p.lv, progress, labels);
  }

  function familyTier(f) {
    var levels = ['非家庭會員', '家庭會員4', '家庭會員5'];
    if (levels.indexOf(f.lv) < 0) return '<p class="mr-muted">極致家庭於保護截止日（' + f.protect + '）前維持原等級，不顯示進度。</p>';
    var cur = levels.indexOf(f.lv);
    var d = f.deal[1];
    var progress = cur === 2 ? 100 : cur === 1 ? 50 + Math.min(1, (d - 2000) / 4000) * 50 : Math.min(1, d / 2000) * 50;
    return tierSteps(levels, f.lv, progress, ['—', '2,000 萬', '6,000 萬']);
  }

  function remindFor(p) {
    if (p.special && p.special.type === '體驗名單') {
      return { sev: 'info', icon: 'i', html: '<strong>體驗名單保護中</strong>（' + p.special.grade + '，至 ' + p.special.until + '）：保護期間依規則只升不降，不會降至' + p.lv + '以下。保護截止日後次月初回到一般升降等計算。' };
    }
    if (p.special && p.special.type === '卡控名單') {
      return { sev: 'warn', icon: '!', html: '<strong>卡控名單</strong>：顧客申請不加入會員制度，永久排除於會員計算範圍。如需恢復請於「名單上傳 › 卡控解控」申請。' };
    }
    var th = DEAL_TH[p.lv];
    if (th && p.deal[1] < th && (p.contrib == null || p.contrib < CONTRIB_AVG[p.lv])) {
      return { sev: 'warn', icon: '!', html: '<strong>降等提醒</strong>：往來總額與貢獻價值皆低於' + p.lv + '保級門檻，連續 6 個月未達將降等（目前已連續 2 個月）。' };
    }
    if (p.chg === 'up') return { sev: 'ok', icon: '▲', html: '<strong>本月升等</strong>：' + p.last + ' 由會員3 升等為' + p.lv + '。' };
    return null;
  }
  function banner(r) { return r ? '<div class="mr-banner mr-banner--' + r.sev + ' ms-remind"><span class="mr-banner__icon">' + r.icon + '</span><div>' + r.html + '</div></div>' : ''; }

  function qualBar(value, max, marks, low) {
    var w = Math.min(100, (value / max) * 100);
    return '<div class="ms-qual__bar"><div class="ms-qual__track"><span class="ms-qual__fill' + (low ? ' is-low' : '') + '" style="width:' + w + '%"></span>' +
      marks.map(function (m) { return '<span class="ms-qual__mark" style="left:' + Math.min(100, (m.v / max) * 100) + '%" data-label="' + m.label + '"></span>'; }).join('') +
      '</div><div class="ms-qual__scale"><span>0</span><span>' + fmt(max) + ' 萬</span></div></div>';
  }

  function personQuals(p) {
    var th = DEAL_TH[p.lv], nx = NEXT[p.lv];
    var max = Math.max(p.deal[1], DEAL_TH[nx] || th || p.deal[1]) * 1.15;
    var marks = [];
    if (th) marks.push({ v: th, label: '保級 ' + fmt(th) });
    if (DEAL_TH[nx]) marks.push({ v: DEAL_TH[nx], label: '升等 ' + fmt(DEAL_TH[nx]) });
    var deal = '<div class="ms-qual"><div class="ms-qual__label">近兩個月往來總額<small>AuM + 40% LuM・2026/09 ' + fmt(p.deal[0]) + ' 萬、2026/10 ' + fmt(p.deal[1]) + ' 萬</small></div>' +
      qualBar(p.deal[1], max, marks, th && p.deal[1] < th) + '<div class="ms-qual__val"><strong>' + fmt(p.deal[1]) + ' 萬</strong><small>2026/10</small></div></div>';
    var contrib;
    if (CONTRIB_AVG[p.lv] && p.contrib != null) {
      var avg = CONTRIB_AVG[p.lv];
      var cmax = Math.max(p.contrib, CONTRIB_AVG[nx] || avg) * 1.15;
      var cm = [{ v: avg, label: p.lv + '平均 ' + avg }];
      if (CONTRIB_AVG[nx]) cm.push({ v: CONTRIB_AVG[nx], label: nx + ' ' + CONTRIB_AVG[nx] });
      contrib = '<div class="ms-qual"><div class="ms-qual__label">近 36 個月貢獻價值<small>門檻 = ' + p.lv + '會員貢獻價值平均 ' + avg + ' 萬</small></div>' +
        qualBar(p.contrib, cmax, cm, p.contrib < avg) + '<div class="ms-qual__val"><strong>' + p.contrib + ' 萬</strong>' + rate(pct(p.contrib, avg)) + ' <small>達成率</small></div></div>';
    } else {
      contrib = '<div class="ms-qual ms-qual--na"><div class="ms-qual__label">近 36 個月貢獻價值<small>會員3 以上才呈現</small></div><div class="mr-muted">—</div><div></div></div>';
    }
    var sp = '<div class="ms-qual"><div class="ms-qual__label">特殊名單<small>體驗名單／卡控名單</small></div><div>' +
      (p.special ? special(p.special) + ' <span class="mr-muted" style="font-size:var(--text-xs)">適用 ' + p.special.from + ' ～ ' + (p.special.until === '9999/12/31' ? '永久' : p.special.until) + (p.special.grade ? '・' + p.special.grade : '') + '</span>' : '<span class="mr-muted">無</span>') +
      '</div><div></div></div>';
    return '<div class="ms-quals">' + deal + contrib + sp + '</div>';
  }

  function familyQuals(f) {
    var th = DEAL_TH[f.lv], nx = NEXT[f.lv];
    var marks = [];
    if (th) marks.push({ v: th, label: '保級 ' + fmt(th) });
    if (DEAL_TH[nx]) marks.push({ v: DEAL_TH[nx], label: '升等 ' + fmt(DEAL_TH[nx]) });
    var max = Math.max(f.deal[1], DEAL_TH[nx] || th || f.deal[1]) * 1.15;
    var avg = CONTRIB_AVG[f.lv];
    var html = '<div class="ms-quals"><div class="ms-qual"><div class="ms-qual__label">近兩個月家庭往來總額<small>成員 AuM + 40% LuM 加總・2026/09 ' + fmt(f.deal[0]) + ' 萬、2026/10 ' + fmt(f.deal[1]) + ' 萬</small></div>' +
      qualBar(f.deal[1], max, marks, th && f.deal[1] < th) + '<div class="ms-qual__val"><strong>' + fmt(f.deal[1]) + ' 萬</strong><small>2026/10</small></div></div>';
    if (avg) {
      var cm = [{ v: avg, label: f.lv + '平均 ' + avg }];
      if (CONTRIB_AVG[nx]) cm.push({ v: CONTRIB_AVG[nx], label: nx + ' ' + CONTRIB_AVG[nx] });
      html += '<div class="ms-qual"><div class="ms-qual__label">近 36 個月家庭貢獻價值<small>成員個人貢獻價值加總・門檻 ' + avg + ' 萬</small></div>' +
        qualBar(f.contrib, Math.max(f.contrib, CONTRIB_AVG[nx] || avg) * 1.15, cm, f.contrib < avg) + '<div class="ms-qual__val"><strong>' + f.contrib + ' 萬</strong>' + rate(f.rate) + ' <small>達成率</small></div></div>';
    }
    return html + '</div>';
  }

  /* ------------------------------------------------------------ 會員查詢列表 */

  // 個人會員查詢列表（家庭會員頁 12/02 起改為申請案件列表，見 family-apply.js）
  MS.R.memberTable = function () {
    return '<table class="mr-table ms-sticky"><thead><tr><th>顧客</th><th>會員等級</th><th>入會日期</th><th>近一次升降等</th><th>本次異動</th><th class="is-num">近兩月往來總額</th><th class="is-num">近36月貢獻價值</th><th class="is-num">達成率</th><th>特殊名單</th><th>歸屬理專</th><th class="is-num">操作</th></tr></thead><tbody>' +
      MS.paginate('members', PEOPLE).map(function (p) {
        var open = 'screen=detail;cust=' + p.key + ';dtab=personal';
        return '<tr class="is-clickable" data-set="' + open + '" data-noactive><td>' + who(p.name, p.id) + '</td><td>' + lv(p.lv) + '</td><td>' + p.join + '</td><td>' + p.last + '</td><td>' + chg(p.chg) + '</td>' +
          '<td class="is-num">' + amt(p.deal[1]) + '</td><td class="is-num">' + amt(p.contrib) + '</td><td class="is-num">' + rate(p.rate) + '</td><td>' + special(p.special) + '</td><td>' + p.rm + '</td>' +
          '<td class="is-num"><button class="btn btn--secondary btn--sm" type="button" data-set="' + open + '" data-noactive>明細</button></td></tr>';
      }).join('') + '</tbody></table>';
  };

  /* ------------------------------------------------------------ 異動歷程 */

  // 異動歷程查詢（獨立頁 member-history）：hmode = individual｜family｜household；一律顯示全部欄位
  function historyRows() {
    var mode = state.hmode;
    if (mode === 'individual') {
      return HIST_IND.filter(function (r) { return !state.cid || state.cid === 'none' || r.cid === state.cid; });
    }
    if (mode === 'household') {
      var head = state.head && state.head !== 'none' ? state.head : 'A123***789';
      return HIST_FAM.filter(function (r) { return r.head === head; });
    }
    return HIST_FAM.filter(function (r) { return !state.cid || state.cid === 'none' || r.cid === state.cid; });
  }
  MS.historyRows = historyRows;

  MS.R.historyTable = function () {
    var branch = state.role === 'branch';
    var mode = state.hmode;
    var fam = mode !== 'individual';
    var rows = MS.paginate('history', historyRows());
    var hidden = function (k) { return branch && (k === 'app' || k === 'by' || k === 'rel'); };
    var cols = [['cid', '顧客'], fam ? ['head', '主戶ID'] : null, fam ? ['fno', '家庭系統編號'] : null, ['date', '異動日期'], ['src', '異動來源'], ['app', '上傳申請編號'], ['type', '異動類型'], ['lv', fam ? '家庭會員等級（前 → 後）' : '個人會員等級（前 → 後）'],
      ['aum', 'AuM (T-1)'], ['lum', 'LuM (T-1)'], ['contrib', '貢獻價值（前三年）'], ['deal', '往來總額 (T-1)'], ['list', '上傳名單類別'], ['reason', '異動原因'], ['until', '保護截止日'], ['note', '名單備註'], ['by', '名單上傳人員'], ['rel', '名單放行人員']]
      .filter(function (c) { return c && !hidden(c[0]); });
    if (mode === 'household') cols = cols.filter(function (c) { return c[0] !== 'head' && c[0] !== 'fno'; });

    var cell = function (r, k) {
      switch (k) {
        case 'cid': return who(r.name + (r.rel ? '<small style="font-family:var(--font-sans);margin-left:6px">' + r.rel + '</small>' : ''), r.cid);
        case 'head': return '<span style="font-family:var(--font-mono)">' + r.head + '</span>';
        case 'lv': return lvPair(r.from, r.to);
        case 'type': return typeBadge(r.type);
        case 'aum': case 'lum': case 'contrib': case 'deal': return amt(r[k]);
        case 'rel': return r.relp !== undefined ? (r.relp || '<span class="mr-muted">—</span>') : (r.rel || '<span class="mr-muted">—</span>');
        default: return r[k] || '<span class="mr-muted">—</span>';
      }
    };
    var isNum = function (k) { return ['aum', 'lum', 'contrib', 'deal'].indexOf(k) !== -1; };
    if (!rows.length) return '<div class="mr-empty">查無異動紀錄</div>';

    return '<div class="ms-wide"><table class="mr-table ms-sticky"><thead><tr>' + cols.map(function (c) { return '<th' + (isNum(c[0]) ? ' class="is-num"' : '') + '>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td' + (isNum(c[0]) ? ' class="is-num"' : '') + '>' + cell(r, c[0]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  };


  MS.R.historyChip = function () {
    var v = state.hmode === 'household' ? state.head : state.cid;
    if (!v || v === 'none') return '';
    var label = state.hmode === 'household' ? '主戶ID' : '顧客ID';
    return '<div class="ms-filterhint">已帶入' + label + '：<b style="font-family:var(--font-mono)">' + v + '</b>（從會員明細頁進入）<button class="mr-link" type="button" data-set="' + (state.hmode === 'household' ? 'head' : 'cid') + '=none" data-noactive>清除</button></div>';
  };

  MS.R.household = function () {
    var head = state.head && state.head !== 'none' ? state.head : 'A123***789';
    var f = FAMILIES.filter(function (x) { return x.headId === head; })[0];
    if (!f) return '<div class="card mr-card"><div class="mr-empty">查無此主戶ID之家庭戶</div></div>';
    var detailHref = 'family-member.html?screen=detail&cust=' + f.head + '&fam=' + f.key + '&dtab=family';
    return '<section class="card mr-card"><div class="mr-card__head"><h2>家庭戶基本明細</h2><div style="display:flex;align-items:center;gap:var(--space-3)"><p>資料更新日期 ' + DATA_DATE + '・顯示目前值</p><a class="btn btn--secondary btn--sm" href="' + detailHref + '">查看家庭會員明細 →</a></div></div>' +
      '<div class="mr-card__body"><dl class="ms-household"><div><dt>主戶ID</dt><dd style="font-family:var(--font-mono);font-size:var(--text-md)">' + f.headId + '<br><small class="mr-muted" style="font-family:var(--font-sans);font-weight:400">' + f.headName + '・' + f.no + '</small></dd></div><div><dt>整體家庭會員等級</dt><dd>' + lv(f.lv) + '</dd></div>' +
      '<div><dt>家庭往來總額</dt><dd>' + amt(f.deal[1]) + '</dd></div><div><dt>家庭貢獻價值</dt><dd>' + amt(f.contrib) + '</dd></div><div><dt>理專</dt><dd>' + f.rm + '</dd></div></dl></div></section>';
  };

  /* ------------------------------------------------------------ 會員明細 */

  MS.R.detailHead = function () {
    var p = person(state.cust);
    return '<div class="ms-toolbar"><button class="ms-back" type="button" data-set="screen=main" data-noactive>' + (cfg.page === 'family' ? '返回家庭會員' : '返回個人會員列表') + '</button></div>' +
      '<div class="ms-namecard"><span class="avatar">' + initial(p.name) + '</span><div><h1>' + p.name + '</h1><div class="ms-namecard__meta"><span style="font-family:var(--font-mono)">' + p.id + '</span><span>歸屬理專 ' + p.rm + '</span><span>資料更新日期 ' + DATA_DATE + '</span></div></div>' +
      '<div class="ms-namecard__actions"><a class="btn btn--secondary btn--sm" href="chatbot.html">個人 360 →</a></div></div>';
  };

  MS.R.detail = function () {
    var p = person(state.cust);
    if (state.dtab === 'family') {
      var f = state.fam && state.fam !== 'none' ? family(state.fam) : familyOf(p);
      if (!f) return '<div class="card mr-card"><div class="mr-empty" style="padding:var(--space-8)"><strong style="display:block;color:var(--color-text-strong);margin-bottom:4px">此顧客尚未加入家庭會員</strong>非家庭會員不顯示家庭成員與資格檢核。<br><span class="mr-muted">家庭會員申請表單規格待補。</span></div></div>';
      return familyDetailA(f);
    }
    return personDetailA(p);
  };

  /* 頭條：一句話說明等級與差距＋進度條＋升降提醒（A / B 共用；12/01 決議 A 改用 B 的呈現） */
  function personHero(p) {
    var nx = NEXT[p.lv];
    var lead;
    if (p.lv === '非會員') lead = '目前為 <b>非會員</b>，因<span class="is-down">卡控名單</span>排除於會員計算範圍。';
    else if (p.lv === '極致') lead = '目前為 <b>極致理財會員</b>，保護截止日 ' + p.special.until + ' 前維持原等級。';
    else if (DEAL_TH[nx]) lead = '目前為 <b>' + p.lv + '</b>，近兩個月往來總額 <b>' + fmt(p.deal[1]) + ' 萬</b>，距 ' + nx + ' 門檻 ' + fmt(DEAL_TH[nx]) + ' 萬尚差 <b>' + fmt(DEAL_TH[nx] - p.deal[1]) + ' 萬</b>' + (CONTRIB_AVG[nx] && p.contrib != null ? '，或貢獻價值再增加 <b>' + (Math.round((CONTRIB_AVG[nx] - p.contrib) * 10) / 10) + ' 萬</b>' : '') + '。';
    else lead = '目前為 <b>' + p.lv + '</b>（最高等級），近兩個月往來總額 <b>' + fmt(p.deal[1]) + ' 萬</b>。';
    return '<div class="ms-hero" style="margin-bottom:var(--space-5)"><p class="ms-hero__lead">' + lead + '</p><p class="ms-hero__sub">會員等級 ' + lv(p.lv) + '・入會 ' + p.join + '・近一次升降等 ' + p.last + '・本次異動 ' + chg(p.chg) + '・資料更新 ' + DATA_DATE + '</p>' +
      '<div class="ms-tier-wrap">' + personTier(p) + '</div>' + banner(remindFor(p)) + '</div>';
  }

  function familyHero(f) {
    var nx = NEXT[f.lv];
    var lead = f.protect ? '<b>' + f.headName + ' 家</b>為 <b>極致家庭</b>，保護截止日 ' + f.protect + ' 前維持原等級。'
      : '<b>' + f.headName + ' 家</b>目前為 <b>' + f.lv + '</b>，家庭往來總額 <b>' + fmt(f.deal[1]) + ' 萬</b>' + (DEAL_TH[nx] ? '，距 ' + nx + ' 門檻 ' + fmt(DEAL_TH[nx]) + ' 萬尚差 <b>' + fmt(DEAL_TH[nx] - f.deal[1]) + ' 萬</b>' : '') + '。';
    return '<div class="ms-hero" style="margin-bottom:var(--space-5)"><p class="ms-hero__lead">' + lead + '</p><p class="ms-hero__sub">家庭會員等級 ' + lv(f.lv) + '・入會 ' + f.join + '・近一次升降等 ' + f.last + '・本次異動 ' + chg(f.chg) + '・理專 ' + f.rm + '・資料更新 ' + DATA_DATE + '</p>' +
      '<div class="ms-tier-wrap">' + familyTier(f) + '</div>' + banner(familyRemind(f)) + '</div>';
  }

  function typeBadge(t) {
    return '<span class="badge badge--plain badge--' + ({ '升等': 'published', '降等': 'error', '退會': 'archived', '上傳名單': 'info', '入會': 'published' }[t] || 'draft') + '">' + t + '</span>';
  }

  // A 版明細：該顧客／家庭的異動歷程（精簡表，連到異動歷程分頁看完整欄位）
  function historyCard(rows, title, family, key) {
    var href = 'member-history.html?' + (family ? 'hmode=household&head=' : 'hmode=individual&cid=') + key;
    var link = '<a class="mr-link" href="' + href + '">查看完整異動歷程 →</a>';
    return '<section class="card mr-card"><div class="mr-card__head"><h2>' + title + '</h2>' + link + '</div>' +
      (rows.length ? '<div class="ms-wide"><table class="mr-table"><thead><tr><th>異動日期</th><th>異動類型</th>' + (family ? '<th>成員</th>' : '') + '<th>等級（前 → 後）</th><th>異動原因</th><th>異動來源</th></tr></thead><tbody>' +
        rows.map(function (h) {
          return '<tr><td>' + h.date + '</td><td>' + typeBadge(h.type) + '</td>' + (family ? '<td>' + h.name + ' <small class="mr-muted">' + h.rel + '</small></td>' : '') + '<td>' + lvPair(h.from, h.to) + '</td><td>' + h.reason + '</td><td>' + h.src + (h.app ? '<br><small class="mr-muted">' + h.app + '</small>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<div class="mr-empty">尚無異動紀錄</div>') + '</section>';
  }

  function personDetailA(p) {
    return personHero(p) +
      '<div class="ms-grid2"><section class="card mr-card"><div class="mr-card__head"><h2>會員資格檢核</h2><p>資料更新日期 ' + DATA_DATE + '（每月更新）</p></div><div class="mr-card__body">' + personQuals(p) + '</div></section>' +
      historyCard(HIST_IND.filter(function (h) { return h.cid === p.id; }), '異動歷程', false, p.id) + '</div>';
  }

  function familyRemind(f) {
    if (f.protect) return { sev: 'info', icon: 'i', html: '<strong>極致家庭保護中</strong>：保護截止日 ' + f.protect + ' 前維持原等級（1-維持原等級）。' };
    if (f.chg === 'down') return { sev: 'warn', icon: '!', html: '<strong>本月降等</strong>：家庭往來總額與家庭貢獻價值連續 6 個月低於家庭會員5門檻，' + f.last + ' 降為' + f.lv + '。' };
    if (f.chg === 'up') return { sev: 'ok', icon: '▲', html: '<strong>本月升等</strong>：' + f.last + ' 升等為' + f.lv + '。' };
    return null;
  }

  // 家庭會員申請入口（12/02）：家庭會員頁直接開表單；其他頁連到家庭會員頁
  // 12/07：加「補件」（補文件，見 family-supp.js）；極致家庭保護期內不提供編輯／取消，但可補件
  function familyActions(f) {
    if (cfg.page === 'family') {
      return '<div style="display:flex;gap:var(--space-2)"><button class="btn btn--secondary btn--sm" type="button" data-action="fs-new" data-fam="' + f.key + '">補件</button>' +
        (f.protect ? '' : '<button class="btn btn--secondary btn--sm" type="button" data-action="fa-edit-family" data-fam="' + f.key + '">編輯成員</button><button class="btn btn--ghost btn--sm" type="button" data-action="fa-cancel-family" data-fam="' + f.key + '">取消家庭會員</button>') + '</div>';
    }
    var base = 'family-member.html?screen=form&fam=' + f.key + '&fmode=';
    return '<div style="display:flex;gap:var(--space-2)"><a class="btn btn--secondary btn--sm" href="family-member.html?screen=supp&fam=' + f.key + '">補件</a>' +
      (f.protect ? '' : '<a class="btn btn--secondary btn--sm" href="' + base + 'edit">編輯成員</a><a class="btn btn--ghost btn--sm" href="' + base + 'cancel">取消家庭會員</a>') + '</div>';
  }

  function familyDetailA(f) {
    var totalAum = f.members.reduce(function (s, m) { return s + m.aum; }, 0);
    var big = function (n) { return fmt(n) + '<small> 萬</small>'; };
    // 12/01 決議：家庭合計放在成員表上方、放大呈現
    var totals = '<dl class="ms-totals"><div class="is-key"><dt>家庭往來總額（AuM + 40% LuM）</dt><dd>' + big(f.deal[1]) + '</dd></div>' +
      '<div><dt>家庭 AuM 合計</dt><dd>' + big(totalAum) + '</dd></div>' +
      '<div><dt>家庭貢獻價值</dt><dd>' + big(f.contrib) + (f.rate != null ? ' <span style="font-size:var(--text-sm)">' + rate(f.rate) + '</span>' : '') + '</dd></div>' +
      '<div><dt>成員數・家庭等級</dt><dd>' + f.members.length + '<small> 人</small> <span style="font-size:var(--text-sm);vertical-align:middle">' + lv(f.lv) + '</span></dd></div></dl>';
    return familyHero(f) +
      '<section class="card mr-card"><div class="mr-card__head"><div><h2>家庭成員資產概況</h2><p>主戶 ' + f.headName + '・' + f.no + '・理專 ' + f.rm + '・2026/10</p></div>' + familyActions(f) + '</div>' + totals +
      '<div class="mr-table-wrap"><table class="mr-table"><thead><tr><th>家庭成員</th><th class="is-num">AuM</th><th class="is-num">往來總額</th><th class="is-num">佔家庭往來</th><th class="is-num">個人貢獻價值</th><th>個人會員等級</th><th class="is-num"></th></tr></thead><tbody>' +
      f.members.map(function (m) {
        return '<tr><td><span class="ms-person"><span class="avatar">' + initial(m.name) + '</span><span><b>' + m.name + (m.rel === '主戶' ? '<span class="ms-person__head">主戶</span>' : '') + '</b><small>' + m.rel + '</small></span></span></td>' +
          '<td class="is-num"><span class="ms-amt"><small>TWD</small> ' + fmt(m.aum) + '<small>萬</small></span></td><td class="is-num"><span class="ms-amt"><small>TWD</small> ' + fmt(m.deal) + '<small>萬</small></span></td><td class="is-num">' + pct(m.deal, f.deal[1]) + '%</td><td class="is-num">' + amt(m.contrib) + '</td><td>' + lv(m.lv) + '</td>' +
          '<td class="is-num"><a class="mr-link" href="chatbot.html">查看 Profile →</a></td></tr>';
      }).join('') + '</tbody></table></div></section>' +
      '<div class="ms-grid2"><section class="card mr-card"><div class="mr-card__head"><h2>家庭會員資格檢核</h2><p>資料更新日期 ' + DATA_DATE + '</p></div><div class="mr-card__body">' + familyQuals(f) + '</div></section>' +
      historyCard(HIST_FAM.filter(function (h) { return h.fno === f.no; }), '家庭異動歷程', true, f.headId) + '</div>';
  }

  /* ------------------------------------------------------------ 動作 */

  function toast(msg, isError) {
    var t = document.querySelector('.mr-toast');
    if (!t) { t = document.createElement('div'); t.className = 'mr-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.toggle('is-error', !!isError);
    t.classList.add('is-shown');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.classList.remove('is-shown'); }, 2400);
  }
  MS.toast = toast;

  function openDialog(id) { var d = document.getElementById(id); if (d && d.showModal) { MS.render(); d.showModal(); } }

  document.addEventListener('click', function (e) {
    var t;
    if ((t = e.target.closest('[data-proto-collapse]'))) { t.closest('.proto-controls').classList.toggle('is-collapsed'); return; }
    if ((t = e.target.closest('[data-action]'))) {
      var a = t.getAttribute('data-action');
      // 其他模組（member-upload.js）註冊的動作
      if (MS.actions[a]) { MS.actions[a](t, e); return; }
      if (a === 'more') { var rest = t.nextElementSibling; rest.hidden = !rest.hidden; t.textContent = rest.hidden ? t.textContent.replace('收合', '+') : '收合'; return; }
      if (a === 'export') { document.getElementById('dlg-export').close(); toast('已產生報表（示意）'); return; }
      if (a === 'toast') { toast(t.getAttribute('data-msg')); return; }
      return;
    }
    if ((t = e.target.closest('[data-open]'))) { openDialog(t.getAttribute('data-open')); return; }
    if ((t = e.target.closest('[data-close]'))) { t.closest('dialog').close(); return; }
    if ((t = e.target.closest('[data-set]'))) {
      var inner = e.target.closest('button, a, input, select, textarea, label');
      if (inner && inner !== t && !inner.hasAttribute('data-set')) return;
      e.preventDefault();
      if (t.getAttribute('data-set').indexOf('screen=') !== -1) window.scrollTo(0, 0);
      set(t.getAttribute('data-set'));
    }
  });

  /* ------------------------------------------------------------ 共用對話框 */

  function injectHtml(html) {
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
  }
  MS.injectHtml = injectHtml;

  function injectDialogs() {
    if (cfg.page !== 'individual' && cfg.page !== 'family') return;
    var exportCols = cfg.page === 'individual'
      ? ['顧客姓名', '顧客ID', '會員等級', '入會日期', '近一次升降等日期', '本次異動', '近兩月往來總額', '近36月貢獻價值', '達成率', '特殊名單', '特殊名單迄日', '歸屬理專']
      : ['主戶姓名', '主戶ID', '家庭系統編號', '家庭會員等級', '成員數', '入會日期', '近一次升降等日期', '本次異動', '家庭往來總額', '家庭貢獻價值', '達成率', '理專'];
    injectHtml(
      '<dialog class="ms-dialog" id="dlg-export"><div class="ms-dialog__head"><h2>匯出報表</h2><p>依目前查詢條件匯出，可選擇欄位。</p></div><div class="ms-dialog__body"><div class="ms-cols">' +
      exportCols.map(function (c) { return '<label><input class="check" type="checkbox" checked>' + c + '</label>'; }).join('') +
      '</div><div style="display:flex;gap:var(--space-4);font-size:var(--text-sm)"><label><input class="radio" type="radio" name="fmt" checked> .xlsx</label><label><input class="radio" type="radio" name="fmt"> .csv</label></div></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--primary" type="button" data-action="export">匯出</button></div></dialog>');
  }

  /* ------------------------------------------------------------ 給其他模組用 */

  MS.h = {
    qsa: qsa, fmt: fmt, amt: amt, pct: pct, initial: initial, lv: lv, lvPair: lvPair, chg: chg, who: who, rate: rate, special: special,
    toast: toast, openDialog: openDialog, typeBadge: typeBadge
  };
  MS.cfg = function () { return cfg; };

  /* ------------------------------------------------------------ 初始化 */

  MS.init = function (options) {
    cfg = options;
    document.addEventListener('DOMContentLoaded', function () {
      injectDialogs();
      MS.initHooks.forEach(function (fn) { fn(cfg, state); });
      qsa('[data-set][data-default]').forEach(function (el) {
        el.getAttribute('data-set').split(';').forEach(function (pair) { var p = pair.split('='); state[p[0]] = p[1]; });
      });
      Object.keys(options.defaults || {}).forEach(function (k) { if (state[k] == null) state[k] = options.defaults[k]; });
      new URLSearchParams(location.search).forEach(function (v, k) { state[k] = v; });
      MS.setHooks.forEach(function (fn) { fn('init', null, state); });
      render();
    });
  };
})();
