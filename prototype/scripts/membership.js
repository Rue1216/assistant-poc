/* ==========================================================================
   會員經營・個人會員 / 家庭會員 原型共用邏輯（individual-member-a/b、family-member-a/b）
   只為原型示意，Vue 版不沿用（狀態改由 route / store 負責）。

   - data-set="key=value;key2=value2"：點擊後設定狀態，同步寫到 <body data-key>
   - data-if="key=v1|v2&key2!=v3"：條件全部成立才顯示
   - data-render="name"：每次狀態改變時以 MS.R[name] 重新產生內容
   - data-action / data-open / data-close：按鈕行為、開關 <dialog>
   - URL 參數（?tab=upload&screen=doc）會覆蓋 data-default
   ========================================================================== */

(function () {
  var MS = (window.MS = { R: {}, picked: {}, filter: 'all', expanded: {} });
  var cfg = { page: 'individual', variant: 'a' };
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
    { key: 'A', name: '王大明', id: 'A123***789', lv: '會員4', join: '2025/01/01', last: '2026/10/01', chg: 'up', deal: [1250, 1280], contrib: 31.2, special: null, rm: '林怡君', aum: 1050, lum: 575 },
    { key: 'B', name: '陳美玲', id: 'B223***456', lv: '會員3', join: '2025/01/01', last: '2026/11/01', chg: 'down', deal: [270, 260], contrib: 9.1, special: null, rm: '陳志豪', aum: 240, lum: 50 },
    { key: 'C', name: '李志強', id: 'C101***321', lv: '會員5', join: '2025/01/01', last: '2025/01/01', chg: 'none', deal: [3380, 3450], contrib: 72.4, special: null, rm: '林怡君', aum: 3100, lum: 875 },
    { key: 'D', name: '張雅婷', id: 'D202***654', lv: '會員2', join: '2025/04/01', last: '2025/04/01', chg: 'none', deal: [118, 120], contrib: null, special: null, rm: '黃建宏', aum: 120, lum: 0 },
    { key: 'E', name: '林俊傑', id: 'E105***987', lv: '會員4', join: '2025/01/01', last: '2026/06/01', chg: 'none', deal: [940, 910], contrib: 19.8, special: { type: '體驗名單', from: '2026/06/01', until: '2027/11/30', grade: '2-僅可升等' }, rm: '陳志豪', aum: 850, lum: 150 },
    { key: 'F', name: '吳淑芬', id: 'F208***147', lv: '非會員', join: '—', last: '2026/03/15', chg: 'none', deal: [840, 850], contrib: null, special: { type: '卡控名單', from: '2026/03/15', until: '9999/12/31' }, rm: '黃建宏', aum: 850, lum: 0 },
    { key: 'G', name: '周子豪', id: 'G110***258', lv: '極致', join: '2025/01/01', last: '2025/01/01', chg: 'none', deal: [4150, 4200], contrib: 88.0, special: { type: '白名單', from: '2025/01/01', until: '2027/12/31', grade: '1-維持原等級' }, rm: '林怡君', aum: 3900, lum: 750 },
    { key: 'H', name: '許文華', id: 'H221***369', lv: '會員1', join: '2025/01/01', last: '2026/11/01', chg: 'down', deal: [36, 32], contrib: null, special: null, rm: '陳志豪', aum: 32, lum: 0 },
    { key: 'K', name: '鄭家豪', id: 'K103***741', lv: '會員3', join: '2025/02/01', last: '2026/11/01', chg: 'up', deal: [380, 410], contrib: 6.8, special: null, rm: '黃建宏', aum: 330, lum: 200 }
  ];
  PEOPLE.forEach(function (p) {
    p.rate = p.contrib != null && CONTRIB_AVG[p.lv] ? pct(p.contrib, CONTRIB_AVG[p.lv]) : null;
  });
  function person(key) { return PEOPLE.filter(function (p) { return p.key === key || p.id === key; })[0] || PEOPLE[0]; }

  // 家庭會員（成員順序 = 主戶在前）
  var FAMILIES = [
    { key: 'F1', no: 'FM-000123', head: 'A', lv: '家庭會員4', join: '2025/03/01', last: '2025/03/01', chg: 'none', deal: [2580, 2640], contrib: 58.4, rm: '林怡君',
      members: [
        { name: '王大明', rel: '主戶', id: 'A123***789', aum: 1050, deal: 1280, contrib: 31.2, lv: '會員4' },
        { name: '王林秀英', rel: '配偶', id: 'B220***135', aum: 820, deal: 860, contrib: 18.1, lv: '會員3' },
        { name: '王小安', rel: '父子', id: 'A131***246', aum: 480, deal: 500, contrib: 9.1, lv: '會員3' }
      ] },
    { key: 'F2', no: 'FM-000087', head: 'C', lv: '家庭會員5', join: '2025/01/01', last: '2026/11/01', chg: 'up', deal: [7600, 7820], contrib: 168.5, rm: '林怡君',
      members: [
        { name: '李志強', rel: '主戶', id: 'C101***321', aum: 3100, deal: 3450, contrib: 72.4, lv: '會員5' },
        { name: '李黃美惠', rel: '配偶', id: 'D211***864', aum: 2200, deal: 2400, contrib: 51.0, lv: '會員4' },
        { name: '李宗憲', rel: '父子', id: 'C120***975', aum: 1100, deal: 1250, contrib: 30.6, lv: '會員4' },
        { name: '李宜庭', rel: '父女', id: 'C221***357', aum: 650, deal: 720, contrib: 14.5, lv: '會員3' }
      ] },
    { key: 'F3', no: 'FM-000140', head: 'G', lv: '極致家庭', join: '2025/01/01', last: '2025/01/01', chg: 'none', deal: [4850, 4900], contrib: 101.2, rm: '林怡君', protect: '2027/12/31',
      members: [
        { name: '周子豪', rel: '主戶', id: 'G110***258', aum: 3900, deal: 4200, contrib: 88.0, lv: '極致' },
        { name: '周李明珠', rel: '配偶', id: 'G220***147', aum: 650, deal: 700, contrib: 13.2, lv: '會員3' }
      ] },
    { key: 'F4', no: 'FM-000102', head: 'L', headName: '黃志明', headId: 'L104***852', lv: '家庭會員4', join: '2025/01/01', last: '2026/11/01', chg: 'down', deal: [1950, 1880], contrib: 49.0, rm: '陳志豪',
      members: [
        { name: '黃志明', rel: '主戶', id: 'L104***852', aum: 1100, deal: 1180, contrib: 30.5, lv: '會員4' },
        { name: '黃陳淑惠', rel: '配偶', id: 'L203***741', aum: 640, deal: 700, contrib: 18.5, lv: '會員3' }
      ] },
    { key: 'F5', no: 'FM-000156', head: 'M', headName: '蔡宜蓁', headId: 'M209***963', lv: '家庭會員4', join: '2025/06/01', last: '2025/06/01', chg: 'none', deal: [2300, 2350], contrib: 55.2, rm: '黃建宏',
      members: [
        { name: '蔡宜蓁', rel: '主戶', id: 'M209***963', aum: 900, deal: 980, contrib: 21.0, lv: '會員3' },
        { name: '蔡明哲', rel: '配偶', id: 'M108***258', aum: 620, deal: 700, contrib: 16.2, lv: '會員3' },
        { name: '蔡承恩', rel: '母子', id: 'M130***369', aum: 260, deal: 300, contrib: 7.4, lv: '會員3' },
        { name: '蔡承瑜', rel: '母女', id: 'M231***470', aum: 180, deal: 210, contrib: 6.1, lv: '會員2' },
        { name: '林秀蘭', rel: '其他', id: 'M250***581', aum: 150, deal: 160, contrib: 4.5, lv: '會員2' }
      ] }
  ];
  FAMILIES.forEach(function (f) {
    f.headName = f.headName || f.members[0].name;
    f.headId = f.headId || f.members[0].id;
    f.rate = CONTRIB_AVG[f.lv] ? pct(f.contrib, CONTRIB_AVG[f.lv]) : null;
  });
  function familyOf(p) { return FAMILIES.filter(function (f) { return f.members.some(function (m) { return m.id === p.id; }); })[0]; }
  function family(key) { return FAMILIES.filter(function (f) { return f.key === key; })[0] || FAMILIES[0]; }

  // 上傳案件
  var CASES = {
    individual: [
      { no: 'APP-202611-012', type: '個人會員', date: '2026/11/30', by: '10512 王小明', n: 14, status: '暫存中', rel: '—', doc: 'upload', ds: 'err' },
      { no: 'APP-202611-010', type: '個人會員', date: '2026/11/28', by: '10512 王小明', n: 6, status: '覆核中', rel: '—', doc: 'review' },
      { no: 'APP-202611-008', type: '個人會員', date: '2026/11/26', by: '10512 王小明', n: 3, status: '退回經辦', rel: '—', doc: 'upload', ds: 'ok' },
      { no: 'APP-202611-005', type: '個人會員', date: '2026/11/20', by: '10533 林怡君', n: 120, status: '已生效', rel: '2026/11/21', doc: 'review' },
      { no: 'APP-202611-002', type: '個人會員', date: '2026/11/05', by: '10512 王小明', n: 2, status: '取消', rel: '—', doc: 'review' }
    ],
    family: [
      { no: 'APP-202611-013', type: '家庭會員補件', date: '2026/11/30', by: '10512 王小明', n: 3, status: '暫存中', rel: '—', doc: 'upload', ds: 'err', ut: 'supp' },
      { no: 'APP-202611-011', type: '家庭會員', date: '2026/11/29', by: '10512 王小明', n: 12, status: '暫存中', rel: '—', doc: 'upload', ds: 'err', ut: 'family' },
      { no: 'APP-202611-007', type: '家庭會員', date: '2026/11/25', by: '10512 王小明', n: 6, status: '覆核中', rel: '—', doc: 'review', ut: 'family' },
      { no: 'APP-202607-009', type: '家庭會員補件', date: '2026/07/28', by: '10533 林怡君', n: 1, status: '已生效', rel: '2026/08/01', doc: 'review', ut: 'supp' },
      { no: 'APP-202611-004', type: '家庭會員', date: '2026/11/18', by: '10533 林怡君', n: 8, status: '已生效', rel: '2026/11/19', doc: 'review', ut: 'family' }
    ]
  };
  var STATUS_BADGE = { '暫存中': 'draft', '覆核中': 'info', '退回經辦': 'error', '已生效': 'published', '取消': 'archived' };

  // 上傳檢核結果：checks = [{ sev, msg, cell }]；sev：err / pick / warn / ok
  var ROWS_IND = [
    { id: 'r1', cid: 'A123***789', name: '王大明', birth: '1980/03/12', from: '會員4', to: '會員5', list: '2-白名單', grade: '2-僅可升等', until: '2027/12/31', note: '2027/12月潛力名單', checks: [] },
    { id: 'r2', cid: 'B223***456', name: '陳美玲', birth: '1985/07/30', from: '會員3', to: '會員4', list: '2-白名單', grade: '2-僅可升等', until: '2027/12/31', note: '', checks: [{ sev: 'warn', msg: '顧客存在其他有效白名單' }] },
    { id: 'r3', cid: 'C101***321', name: '李志強', birth: '1972/11/02', from: '會員5', to: '會員4', list: '2-白名單', grade: '1-維持原等級', until: '2027/06/30', note: '專案調整', checks: [{ sev: 'warn', msg: '顧客目前會員等級高於上傳會員等級', cell: 'lv' }] },
    { id: 'r4', cid: 'D202***654', name: '張雅婷', birth: '1990/01/15', from: '會員2', to: '會員3', list: '2-白名單', grade: '2-僅可升等', until: '', note: '', checks: [{ sev: 'warn', msg: '請確認是否設定會員資格保護截止日', cell: 'until' }] },
    { id: 'r5', cid: 'F208***147', name: '吳淑芬', birth: '1979/05/21', from: '非會員', to: '非會員', list: '1-卡控名單', grade: '1-維持原等級', until: '2028/01/01', note: '顧客 11/6 申請不加入會員', checks: [{ sev: 'warn', msg: '會員資格保護截止日由系統自動帶入9999/12/31' }] },
    { id: 'r6', cid: 'P120***555', name: '', birth: '1988/08/08', from: '', to: '會員3', list: '2-白名單', grade: '2-僅可升等', until: '2027/12/31', note: '', checks: [{ sev: 'err', msg: '查無本行顧客資料', cell: 'cid' }] },
    { id: 'r7', cid: 'Q211***666', name: '趙子龍', birth: '1966/02/14', from: '會員1', to: '會員4', list: '2-白名單', grade: '2-僅可升等', until: '2027/12/31', note: '', checks: [{ sev: 'err', msg: '顧客符合白名單阻擋條件:死亡' }] },
    { id: 'r8', cid: 'R102***777', name: '錢佳蓉', birth: '1993/09/09', from: '會員2', to: '會員3', list: '1-卡控名單', grade: '2-僅可升等', until: '', note: '', checks: [{ sev: 'err', msg: '卡控名單之會員註記僅能為Z-非大個金會員', cell: 'lv' }, { sev: 'err', msg: '卡控名單，會員升降等資格欄位僅能設定1-維持原等級', cell: 'grade' }] },
    { id: 'r9', cid: 'G110***258', name: '周子豪', birth: '1975/12/01', from: '極致', to: '極致', list: '2-白名單', grade: '1-維持原等級', until: '', note: '極致會員', checks: [{ sev: 'err', msg: '極致會員須設定會員資格保護日', cell: 'until' }] },
    { id: 'r10', cid: 'S203***888', name: '孫立人', birth: '1982/13/40', from: '會員2', to: '會員3', list: '2-白名單', grade: '2-僅可升等', until: '2027/12/31', note: '', checks: [{ sev: 'err', msg: '「顧客生日」格式錯誤', cell: 'birth' }] },
    { id: 'r11', cid: 'T106***999', name: '李小華', birth: '1991/04/04', from: '會員3', to: '會員4', list: '2-白名單', grade: '2-僅可升等', until: '2027/12/31', note: '', checks: [{ sev: 'err', msg: 'T106***999尚有其他人工上傳名單或家庭會員案件未結案' }] },
    { id: 'r12', cid: 'U115***111', name: '林志明／林志銘', birth: '1987/10/10', from: '會員2', to: '會員3', list: '2-白名單', grade: '2-僅可升等', until: '2027/12/31', note: '', pick: 'cip',
      options: [{ v: 'U1', label: '林志明', sub: 'CIP 00182736・會員2・信義分行' }, { v: 'U2', label: '林志銘', sub: 'CIP 00918273・會員1・板橋分行' }],
      checks: [{ sev: 'pick', msg: '對應多筆 CIP 顧客資料，請選擇本次要修改之顧客' }] },
    { id: 'r13', cid: 'V208***222', name: '黃美華', birth: '1995/06/06', from: '會員2', to: '會員3', list: '2-白名單', grade: '2-僅可升等', until: '2027/06/30', note: '第 13 列', pick: 'dup', dupOf: 'd1', checks: [{ sev: 'pick', msg: '同一檔案中顧客重複，請選擇生效資料（訊息待提供）' }] },
    { id: 'r14', cid: 'V208***222', name: '黃美華', birth: '1995/06/06', from: '會員2', to: '會員4', list: '2-白名單', grade: '2-僅可升等', until: '2027/12/31', note: '第 14 列', pick: 'dup', dupOf: 'd1', checks: [{ sev: 'pick', msg: '同一檔案中顧客重複，請選擇生效資料（訊息待提供）' }] }
  ];

  // 家庭會員上傳：groups[].checks = 家庭層級檢核
  var FAM_UPLOAD = [
    { no: '0001', checks: [{ sev: 'warn', msg: '提醒：更新既有家庭戶須上傳完整家庭成員資料' }], rows: [
      { id: 'f1', cid: 'A123***789', name: '王大明', birth: '1980/03/12', rel: '主戶', from: '家庭會員4', to: '家庭會員5', grade: '2-僅可升等', until: '2027/12/31', rm: '林怡君', checks: [] },
      { id: 'f2', cid: 'B220***135', name: '王林秀英', birth: '1982/06/18', rel: '配偶', from: '家庭會員4', to: '家庭會員5', grade: '2-僅可升等', until: '2027/12/31', rm: '林怡君', checks: [{ sev: 'warn', msg: '顧客存在其他有效白名單' }] },
      { id: 'f3', cid: 'A131***246', name: '王小安', birth: '2008/01/09', rel: '父子', from: '家庭會員4', to: '家庭會員5', grade: '2-僅可升等', until: '2027/12/31', rm: '林怡君', checks: [] }
    ] },
    { no: '0002', checks: [{ sev: 'err', msg: '同一家庭須有且僅有一位主戶', cell: 'rel' }, { sev: 'err', msg: '同一家庭之家庭成員須歸屬同一理專', cell: 'rm' }], rows: [
      { id: 'f4', cid: 'N104***333', name: '何俊宏', birth: '1970/09/01', rel: '主戶', from: '非家庭會員', to: '家庭會員4', grade: '2-僅可升等', until: '', rm: '陳志豪', checks: [{ sev: 'warn', msg: '請確認是否設定會員資格保護截止日', cell: 'until' }] },
      { id: 'f5', cid: 'N205***444', name: '何陳雅文', birth: '1972/02/27', rel: '主戶', from: '非家庭會員', to: '家庭會員4', grade: '2-僅可升等', until: '', rm: '陳志豪', checks: [{ sev: 'warn', msg: '請確認是否設定會員資格保護截止日', cell: 'until' }] },
      { id: 'f6', cid: 'N130***555', name: '何柏翰', birth: '2001/11/30', rel: '父子', from: '非家庭會員', to: '家庭會員4', grade: '2-僅可升等', until: '', rm: '黃建宏', checks: [{ sev: 'warn', msg: '請確認是否設定會員資格保護截止日', cell: 'until' }] }
    ] },
    { no: '0003', checks: [], rows: [
      { id: 'f7', cid: 'P118***666', name: '高志遠', birth: '1965/04/04', rel: '主戶', from: '非家庭會員', to: '極致家庭', code: 'V', grade: '1-維持原等級', until: '', rm: '林怡君', checks: [{ sev: 'err', msg: '極致會員/極致家庭成員須設定會員資格保護截止日', cell: 'until' }] },
      { id: 'f8', cid: 'P219***777', name: '高林玉珍', birth: '1967/08/15', rel: '配偶', from: '非家庭會員', to: '極致家庭', code: 'W', grade: '1-維持原等級', until: '', rm: '林怡君', checks: [{ sev: 'err', msg: '極致會員/極致家庭成員須設定會員資格保護截止日', cell: 'until' }] }
    ] },
    { no: '0004', checks: [{ sev: 'err', msg: '家庭成員人數須至少2人' }], rows: [
      { id: 'f9', cid: 'K103***741', name: '鄭家豪', birth: '1984/05/05', rel: '主戶', from: '非家庭會員', to: '家庭會員4', grade: '2-僅可升等', until: '2027/12/31', rm: '黃建宏', checks: [] }
    ] },
    { no: '0005', checks: [], rows: [
      { id: 'f10', cid: 'Q106***888', name: '游文彬', birth: '1978/10/21', rel: '主戶', from: '非家庭會員', to: '家庭會員4', grade: '2-僅可升等', until: '2027/12/31', rm: '黃建宏', checks: [] },
      { id: 'f11', cid: 'Q207***999', name: '游林佩君／游林佩珺', birth: '1980/12/12', rel: '配偶', from: '非家庭會員', to: '家庭會員4', grade: '2-僅可升等', until: '2027/12/31', rm: '黃建宏', pick: 'cip',
        options: [{ v: 'Q1', label: '游林佩君', sub: 'CIP 00456123・會員3・東門分行' }, { v: 'Q2', label: '游林佩珺', sub: 'CIP 00789456・非會員・中壢分行' }],
        checks: [{ sev: 'pick', msg: '對應多筆 CIP 顧客資料，請選擇本次要修改之顧客' }] },
      { id: 'f12', cid: 'Q130***111', name: '游承翰', birth: '2005/03/03', rel: '父子', from: '非家庭會員', to: '家庭會員4', grade: '2-僅可升等', until: '2027/12/31', rm: '黃建宏', checks: [] }
    ] }
  ];

  // 家庭會員補件：既有成員由系統帶入（唯讀），只上傳新增成員
  var SUPP_UPLOAD = [
    { no: 'A123***789', family: 'F1', checks: [], rows: [
      { id: 's1', cid: 'A232***468', name: '王小晴', birth: '2010/09/18', rel: '父女', rm: '林怡君', checks: [] }
    ] },
    { no: 'C101***321', family: 'F2', checks: [{ sev: 'err', msg: '同一家庭之家庭成員須歸屬同一理專', cell: 'rm' }], rows: [
      { id: 's2', cid: 'C133***579', name: '李宗翰', birth: '2003/02/11', rel: '父子', rm: '黃建宏', checks: [] }
    ] },
    { no: 'X999***000', family: null, checks: [{ sev: 'err', msg: '主戶ID查無已生效之家庭戶（訊息待提供）', cell: 'head' }], rows: [
      { id: 's3', cid: 'Y288***135', name: '江佩玲', birth: '1999/07/07', rel: '配偶', rm: '陳志豪', checks: [] }
    ] }
  ];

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

  MS.data = { PEOPLE: PEOPLE, FAMILIES: FAMILIES, CASES: CASES, ROWS_IND: ROWS_IND, FAM_UPLOAD: FAM_UPLOAD, SUPP_UPLOAD: SUPP_UPLOAD };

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
      if (p[0] === 'docstate' || p[0] === 'doc' || p[0] === 'ut') { MS.filter = 'all'; }
      if (p[0] === 'docstate' && p[1] === 'err') MS.picked = {};
      if (p[0] === 'docstate') state.wstep = 'result';
    });
    render();
  }
  MS.set = set;
  MS.state = state;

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

  MS.R.memberTable = function () {
    if (cfg.page === 'individual') {
      return '<table class="mr-table ms-sticky"><thead><tr><th>顧客</th><th>會員等級</th><th>入會日期</th><th>近一次升降等</th><th>本次異動</th><th class="is-num">近兩月往來總額</th><th class="is-num">近36月貢獻價值</th><th class="is-num">達成率</th><th>特殊名單</th><th>歸屬理專</th><th class="is-num">操作</th></tr></thead><tbody>' +
        PEOPLE.map(function (p) {
          var open = cfg.variant === 'b' ? 'drawer=' + p.key : 'screen=detail;cust=' + p.key + ';dtab=personal';
          var active = cfg.variant === 'b' && state.drawer === p.key ? ' is-active' : '';
          return '<tr class="is-clickable' + active + '" data-set="' + open + '" data-noactive><td>' + who(p.name, p.id) + '</td><td>' + lv(p.lv) + '</td><td>' + p.join + '</td><td>' + p.last + '</td><td>' + chg(p.chg) + '</td>' +
            '<td class="is-num">' + amt(p.deal[1]) + '</td><td class="is-num">' + amt(p.contrib) + '</td><td class="is-num">' + rate(p.rate) + '</td><td>' + special(p.special) + '</td><td>' + p.rm + '</td>' +
            '<td class="is-num"><button class="btn btn--secondary btn--sm" type="button" data-set="screen=detail;cust=' + p.key + ';dtab=personal;drawer=none" data-noactive>明細</button></td></tr>';
        }).join('') + '</tbody></table>';
    }
    // 家庭
    var head = '<table class="mr-table ms-sticky"><thead><tr><th>主戶</th><th>家庭會員等級</th><th class="is-num">成員數</th>' + (cfg.variant === 'b' ? '<th>成員往來佔比</th>' : '') +
      '<th>入會日期</th><th>近一次升降等</th><th>本次異動</th><th class="is-num">家庭往來總額</th><th class="is-num">家庭貢獻價值</th><th class="is-num">達成率</th><th>理專</th><th class="is-num">操作</th></tr></thead><tbody>';
    return head + FAMILIES.map(function (f) {
      var exp = !!MS.expanded[f.key];
      var first = cfg.variant === 'a'
        ? '<td><div style="display:flex;align-items:center;gap:4px"><button class="ms-expander" type="button" data-action="expand" data-key="' + f.key + '" aria-expanded="' + exp + '" aria-label="展開成員">' + (exp ? '▾' : '▸') + '</button>' + who(f.headName, f.headId) + '</div></td>'
        : '<td>' + who(f.headName, f.headId) + '</td>';
      var share = cfg.variant === 'b' ? '<td><span class="ms-mini" title="' + f.members.map(function (m) { return m.name + ' ' + fmt(m.deal) + ' 萬'; }).join('、') + '">' +
        f.members.map(function (m, i) { return '<span class="s' + (i + 1) + '" style="width:' + (m.deal / f.deal[1]) * 100 + '%"></span>'; }).join('') + '</span></td>' : '';
      var open = cfg.variant === 'b' ? 'drawer=' + f.key : 'screen=detail;cust=' + f.head + ';fam=' + f.key + ';dtab=family';
      var row = '<tr class="is-clickable' + (cfg.variant === 'b' && state.drawer === f.key ? ' is-active' : '') + '" data-set="' + open + '" data-noactive>' + first + '<td>' + lv(f.lv) + '</td><td class="is-num">' + f.members.length + '</td>' + share +
        '<td>' + f.join + '</td><td>' + f.last + '</td><td>' + chg(f.chg) + '</td><td class="is-num">' + amt(f.deal[1]) + '</td><td class="is-num">' + amt(f.contrib) + '</td><td class="is-num">' + rate(f.rate) + '</td><td>' + f.rm + '</td>' +
        '<td class="is-num"><button class="btn btn--secondary btn--sm" type="button" data-set="screen=detail;cust=' + f.head + ';fam=' + f.key + ';dtab=family;drawer=none" data-noactive>明細</button></td></tr>';
      if (exp) {
        row += f.members.map(function (m) {
          return '<tr class="ms-sub"><td><span class="ms-person"><span class="avatar">' + initial(m.name) + '</span><span><b>' + m.name + '</b><small>' + m.rel + '・' + m.id + '</small></span></span></td><td>' + lv(m.lv) + '</td><td></td><td colspan="3" class="mr-muted" style="font-size:var(--text-xs)">↖ 個人會員等級</td>' +
            '<td class="is-num">' + amt(m.deal) + '</td><td class="is-num">' + amt(m.contrib) + '</td><td></td><td></td><td></td></tr>';
        }).join('');
      }
      return row;
    }).join('') + '</tbody></table>';
  };

  /* ------------------------------------------------------------ B 版：快速檢視抽屜 */

  MS.R.drawer = function () {
    var k = state.drawer;
    if (!k || k === 'none') return '';
    if (cfg.page === 'individual') {
      var p = person(k);
      var idx = PEOPLE.indexOf(p);
      var prev = PEOPLE[(idx - 1 + PEOPLE.length) % PEOPLE.length].key, next = PEOPLE[(idx + 1) % PEOPLE.length].key;
      return '<aside class="ms-drawer" aria-label="快速檢視"><div class="ms-drawer__head"><span class="avatar">' + initial(p.name) + '</span>' + who(p.name, p.id) + lv(p.lv) +
        '<button class="btn btn--ghost btn--icon" style="margin-left:auto" type="button" data-set="drawer=none" data-noactive aria-label="關閉">✕</button></div>' +
        '<div class="ms-drawer__body"><dl class="mr-info"><div><dt>本次異動</dt><dd>' + chg(p.chg) + '</dd></div><div><dt>入會日期</dt><dd>' + p.join + '</dd></div><div><dt>近一次升降等</dt><dd>' + p.last + '</dd></div><div><dt>歸屬理專</dt><dd>' + p.rm + '</dd></div></dl>' +
        banner(remindFor(p)) + '<div class="ms-tier-wrap">' + personTier(p) + '</div>' + personQuals(p) + '</div>' +
        '<div class="ms-drawer__foot"><div style="display:flex;gap:6px"><button class="btn btn--ghost btn--sm" type="button" data-set="drawer=' + prev + '" data-noactive>↑ 上一位</button><button class="btn btn--ghost btn--sm" type="button" data-set="drawer=' + next + '" data-noactive>↓ 下一位</button></div>' +
        '<button class="btn btn--primary btn--sm" type="button" data-set="screen=detail;cust=' + p.key + ';dtab=personal;drawer=none" data-noactive>完整明細 →</button></div></aside>';
    }
    var f = family(k);
    return '<aside class="ms-drawer" aria-label="快速檢視"><div class="ms-drawer__head"><span class="avatar">' + initial(f.headName) + '</span>' + who(f.headName + ' 家', f.no) + lv(f.lv) +
      '<button class="btn btn--ghost btn--icon" style="margin-left:auto" type="button" data-set="drawer=none" data-noactive aria-label="關閉">✕</button></div>' +
      '<div class="ms-drawer__body"><dl class="mr-info"><div><dt>本次異動</dt><dd>' + chg(f.chg) + '</dd></div><div><dt>成員數</dt><dd>' + f.members.length + ' 人</dd></div><div><dt>入會日期</dt><dd>' + f.join + '</dd></div><div><dt>理專</dt><dd>' + f.rm + '</dd></div></dl>' +
      stackBar(f) + familyQuals(f) + '</div>' +
      '<div class="ms-drawer__foot"><span></span><button class="btn btn--primary btn--sm" type="button" data-set="screen=detail;cust=' + f.head + ';fam=' + f.key + ';dtab=family;drawer=none" data-noactive>完整明細 →</button></div></aside>';
  };

  function stackBar(f) {
    var th = DEAL_TH[f.lv], nx = DEAL_TH[NEXT[f.lv]];
    var max = Math.max(f.deal[1], nx || th || 0) * 1.1;
    var lines = (th ? '<span class="ms-stackbar__line" style="left:' + (th / max) * 100 + '%"><span>保級 ' + fmt(th) + '</span></span>' : '') +
      (nx ? '<span class="ms-stackbar__line" style="left:' + (nx / max) * 100 + '%"><span>升等 ' + fmt(nx) + '</span></span>' : '');
    return '<div style="padding-top:22px"><div class="ms-stackbar" role="img" aria-label="家庭往來總額 ' + fmt(f.deal[1]) + ' 萬，由 ' + f.members.length + ' 位成員組成">' +
      f.members.map(function (m, i) { return '<span class="ms-stackbar__seg s' + (i + 1) + '" style="width:' + (m.deal / max) * 100 + '%" title="' + m.name + ' ' + fmt(m.deal) + ' 萬"></span>'; }).join('') + lines + '</div>' +
      '<div class="ms-legend">' + f.members.map(function (m, i) { return '<span class="s' + (i + 1) + '"><i></i>' + m.name + '（' + m.rel + '）' + fmt(m.deal) + ' 萬・' + pct(m.deal, f.deal[1]) + '%</span>'; }).join('') + '</div></div>';
  }

  /* ------------------------------------------------------------ 名單上傳：案件列表 */

  MS.R.caseTable = function () {
    var sub = state.sub;
    if (sub === 'unlock') {
      var rows = [
        { no: 'UNL-202611-003', unit: '個人金融部', by: '10512 王小明', n: 2, time: '2026/11/29 14:20', status: '暫存中' },
        { no: 'UNL-202611-001', unit: '個人金融部', by: '10533 林怡君', n: 1, time: '2026/11/12 09:05', status: '已生效' }
      ];
      return '<table class="mr-table"><thead><tr><th>系統編號</th><th>申請單位</th><th>經辦人</th><th class="is-num">申請筆數</th><th>申請時間</th><th>狀態</th><th class="is-num">操作</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td class="mr-case">' + r.no + '</td><td>' + r.unit + '</td><td>' + r.by + '</td><td class="is-num">' + r.n + '</td><td>' + r.time + '</td><td><span class="badge badge--' + STATUS_BADGE[r.status] + '">' + r.status + '</span></td>' +
            '<td class="is-num"><button class="btn btn--secondary btn--sm" type="button" data-set="screen=doc;doc=unlock" data-noactive>查看明細</button></td></tr>';
        }).join('') + '</tbody></table>';
    }
    var list = CASES[cfg.page].filter(function (c) {
      if (state.role === 'checker' && sub === 'review') return c.status === '覆核中' || c.status === '已生效';
      return true;
    });
    if (sub === 'review') {
      return '<table class="mr-table"><thead><tr><th>系統編號</th>' + (cfg.page === 'family' ? '<th>申請類型</th>' : '') + '<th>申請單位</th><th>經辦人</th><th class="is-num">申請筆數</th><th>上傳時間</th><th>狀態</th><th class="is-num">操作</th></tr></thead><tbody>' +
        list.filter(function (c) { return c.status === '覆核中' || c.status === '已生效'; }).map(function (c) {
          return '<tr><td class="mr-case">' + c.no + '</td>' + (cfg.page === 'family' ? '<td>' + c.type + '</td>' : '') + '<td>個人金融部</td><td>' + c.by + '</td><td class="is-num">' + c.n + '</td><td>' + c.date + ' 10:12</td><td><span class="badge badge--' + STATUS_BADGE[c.status] + '">' + c.status + '</span></td>' +
            '<td class="is-num"><button class="btn btn--secondary btn--sm" type="button" data-set="screen=doc;doc=review;docstate=ok;relresult=none;ut=' + (c.ut || 'individual') + ';rel=ok" data-noactive>查看明細</button></td></tr>';
        }).join('') + '</tbody></table>';
    }
    return '<table class="mr-table"><thead><tr><th>申請編號</th>' + (cfg.page === 'family' ? '<th>上傳類型</th>' : '') + '<th>申請日期</th><th>上傳人員</th><th class="is-num">筆數</th><th>狀態</th><th>放行日期</th><th class="is-num">操作</th></tr></thead><tbody>' +
      list.map(function (c) {
        var editable = c.status === '暫存中' || c.status === '退回經辦';
        var go = editable ? 'screen=doc;doc=upload;docstate=' + c.ds + ';ut=' + (c.ut || 'individual') + ';returned=' + (c.status === '退回經辦' ? 'y' : 'n') : 'screen=doc;doc=review;docstate=ok;relresult=none;ut=' + (c.ut || 'individual') + ';rel=ok';
        var ops = editable
          ? '<button class="btn btn--secondary btn--sm" type="button" data-set="' + go + '" data-noactive>編輯</button>' + (c.status === '暫存中' ? ' <button class="btn btn--ghost btn--sm" type="button" data-action="toast" data-msg="已刪除暫存案件（示意）">刪除</button>' : '')
          : '<button class="btn btn--secondary btn--sm" type="button" data-set="' + go + '" data-noactive>查看</button>';
        return '<tr><td class="mr-case">' + c.no + '</td>' + (cfg.page === 'family' ? '<td>' + c.type + '</td>' : '') + '<td>' + c.date + '</td><td>' + c.by + '</td><td class="is-num">' + c.n + '</td><td><span class="badge badge--' + STATUS_BADGE[c.status] + '">' + c.status + '</span></td><td>' + c.rel + '</td><td class="is-num">' + ops + '</td></tr>';
      }).join('') + '</tbody></table>';
  };

  /* ------------------------------------------------------------ 名單上傳：檢核結果 */

  var SEV_RANK = { ok: 0, warn: 1, pick: 2, err: 3 };
  var SEV_LABEL = { all: '總筆數', ok: '正確', warn: '提醒', err: '錯誤', pick: '待選擇' };

  function resolveRow(r) {
    // 回傳 { sev, checks, skip }：套用已選擇的重號 / 同檔重複
    if (!r.pick) return { checks: r.checks };
    var choice = MS.picked[r.pick === 'dup' ? r.dupOf : r.id];
    if (!choice && state.docstate === 'ok') choice = r.pick === 'dup' ? ROWS_IND.filter(function (x) { return x.dupOf === r.dupOf; }).slice(-1)[0].id : r.options[0].v;
    if (!choice) return { checks: r.checks };
    if (r.pick === 'dup' && choice !== r.id) return { checks: [{ sev: 'ok', msg: '未選取，不匯入' }], skip: true };
    var label = r.pick === 'cip' ? r.options.filter(function (o) { return o.v === choice; })[0].label : r.name;
    return { checks: [{ sev: 'warn', msg: '重號顧客' }], name: label };
  }

  function rowsFor() {
    if (cfg.page === 'individual') {
      return ROWS_IND.filter(function (r) { return state.docstate !== 'ok' || !r.checks.some(function (c) { return c.sev === 'err'; }); })
        .map(function (r) { var x = resolveRow(r); return { r: r, checks: x.checks, skip: x.skip, name: x.name || r.name, group: null }; });
    }
    var groups = state.ut === 'supp' ? SUPP_UPLOAD : FAM_UPLOAD;
    var out = [];
    groups.forEach(function (g) {
      var gErr = g.checks.some(function (c) { return c.sev === 'err'; });
      var rowErr = g.rows.some(function (r) { return r.checks.some(function (c) { return c.sev === 'err'; }); });
      if (state.docstate === 'ok' && (gErr || rowErr)) return;
      g.rows.forEach(function (r) {
        var x = resolveRow(r);
        out.push({ r: r, checks: x.checks, name: x.name || r.name, group: g });
      });
    });
    return out;
  }

  function sevOf(item) {
    var all = item.checks.concat(item.group ? item.group.checks : []);
    if (item.skip) return 'skip';
    return all.reduce(function (s, c) { return SEV_RANK[c.sev] > SEV_RANK[s] ? c.sev : s; }, 'ok');
  }

  function counts() {
    var c = { all: 0, ok: 0, warn: 0, err: 0, pick: 0, skip: 0 };
    rowsFor().forEach(function (it) { var s = sevOf(it); c[s]++; if (s !== 'skip') c.all++; });
    return c;
  }
  MS.counts = counts;

  MS.R.summary = function () {
    var c = counts();
    var keys = ['all', 'ok', 'warn', 'err', 'pick'];
    if (state.docstate === 'ok') keys = ['all', 'ok', 'warn'];
    return keys.map(function (k) {
      return '<button type="button" data-action="filter" data-f="' + k + '" data-sev="' + k + '" aria-pressed="' + (MS.filter === k) + '" class="' + (c[k] === 0 ? 'is-zero' : '') + '"><strong>' + c[k] + '</strong><span>' + SEV_LABEL[k] + '</span></button>';
    }).join('') + (c.skip ? '<span class="mr-muted" style="align-self:center;font-size:var(--text-sm)">另 ' + c.skip + ' 筆因重複未選取，不匯入</span>' : '');
  };

  // B 版：依訊息分組
  MS.R.issues = function () {
    var groups = {};
    rowsFor().forEach(function (it) {
      var all = it.checks.concat(it.group ? it.group.checks : []);
      if (!all.length) all = [{ sev: 'ok', msg: '正確' }];
      var seen = {};
      all.forEach(function (c) {
        var k = c.sev + '|' + c.msg;
        if (seen[k]) return;
        seen[k] = 1;
        groups[k] = groups[k] || { sev: c.sev, msg: c.msg, n: 0 };
        groups[k].n++;
      });
    });
    var list = Object.keys(groups).map(function (k) { return groups[k]; });
    var order = ['err', 'pick', 'warn', 'ok'];
    var title = { err: '錯誤・須修正檔案後重傳', pick: '待選擇・請在列上選擇', warn: '提醒・送出時確認一次', ok: '' };
    return '<ul class="ms-issues"><li><button type="button" data-action="filter" data-f="all" aria-pressed="' + (MS.filter === 'all') + '"><span>全部資料</span><b>' + counts().all + '</b></button></li>' +
      order.map(function (s) {
        var items = list.filter(function (g) { return g.sev === s; });
        if (!items.length) return '';
        return (title[s] ? '<li class="ms-issues__group">' + title[s] + '</li>' : '') + items.map(function (g) {
          var key = 'msg:' + g.msg;
          return '<li><button type="button" class="sev-' + s + '" data-action="filter" data-f="' + key + '" aria-pressed="' + (MS.filter === key) + '"><span>' + g.msg + '</span><b>' + g.n + '</b></button></li>';
        }).join('');
      }).join('') + '</ul>';
  };

  function passFilter(it) {
    var f = MS.filter;
    if (f === 'all') return true;
    if (f.indexOf('msg:') === 0) {
      var m = f.slice(4);
      var all = it.checks.concat(it.group ? it.group.checks : []);
      if (m === '正確') return all.length === 0;
      return all.some(function (c) { return c.msg === m; });
    }
    return sevOf(it) === f;
  }

  function checkCell(it, readonly) {
    var own = it.checks;
    if (!own.length) return '<div class="ms-check ms-check--ok"><span class="ms-check__line"><span class="ms-check__icon">✓</span>正確</span></div>';
    var sorted = own.slice().sort(function (a, b) { return SEV_RANK[b.sev] - SEV_RANK[a.sev]; });
    var top = sorted[0];
    var icon = { ok: '✓', warn: '!', err: '✕', pick: '?' }[top.sev];
    var rest = sorted.slice(1);
    var more = rest.length ? '<button class="ms-check__more" type="button" data-action="more">+' + rest.length + ' 則</button><div class="ms-check__rest" hidden>' +
      rest.map(function (c) { return '<span class="ms-check__line ms-check--' + c.sev + '"><span class="ms-check__icon">' + { ok: '✓', warn: '!', err: '✕', pick: '?' }[c.sev] + '</span>' + c.msg + '</span>'; }).join('') + '</div>' : '';
    var pickBtn = top.sev === 'pick' && !readonly ? '<button class="btn btn--secondary btn--sm" type="button" data-action="pick" data-row="' + it.r.id + '">' + (it.r.pick === 'cip' ? '選擇顧客' : '選擇生效資料') + '</button>' : '';
    return '<div class="ms-check ms-check--' + top.sev + '"><span class="ms-check__line"><span class="ms-check__icon">' + icon + '</span>' + top.msg + '</span>' + more + pickBtn + '</div>';
  }

  function bad(it, cell) {
    var all = it.checks.concat(it.group ? it.group.checks : []);
    return all.some(function (c) { return c.cell === cell && c.sev === 'err'; }) ? ' class="is-bad"' : '';
  }
  function val(v) { return v ? v : '<span class="mr-muted">（空白）</span>'; }

  MS.R.preview = function (el) {
    var readonly = el.hasAttribute('data-readonly');
    var items = rowsFor().filter(passFilter);
    var hint = MS.filter !== 'all' ? '<div class="ms-filterhint">篩選中：' + (MS.filter.indexOf('msg:') === 0 ? MS.filter.slice(4) : SEV_LABEL[MS.filter]) + '（' + items.length + ' 筆）<button class="mr-link" type="button" data-action="filter" data-f="all">清除篩選</button></div>' : '';
    if (cfg.page === 'individual') {
      return hint + '<div class="ms-wide"><table class="mr-table ms-sticky"><thead><tr><th>序號／顧客 ID</th><th>顧客姓名</th><th>顧客生日</th><th>保障會員等級（異動前 → 後）</th><th>名單類別</th><th>會員升降等資格</th><th>會員資格保護截止日</th><th>備註</th><th>檢核結果</th></tr></thead><tbody>' +
        (items.length ? items.map(function (it) {
          var r = it.r, s = sevOf(it);
          return '<tr class="sev-' + s + '"' + (it.skip ? ' style="opacity:.55;text-decoration:line-through"' : '') + '><td' + bad(it, 'cid') + '><span class="ms-who"><small>#' + r.id.slice(1) + '</small><strong style="font-family:var(--font-mono)">' + r.cid + '</strong></span></td><td>' + (it.name || '<span class="mr-muted">—</span>') + '</td><td' + bad(it, 'birth') + '>' + r.birth + '</td>' +
            '<td' + bad(it, 'lv') + '>' + (r.from ? lvPair(r.from, r.to) : '<span class="mr-muted">—</span><span class="ms-arrow">→</span>' + lv(r.to)) + '</td><td>' + r.list + '</td><td' + bad(it, 'grade') + '>' + r.grade + '</td><td' + bad(it, 'until') + '>' + val(r.until) + '</td><td>' + (r.note || '<span class="mr-muted">—</span>') + '</td><td>' + checkCell(it, readonly) + '</td></tr>';
        }).join('') : '<tr><td colspan="9" class="mr-empty">沒有符合的資料</td></tr>') + '</tbody></table></div>';
    }
    if (cfg.variant === 'b') return hint + famCards(items, readonly);
    return hint + famFlat(items, readonly);
  };

  function famFlat(items, readonly) {
    var supp = state.ut === 'supp';
    var cols = supp ? '<th>序號／顧客 ID</th><th>顧客姓名</th><th>顧客生日</th><th>親屬關係</th><th>理專</th><th>沿用家庭會員資格</th><th>檢核結果</th>'
      : '<th>序號／顧客 ID</th><th>顧客姓名</th><th>顧客生日</th><th>親屬關係</th><th>會員註記（異動前 → 後）</th><th>升降等資格</th><th>保護截止日</th><th>理專</th><th>檢核結果</th>';
    var ncol = supp ? 7 : 9;
    var html = '<div class="ms-wide"><table class="mr-table ms-sticky"><thead><tr>' + cols + '</tr></thead><tbody>';
    var lastGroup = null;
    var bands = ['var(--cat-1)', 'var(--cat-3)', 'var(--cat-4)', 'var(--cat-5)', 'var(--cat-2)'];
    var gi = -1;
    items.forEach(function (it) {
      var g = it.group;
      if (g !== lastGroup) {
        lastGroup = g; gi++;
        var gErr = g.checks.filter(function (c) { return c.sev === 'err'; });
        var gWarn = g.checks.filter(function (c) { return c.sev === 'warn'; });
        var fam = supp && g.family ? family(g.family) : null;
        var title = supp ? '主戶 ' + g.no + (fam ? '・' + fam.headName + ' 家・' + fam.lv : '') : '家庭編號 ' + g.no + '・' + g.rows.length + ' 人';
        var msgs = gErr.map(function (c) { return '<span class="ms-check__line ms-check--err"><span class="ms-check__icon">✕</span>' + c.msg + '</span>'; }).concat(gWarn.map(function (c) { return '<span class="ms-check__line ms-check--warn"><span class="ms-check__icon">!</span>' + c.msg + '</span>'; })).join('');
        html += '<tr class="ms-fam-head' + (gErr.length ? ' sev-err' : '') + '"><td colspan="' + ncol + '"><div style="display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center"><span>' + title + '</span>' + (msgs || '<span class="ms-check__line ms-check--ok"><span class="ms-check__icon">✓</span>家庭結構檢核通過</span>') + '</div></td></tr>';
        if (supp && fam) {
          html += fam.members.map(function (m) {
            return '<tr class="is-existing ms-fam-row" style="--band:' + bands[gi % 5] + '"><td><span class="ms-who"><small>既有</small><strong style="font-family:var(--font-mono)">' + m.id + '</strong></span></td><td>' + m.name + '</td><td>—</td><td>' + m.rel + '</td><td>' + fam.rm + '</td><td>' + lv(fam.lv) + '</td><td class="mr-muted">系統帶入・唯讀</td></tr>';
          }).join('');
        }
      }
      var r = it.r, s = sevOf(it);
      if (supp) {
        var fm = g.family ? family(g.family) : null;
        html += '<tr class="sev-' + s + ' is-new ms-fam-row"><td><span class="ms-who"><small>#' + r.id.slice(1) + '<span class="ms-new">補件</span></small><strong style="font-family:var(--font-mono)">' + r.cid + '</strong></span></td><td>' + it.name + '</td><td>' + r.birth + '</td><td>' + r.rel + '</td><td' + bad(it, 'rm') + '>' + r.rm + '</td>' +
          '<td>' + (fm ? lv(fm.lv) + ' <span class="mr-muted" style="font-size:var(--text-xs)">2-僅可升等・2027/12/31</span>' : '<span class="mr-muted">—</span>') + '</td><td>' + checkCell(it, readonly) + '</td></tr>';
      } else {
        html += '<tr class="sev-' + s + ' ms-fam-row" style="--band:' + bands[gi % 5] + '"><td><span class="ms-who"><small>#' + r.id.slice(1) + '</small><strong style="font-family:var(--font-mono)">' + r.cid + '</strong></span></td><td>' + it.name + '</td><td>' + r.birth + '</td><td' + bad(it, 'rel') + '>' + r.rel + '</td>' +
          '<td>' + lvPair(r.from, r.to) + (r.code ? ' <span class="mr-muted">' + r.code + '</span>' : '') + '</td><td>' + r.grade + '</td><td' + bad(it, 'until') + '>' + val(r.until) + '</td><td' + bad(it, 'rm') + '>' + r.rm + '</td><td>' + checkCell(it, readonly) + '</td></tr>';
      }
    });
    if (!items.length) html += '<tr><td colspan="' + ncol + '" class="mr-empty">沒有符合的資料</td></tr>';
    return html + '</tbody></table></div>';
  }

  function famChecklist(g, supp) {
    var errs = g.checks.map(function (c) { return c.msg; });
    var has = function (s) { return errs.some(function (m) { return m.indexOf(s) !== -1; }); };
    var items = supp
      ? [['主戶ID 為已生效家庭戶', !has('查無')], ['補件成員未在其他家庭', true], ['與既有成員理專一致', !has('理專')], ['親屬關係不為主戶', true]]
      : [['成員人數 ≥ 2', !has('人數')], ['主戶有且僅有一位', !has('主戶')], ['會員註記、資格、截止日一致', true], ['成員皆有理專且一致', !has('理專')]];
    return '<ul class="ms-checklist">' + items.map(function (x) { return '<li class="' + (x[1] ? '' : 'is-no') + '"><span>' + x[0] + '</span><span></span></li>'; }).join('') + '</ul>' +
      g.checks.filter(function (c) { return c.sev !== 'err'; }).map(function (c) { return '<div class="ms-check ms-check--warn" style="margin-top:8px"><span class="ms-check__line"><span class="ms-check__icon">!</span>' + c.msg + '</span></div>'; }).join('');
  }

  function famCards(items, readonly) {
    var supp = state.ut === 'supp';
    var byGroup = [];
    items.forEach(function (it) {
      var last = byGroup[byGroup.length - 1];
      if (!last || last.g !== it.group) byGroup.push({ g: it.group, items: [it] });
      else last.items.push(it);
    });
    if (!byGroup.length) return '<div class="mr-empty">沒有符合的資料</div>';
    return '<div class="ms-famcards">' + byGroup.map(function (b) {
      var g = b.g;
      var sev = b.items.reduce(function (s, it) { var x = sevOf(it); return SEV_RANK[x] > SEV_RANK[s] ? x : s; }, 'ok');
      var fam = supp && g.family ? family(g.family) : null;
      var title = supp ? '主戶 ' + g.no + (fam ? '・' + fam.headName + ' 家' : '') : '家庭編號 ' + g.no;
      var badge = { err: '<span class="badge badge--error">需修正</span>', pick: '<span class="badge badge--scheduled">待選擇</span>', warn: '<span class="badge badge--scheduled">有提醒</span>', ok: '<span class="badge badge--published">通過</span>' }[sev];
      var existing = fam ? '<h4>既有成員（系統帶入）</h4><table class="mr-table" style="margin-bottom:12px"><tbody>' + fam.members.map(function (m) {
        return '<tr class="is-existing"><td><span class="ms-person"><span class="avatar">' + initial(m.name) + '</span><span><b>' + m.name + '</b><small>' + m.rel + '・' + m.id + '</small></span></span></td><td>' + fam.rm + '</td></tr>';
      }).join('') + '</tbody></table><h4>本次補件</h4>' : '';
      var rows = '<div class="ms-wide"><table class="mr-table"><thead><tr><th>成員</th><th>生日</th>' + (supp ? '' : '<th>會員註記</th><th>保護截止日</th>') + '<th>理專</th><th>檢核結果</th></tr></thead><tbody>' + b.items.map(function (it) {
        var r = it.r;
        return '<tr class="sev-' + sevOf(it) + '"><td' + bad(it, 'rel') + '><span class="ms-person"><span class="avatar">' + initial(it.name) + '</span><span><b>' + it.name + (supp ? '<span class="ms-new">補件</span>' : '') + '</b><small>' + r.rel + '・' + r.cid + '</small></span></span></td><td>' + r.birth + '</td>' +
          (supp ? '' : '<td>' + lvPair(r.from, r.to) + '</td><td' + bad(it, 'until') + '>' + val(r.until) + '</td>') + '<td' + bad(it, 'rm') + '>' + r.rm + '</td><td>' + checkCell(it, readonly) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      var info = supp ? (fam ? '<p class="mr-muted" style="font-size:var(--text-xs);margin-top:8px">沿用家庭會員資格：' + fam.lv + '・2-僅可升等・2027/12/31</p>' : '') : '';
      return '<details class="ms-famcard sev-' + sev + '"' + (sev === 'ok' && !supp ? '' : ' open') + '><summary><h3>' + title + '</h3>' + badge + '<span class="mr-muted" style="font-size:var(--text-sm)">' + (supp ? '新增 ' : '') + b.items.length + ' 人' + (fam ? '・合併後 ' + (fam.members.length + b.items.length) + ' 人' : '') + '</span></summary>' +
        '<div class="ms-famcard__body"><div><h4>' + (supp ? '合併後整戶檢核' : '家庭層級檢核') + '</h4>' + famChecklist(g, supp) + info + '</div><div>' + existing + rows + '</div></div></details>';
    }).join('') + '</div>';
  }

  /* ------------------------------------------------------------ 異動歷程 */

  MS.R.historyTable = function () {
    var branch = state.role === 'branch';
    var fam = cfg.page === 'family';
    var rows = fam ? HIST_FAM : HIST_IND;
    if (fam && state.hmode === 'household') rows = rows.filter(function (r) { return r.head === 'A123***789'; });
    var hidden = function (k) { return branch && (k === 'app' || k === 'by' || k === 'rel'); };
    var cols = [['cid', '顧客'], fam ? ['head', '主戶ID'] : null, fam ? ['fno', '家庭系統編號'] : null, ['date', '異動日期'], ['src', '異動來源'], ['app', '上傳申請編號'], ['type', '異動類型'], ['lv', fam ? '家庭會員等級（前 → 後）' : '個人會員等級（前 → 後）'],
      ['aum', 'AuM (T-1)'], ['lum', 'LuM (T-1)'], ['contrib', '貢獻價值（前三年）'], ['deal', '往來總額 (T-1)'], ['list', '上傳名單類別'], ['reason', '異動原因'], ['until', '保護截止日'], ['note', '名單備註'], ['by', '名單上傳人員'], ['rel', '名單放行人員']]
      .filter(function (c) { return c && !hidden(c[0]); });
    if (fam && state.hmode === 'household') cols = cols.filter(function (c) { return c[0] !== 'head' && c[0] !== 'fno'; });

    var cell = function (r, k) {
      switch (k) {
        case 'cid': return who(r.name + (r.rel ? '<small style="font-family:var(--font-sans);margin-left:6px">' + r.rel + '</small>' : ''), r.cid);
        case 'head': return '<span style="font-family:var(--font-mono)">' + r.head + '</span>';
        case 'lv': return lvPair(r.from, r.to);
        case 'type': return '<span class="badge badge--plain badge--' + ({ '升等': 'published', '降等': 'error', '退會': 'archived', '上傳名單': 'info', '入會': 'published' }[r.type] || 'draft') + '">' + r.type + '</span>';
        case 'aum': case 'lum': case 'contrib': case 'deal': return amt(r[k]);
        case 'rel': return r.relp !== undefined ? (r.relp || '<span class="mr-muted">—</span>') : (r.rel || '<span class="mr-muted">—</span>');
        default: return r[k] || '<span class="mr-muted">—</span>';
      }
    };
    var isNum = function (k) { return ['aum', 'lum', 'contrib', 'deal'].indexOf(k) !== -1; };

    // 個人 B：精簡欄位＋展開明細
    if (cfg.variant === 'b' && !fam) {
      var main = ['cid', 'date', 'type', 'lv', 'reason', 'src'];
      return '<table class="mr-table"><thead><tr><th></th>' + main.map(function (k) { return '<th>' + cols.filter(function (c) { return c[0] === k; })[0][1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (r, i) {
          var open = !!MS.expanded['h' + i];
          var row = '<tr class="is-clickable" data-action="expand" data-key="h' + i + '"><td><span class="ms-expander" aria-expanded="' + open + '">' + (open ? '▾' : '▸') + '</span></td>' + main.map(function (k) { return '<td>' + cell(r, k) + '</td>'; }).join('') + '</tr>';
          if (open) {
            var rest = cols.filter(function (c) { return main.indexOf(c[0]) === -1; });
            row += '<tr class="ms-detailrow"><td></td><td colspan="' + main.length + '"><dl class="mr-info">' + rest.map(function (c) { return '<div><dt>' + c[1] + '</dt><dd>' + cell(r, c[0]) + '</dd></div>'; }).join('') + '</dl></td></tr>';
          }
          return row;
        }).join('') + '</tbody></table>';
    }

    return '<div class="ms-wide"><table class="mr-table ms-sticky"><thead><tr>' + cols.map(function (c) { return '<th' + (isNum(c[0]) ? ' class="is-num"' : '') + '>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td' + (isNum(c[0]) ? ' class="is-num"' : '') + '>' + cell(r, c[0]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  };

  MS.R.household = function () {
    var f = FAMILIES[0];
    if (cfg.variant === 'b') {
      return '<div class="ms-hero" style="margin-bottom:var(--space-5)"><div style="display:flex;align-items:center;gap:var(--space-3);flex-wrap:wrap"><span class="avatar">' + initial(f.headName) + '</span>' + who(f.headName + ' 家（主戶）', f.headId) + lv(f.lv) +
        '<span class="mr-muted" style="font-size:var(--text-sm)">家庭系統編號 ' + f.no + '・理專 ' + f.rm + '</span><span class="ms-toolbar__spacer"></span><button class="btn btn--secondary btn--sm" type="button" data-set="screen=detail;cust=' + f.head + ';fam=' + f.key + ';dtab=family" data-noactive>查看家庭會員明細 →</button></div>' +
        '<p class="ms-hero__lead" style="margin-top:var(--space-3);font-size:var(--text-lg)">家庭往來總額 <b>' + fmt(f.deal[1]) + ' 萬</b>・家庭貢獻價值 <b>' + f.contrib + ' 萬</b>（達成率 ' + f.rate + '%）</p>' + stackBar(f) +
        '<p class="ms-hero__sub">資料更新日期 ' + DATA_DATE + '・顯示目前值</p></div>';
    }
    return '<section class="card mr-card"><div class="mr-card__head"><h2>家庭戶基本明細</h2><div style="display:flex;align-items:center;gap:var(--space-3)"><p>資料更新日期 ' + DATA_DATE + '・顯示目前值</p><button class="btn btn--secondary btn--sm" type="button" data-set="screen=detail;cust=' + f.head + ';fam=' + f.key + ';dtab=family" data-noactive>查看家庭會員明細 →</button></div></div>' +
      '<div class="mr-card__body"><dl class="ms-household"><div><dt>主戶ID</dt><dd style="font-family:var(--font-mono);font-size:var(--text-md)">' + f.headId + '<br><small class="mr-muted" style="font-family:var(--font-sans);font-weight:400">' + f.headName + '・' + f.no + '</small></dd></div><div><dt>整體家庭會員等級</dt><dd>' + lv(f.lv) + '</dd></div>' +
      '<div><dt>家庭往來總額</dt><dd>' + amt(f.deal[1]) + '</dd></div><div><dt>家庭貢獻價值</dt><dd>' + amt(f.contrib) + '</dd></div><div><dt>理專</dt><dd>' + f.rm + '</dd></div></dl></div></section>';
  };

  /* ------------------------------------------------------------ 會員明細 */

  MS.R.detailHead = function () {
    var p = person(state.cust);
    return '<nav class="breadcrumb" aria-label="麵包屑"><a href="#" data-set="screen=main" data-noactive>' + (cfg.page === 'family' ? '家庭會員' : '個人會員') + '</a><span>/</span><span>' + p.name + '</span></nav>' +
      '<div class="ms-namecard"><span class="avatar">' + initial(p.name) + '</span><div><h1>' + p.name + '</h1><div class="ms-namecard__meta"><span style="font-family:var(--font-mono)">' + p.id + '</span><span>歸屬理專 ' + p.rm + '</span><span>資料更新日期 ' + DATA_DATE + '</span></div></div>' +
      '<div class="ms-namecard__actions"><a class="btn btn--secondary btn--sm" href="chatbot.html">個人 360 →</a></div></div>';
  };

  MS.R.detail = function () {
    var p = person(state.cust);
    if (state.dtab === 'family') {
      var f = state.fam && state.fam !== 'none' ? family(state.fam) : familyOf(p);
      if (!f) return '<div class="card mr-card"><div class="mr-empty" style="padding:var(--space-8)"><strong style="display:block;color:var(--color-text-strong);margin-bottom:4px">此顧客尚未加入家庭會員</strong>非家庭會員不顯示家庭成員與資格檢核。<br><span class="mr-muted">家庭會員申請表單規格待補。</span></div></div>';
      return cfg.variant === 'b' ? familyDetailB(f) : familyDetailA(f);
    }
    return cfg.variant === 'b' ? personDetailB(p) : personDetailA(p);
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
  function historyCard(rows, title, family) {
    var same = family ? cfg.page === 'family' : cfg.page === 'individual';
    var target = family ? 'tab=history;hmode=household' : 'tab=history';
    var link = same
      ? '<button class="mr-link" type="button" data-set="screen=main;' + target + '" data-noactive>查看完整異動歷程 →</button>'
      : '<a class="mr-link" href="' + (family ? 'family' : 'individual') + '-member-' + cfg.variant + '.html?' + target.replace(/;/g, '&') + '">查看完整異動歷程 →</a>';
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
      historyCard(HIST_IND.filter(function (h) { return h.cid === p.id; }), '異動歷程', false) + '</div>';
  }

  function personDetailB(p) {
    var nx = NEXT[p.lv], th = DEAL_TH[p.lv];
    var hist = HIST_IND.filter(function (h) { return h.cid === p.id; });
    var cond = '';
    if (DEAL_TH[nx]) {
      cond += '<h3 class="mr-sub" style="font-size:var(--text-sm)">升等至 ' + nx + '（連續 2 個月，任一達成）</h3><ul class="ms-checklist" style="margin-bottom:var(--space-4)">' +
        '<li class="' + (p.deal[1] >= DEAL_TH[nx] ? '' : 'is-no') + '"><span>往來總額 ≥ ' + fmt(DEAL_TH[nx]) + ' 萬</span><span>' + fmt(p.deal[1]) + ' 萬</span></li>' +
        (CONTRIB_AVG[nx] ? '<li class="' + (p.contrib != null && p.contrib >= CONTRIB_AVG[nx] ? '' : 'is-no') + '"><span>貢獻價值 ≥ ' + nx + '平均 ' + CONTRIB_AVG[nx] + ' 萬</span><span>' + (p.contrib == null ? '—' : p.contrib + ' 萬') + '</span></li>' : '') + '</ul>';
    }
    if (th) {
      cond += '<h3 class="mr-sub" style="font-size:var(--text-sm)">維持 ' + p.lv + '（任一達成即不降等）</h3><ul class="ms-checklist" style="margin-bottom:var(--space-4)">' +
        '<li class="' + (p.deal[1] >= th ? '' : 'is-no') + '"><span>往來總額 ≥ ' + fmt(th) + ' 萬</span><span>' + fmt(p.deal[1]) + ' 萬</span></li>' +
        '<li class="' + (p.contrib != null && p.contrib >= CONTRIB_AVG[p.lv] ? '' : 'is-no') + '"><span>貢獻價值 ≥ ' + p.lv + '平均 ' + CONTRIB_AVG[p.lv] + ' 萬</span><span>' + (p.contrib == null ? '—' : p.contrib + ' 萬・' + p.rate + '%') + '</span></li></ul>';
    }
    cond += '<h3 class="mr-sub" style="font-size:var(--text-sm)">特殊名單</h3>' + (p.special ? '<p>' + special(p.special) + ' <span class="mr-muted" style="font-size:var(--text-xs)">適用 ' + p.special.from + ' ～ ' + (p.special.until === '9999/12/31' ? '永久' : p.special.until) + '</span></p>' : '<p class="mr-muted">無</p>');
    return personHero(p) +
      '<div class="ms-grid2"><section class="card mr-card"><div class="mr-card__head"><h2>資格檢核</h2><p>AuM + 40% LuM・近 36 個月貢獻價值</p></div><div class="mr-card__body">' + cond + '</div></section>' +
      '<section class="card mr-card"><div class="mr-card__head"><h2>異動紀錄</h2><button class="mr-link" type="button" data-set="screen=main;tab=history" data-noactive>查看完整異動歷程 →</button></div><div class="mr-card__body">' +
      (hist.length ? '<ol class="ms-timeline">' + hist.map(function (h) { return '<li><time>' + h.date + '</time><div><b>' + h.type + '</b> ' + lvPair(h.from, h.to) + '<small>' + h.reason + '・' + h.src + (h.app ? '・' + h.app : '') + '</small></div></li>'; }).join('') + '</ol>' : '<p class="mr-muted">尚無異動紀錄</p>') +
      '</div></section></div>';
  }

  function familyRemind(f) {
    if (f.protect) return { sev: 'info', icon: 'i', html: '<strong>極致家庭保護中</strong>：保護截止日 ' + f.protect + ' 前維持原等級（1-維持原等級）。' };
    if (f.chg === 'down') return { sev: 'warn', icon: '!', html: '<strong>本月降等</strong>：家庭往來總額與家庭貢獻價值連續 6 個月低於家庭會員5門檻，' + f.last + ' 降為' + f.lv + '。' };
    if (f.chg === 'up') return { sev: 'ok', icon: '▲', html: '<strong>本月升等</strong>：' + f.last + ' 升等為' + f.lv + '。' };
    return null;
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
      '<section class="card mr-card"><div class="mr-card__head"><h2>家庭成員資產概況</h2><p>主戶 ' + f.headName + '・' + f.no + '・理專 ' + f.rm + '・2026/10</p></div>' + totals +
      '<div class="mr-table-wrap"><table class="mr-table"><thead><tr><th>家庭成員</th><th class="is-num">AuM</th><th class="is-num">往來總額</th><th class="is-num">佔家庭往來</th><th class="is-num">個人貢獻價值</th><th>個人會員等級</th><th class="is-num"></th></tr></thead><tbody>' +
      f.members.map(function (m) {
        return '<tr><td><span class="ms-person"><span class="avatar">' + initial(m.name) + '</span><span><b>' + m.name + (m.rel === '主戶' ? '<span class="ms-person__head">主戶</span>' : '') + '</b><small>' + m.rel + '</small></span></span></td>' +
          '<td class="is-num"><span class="ms-amt"><small>TWD</small> ' + fmt(m.aum) + '<small>萬</small></span></td><td class="is-num"><span class="ms-amt"><small>TWD</small> ' + fmt(m.deal) + '<small>萬</small></span></td><td class="is-num">' + pct(m.deal, f.deal[1]) + '%</td><td class="is-num">' + amt(m.contrib) + '</td><td>' + lv(m.lv) + '</td>' +
          '<td class="is-num"><a class="mr-link" href="chatbot.html">查看 Profile →</a></td></tr>';
      }).join('') + '</tbody></table></div></section>' +
      '<div class="ms-grid2"><section class="card mr-card"><div class="mr-card__head"><h2>家庭會員資格檢核</h2><p>資料更新日期 ' + DATA_DATE + '</p></div><div class="mr-card__body">' + familyQuals(f) + '</div></section>' +
      historyCard(HIST_FAM.filter(function (h) { return h.fno === f.no; }), '家庭異動歷程', true) + '</div>';
  }

  function familyDetailB(f) {
    var nx = NEXT[f.lv];
    var th = DEAL_TH[f.lv];
    var cond = (DEAL_TH[nx] ? '<h3 class="mr-sub" style="font-size:var(--text-sm)">升等至 ' + nx + '（任一達成）</h3><ul class="ms-checklist" style="margin-bottom:var(--space-4)"><li class="' + (f.deal[1] >= DEAL_TH[nx] ? '' : 'is-no') + '"><span>家庭往來總額 ≥ ' + fmt(DEAL_TH[nx]) + ' 萬</span><span>' + fmt(f.deal[1]) + ' 萬</span></li><li class="' + (f.contrib >= CONTRIB_AVG[nx] ? '' : 'is-no') + '"><span>家庭貢獻價值 ≥ ' + CONTRIB_AVG[nx] + ' 萬</span><span>' + f.contrib + ' 萬</span></li></ul>' : '') +
      (th ? '<h3 class="mr-sub" style="font-size:var(--text-sm)">維持 ' + f.lv + '（任一達成即不降等）</h3><ul class="ms-checklist"><li class="' + (f.deal[1] >= th ? '' : 'is-no') + '"><span>家庭往來總額 ≥ ' + fmt(th) + ' 萬</span><span>' + fmt(f.deal[1]) + ' 萬</span></li><li class="' + (f.contrib >= CONTRIB_AVG[f.lv] ? '' : 'is-no') + '"><span>家庭貢獻價值 ≥ ' + CONTRIB_AVG[f.lv] + ' 萬</span><span>' + f.contrib + ' 萬・' + f.rate + '%</span></li></ul>' : '');
    return familyHero(f) +
      '<div class="ms-grid2"><section class="card mr-card"><div class="mr-card__head"><h2>家庭往來總額組成</h2><p>2026/10・AuM + 40% LuM</p></div><div class="mr-card__body">' + stackBar(f) + '</div></section>' +
      '<section class="card mr-card"><div class="mr-card__head"><h2>家庭會員資格</h2><p>近 36 個月貢獻價值加總</p></div><div class="mr-card__body">' + cond + '</div></section></div>' +
      '<h2 class="mr-sub" style="margin-top:var(--space-5)">家庭成員（' + f.members.length + '）</h2><div class="ms-members">' + f.members.map(function (m, i) {
        return '<div class="ms-member s' + (i + 1) + '"><span class="ms-person"><span class="avatar">' + initial(m.name) + '</span><span><b>' + m.name + (m.rel === '主戶' ? '<span class="ms-person__head">主戶</span>' : '') + '</b><small>' + m.rel + '</small></span></span>' +
          '<dl><dt>個人會員等級</dt><dd>' + lv(m.lv) + '</dd><dt>AuM</dt><dd>' + amt(m.aum) + '</dd><dt>往來總額</dt><dd>' + amt(m.deal) + '・' + pct(m.deal, f.deal[1]) + '%</dd><dt>貢獻價值</dt><dd>' + amt(m.contrib) + '</dd></dl>' +
          '<a class="mr-link" href="chatbot.html">查看 Profile →</a></div>';
      }).join('') + '</div>';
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

  function openPick(rowId) {
    var all = ROWS_IND.concat.apply(ROWS_IND, FAM_UPLOAD.map(function (g) { return g.rows; }));
    var r = all.filter(function (x) { return x.id === rowId; })[0];
    var d = document.getElementById('dlg-pick');
    var body = d.querySelector('[data-pick-body]');
    var opts = r.pick === 'cip' ? r.options : ROWS_IND.filter(function (x) { return x.dupOf === r.dupOf; }).map(function (x) {
      return { v: x.id, label: '第 ' + x.id.slice(1) + ' 列・' + x.from + ' → ' + x.to, sub: '截止日 ' + x.until + '・' + x.grade + '・備註：' + x.note };
    });
    d.querySelector('[data-pick-title]').textContent = r.pick === 'cip' ? '選擇本次要修改之顧客' : '選擇生效資料';
    d.querySelector('[data-pick-desc]').textContent = r.pick === 'cip'
      ? r.cid + '・' + r.birth + ' 對應多筆 CIP 顧客資料且姓名不一致。選擇的顧客會標示「重號顧客」。'
      : r.cid + '・' + r.birth + ' 在同一檔案出現 2 次。選擇一筆生效，未選取的資料不匯入（比照重號顧客處理）。';
    body.innerHTML = opts.map(function (o, i) {
      return '<label><input type="radio" name="pick" value="' + o.v + '"' + (i === 0 ? ' checked' : '') + '><span><b>' + o.label + '</b><br><small>' + o.sub + '</small></span><span></span></label>';
    }).join('');
    d.dataset.row = r.pick === 'dup' ? r.dupOf : r.id;
    d.showModal();
  }

  function submit() {
    var c = counts();
    if (c.err || c.pick) {
      toast(c.err ? '尚有 ' + c.err + ' 筆錯誤，請修正檔案後重新上傳' : '尚有 ' + c.pick + ' 筆待選擇', true);
      return;
    }
    if (c.warn) { openDialog('dlg-ack'); return; }
    done();
  }
  function done() {
    toast('已送出覆核（示意）');
    setTimeout(function () { set('screen=main;tab=upload;sub=mine'); }, 600);
  }

  MS.R.wizard = function () {
    var step = ['err', 'ok'].indexOf(state.docstate) === -1 ? 0 : state.wstep === 'confirm' ? 2 : 1;
    return ['上傳檔案', '檢核結果', '確認送出'].map(function (l, i) {
      return '<li class="' + (i < step ? 'is-done' : i === step ? 'is-current' : '') + '"><i>' + (i < step ? '✓' : i + 1) + '</i>' + l + '</li>';
    }).join('');
  };

  MS.R.confirmCounts = function () {
    var c = counts();
    return '<dl class="mr-info"><div><dt>匯入筆數</dt><dd style="font-size:var(--text-xl);font-weight:700">' + c.all + '</dd></div><div><dt>正確</dt><dd style="font-size:var(--text-xl);font-weight:700;color:var(--green-700)">' + c.ok + '</dd></div><div><dt>提醒</dt><dd style="font-size:var(--text-xl);font-weight:700;color:var(--amber-700)">' + c.warn + '</dd></div><div><dt>不匯入（重複未選）</dt><dd style="font-size:var(--text-xl);font-weight:700">' + c.skip + '</dd></div></dl>';
  };

  MS.R.submitHint = function () {
    if (['err', 'ok'].indexOf(state.docstate) === -1) return '請先上傳檔案';
    var c = counts();
    if (c.err || c.pick) return '<span style="color:var(--red-700);font-weight:600">無法送出：' + [c.err ? '錯誤 ' + c.err + ' 筆' : '', c.pick ? '待選擇 ' + c.pick + ' 筆' : ''].filter(Boolean).join('、') + '</span>';
    return '可送出' + (c.warn ? '・' + c.warn + ' 筆提醒將於送出時確認' : '');
  };

  MS.R.ackList = function () {
    var groups = {};
    rowsFor().forEach(function (it) {
      it.checks.concat(it.group ? it.group.checks : []).forEach(function (c) { if (c.sev === 'warn') groups[c.msg] = (groups[c.msg] || 0) + 1; });
    });
    return '<ul class="ms-list">' + Object.keys(groups).map(function (k) {
      var key = k.indexOf('截止日') !== -1 && k.indexOf('請確認') !== -1;
      return '<li' + (key ? ' style="font-weight:700;color:var(--amber-700)"' : '') + '>' + k + '：' + groups[k] + ' 筆' + (key ? '（請確認是否遺漏填寫）' : '') + '</li>';
    }).join('') + '</ul>';
  };

  function upload(next) {
    set('docstate=checking');
    var bar = document.querySelector('.ms-progress__bar');
    var txt = document.querySelector('[data-progress-text]');
    var n = 0;
    var timer = setInterval(function () {
      n += 1250;
      if (bar) bar.style.width = Math.min(100, (n / 10000) * 100) + '%';
      if (txt) txt.textContent = '檢核中 ' + Math.min(n, 10000).toLocaleString() + ' / 10,000 筆';
      if (n >= 10000) { clearInterval(timer); set('docstate=' + next); toast(next === 'ok' ? '檢核完成：全數通過（含提醒）' : '檢核完成：有錯誤需修正'); }
    }, 120);
  }

  document.addEventListener('click', function (e) {
    var t;
    if ((t = e.target.closest('[data-proto-collapse]'))) { t.closest('.proto-controls').classList.toggle('is-collapsed'); return; }
    if ((t = e.target.closest('[data-action]'))) {
      var a = t.getAttribute('data-action');
      if (a === 'filter') { MS.filter = t.getAttribute('data-f'); render(); return; }
      if (a === 'more') { var rest = t.nextElementSibling; rest.hidden = !rest.hidden; t.textContent = rest.hidden ? t.textContent.replace('收合', '+') : '收合'; return; }
      if (a === 'expand') { var k = t.getAttribute('data-key'); MS.expanded[k] = !MS.expanded[k]; render(); return; }
      if (a === 'pick') { openPick(t.getAttribute('data-row')); return; }
      if (a === 'pick-confirm') {
        var d = document.getElementById('dlg-pick');
        var v = d.querySelector('input[name="pick"]:checked');
        if (v) MS.picked[d.dataset.row] = v.value;
        d.close(); render(); toast('已選擇，該列標示「重號顧客」'); return;
      }
      if (a === 'choose-file') { if (state.docstate === 'empty' || state.docstate === 'badfile') upload('err'); else openDialog('dlg-overwrite'); return; }
      if (a === 'overwrite') { document.getElementById('dlg-overwrite').close(); upload('ok'); return; }
      if (a === 'badfile') { set('docstate=badfile'); return; }
      if (a === 'submit') { submit(); return; }
      if (a === 'to-confirm') {
        var cc = counts();
        if (cc.err || cc.pick) { toast(cc.err ? '尚有 ' + cc.err + ' 筆錯誤，請修正檔案後重新上傳' : '尚有 ' + cc.pick + ' 筆待選擇', true); return; }
        window.scrollTo(0, 0); set('wstep=confirm'); return;
      }
      if (a === 'submit-final') {
        var box = document.querySelector('[data-ack-check]');
        if (counts().warn && box && !box.checked) { toast('請先勾選確認提醒事項', true); box.focus(); return; }
        done(); return;
      }
      if (a === 'ack-confirm') { document.getElementById('dlg-ack').close(); done(); return; }
      if (a === 'save') { toast('已暫存（必填欄位皆有值；檢核錯誤可暫存）'); return; }
      if (a === 'reject') {
        var op = document.querySelector('[data-opinion]');
        if (!op.value.trim()) { op.classList.add('is-invalid'); op.focus(); toast('退回經辦時須填寫覆核意見', true); return; }
        op.classList.remove('is-invalid'); toast('已退回經辦（示意）'); setTimeout(function () { set('screen=main;tab=upload;sub=review'); }, 600); return;
      }
      if (a === 'approve') {
        if (state.rel === 'fail') { set('relresult=fail'); toast('再次檢核未通過，已退回經辦', true); return; }
        toast('覆核通過，會員資格生效（示意）'); setTimeout(function () { set('screen=main;tab=upload;sub=review'); }, 600); return;
      }
      if (a === 'export') { document.getElementById('dlg-export').close(); toast('已產生報表（示意）'); return; }
      if (a === 'toast') { toast(t.getAttribute('data-msg')); return; }
      if (a === 'unlock-search') { set('found=' + (document.querySelector('[data-unlock-id]').value.indexOf('F208') === 0 ? 'yes' : 'no')); return; }
      if (a === 'unlock-add') { set('found=added'); toast('已加入本次解控名單'); return; }
      return;
    }
    if ((t = e.target.closest('[data-open]'))) { openDialog(t.getAttribute('data-open')); return; }
    if ((t = e.target.closest('[data-close]'))) { t.closest('dialog').close(); return; }
    if ((t = e.target.closest('[data-set]'))) {
      if (e.target.closest('button, a') && e.target.closest('button, a') !== t && !e.target.closest('button, a').hasAttribute('data-set')) return;
      e.preventDefault();
      if (t.getAttribute('data-set').indexOf('screen=') !== -1) window.scrollTo(0, 0);
      set(t.getAttribute('data-set'));
    }
  });

  /* ------------------------------------------------------------ 卡控解控單據（個人會員 A / B 共用，單一用途不抽元件） */

  MS.R.unlockDoc = function () {
    var found = state.found;
    var added = found === 'added';
    var result = '';
    if (found === 'yes') {
      result = '<dl class="ms-found"><div><dt>顧客ID</dt><dd style="font-family:var(--font-mono)">F208***147</dd></div><div><dt>顧客生日</dt><dd>1979/05/21</dd></div><div><dt>目前名單類別</dt><dd>' + special({ type: '卡控名單', until: '9999/12/31' }) + '</dd></div><div><dt>會員註記</dt><dd>Z-非大個金會員</dd></div>' +
        '<label class="field"><span class="field__label" style="font-size:var(--text-xs)">解控原因</span><input class="input" type="text" value="顧客 11/28 臨櫃申請恢復會員資格"></label><div><button class="btn btn--primary" type="button" data-action="unlock-add">加入名單</button></div></dl>';
    } else if (found === 'no') {
      result = '<div class="mr-banner mr-banner--error" style="margin:0"><span class="mr-banner__icon">✕</span><div><strong>該顧客無上傳卡控名單</strong>，無法加入解控名單。（訊息待業務提供）</div></div>';
    }
    var list = [{ id: 'B310***864', birth: '1969/04/30', name: '曾國雄', reason: '顧客來電申請恢復' }];
    if (added) list.push({ id: 'F208***147', birth: '1979/05/21', name: '吳淑芬', reason: '顧客 11/28 臨櫃申請恢復會員資格' });
    return '<div class="ms-toolbar"><button class="mr-link" type="button" data-set="screen=main" data-noactive>← 返回卡控解控</button></div>' +
      '<div class="mr-head"><div><h1>卡控名單解控 <span class="badge badge--draft">暫存中</span></h1><p>解控後顧客回到會員資格計算範圍，次月初依升降等規則判斷。</p></div></div>' +
      '<section class="card mr-card" style="padding:var(--space-5) var(--space-4)"><ol class="mr-steps" style="grid-template-columns:repeat(3,1fr)"><li class="mr-step is-current"><span class="mr-step__dot"></span><span class="mr-step__label">建立名單</span><span class="mr-step__meta">2026/11/29・王小明</span></li><li class="mr-step"><span class="mr-step__dot"></span><span class="mr-step__label">系統檢核</span></li><li class="mr-step"><span class="mr-step__dot"></span><span class="mr-step__label">送出放行</span></li></ol></section>' +
      '<section class="card mr-card"><div class="mr-card__head"><h2>申請資訊</h2></div><div class="mr-card__body"><dl class="mr-info"><div><dt>申請編號</dt><dd>UNL-202611-003</dd></div><div><dt>申請單位</dt><dd>個人金融部</dd></div><div><dt>經辦人員</dt><dd>10512 王小明</dd></div><div class="is-full"><dt>本案解控原因</dt><dd><textarea class="textarea" rows="2">顧客主動申請恢復大個金會員資格</textarea></dd></div></dl></div></section>' +
      '<section class="card mr-card"><div class="mr-card__head"><h2>查詢顧客</h2><p>以顧客 ID ＋生日單筆查詢；無卡控名單者不可加入</p></div><div class="mr-card__body" style="display:grid;gap:var(--space-4)">' +
      '<div class="mr-filter" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;padding:0"><label class="field"><span class="field__label">顧客ID</span><input class="input" type="text" value="F208***147" data-unlock-id></label><label class="field"><span class="field__label">顧客生日</span><input class="input" type="text" value="1979/05/21"></label><div class="mr-filter__btns"><button class="btn btn--primary" type="button" data-action="unlock-search">查詢</button></div></div>' +
      result + '<p class="mr-foot" style="margin:0">原型：ID 以 F208 開頭會查到卡控名單，其他 ID 顯示阻擋訊息。</p></div></section>' +
      '<section class="card mr-card"><div class="mr-card__head"><h2>本次解控名單 <span class="mr-count" style="background:var(--gray-50);border-color:var(--color-border);color:var(--color-text-muted)">' + list.length + '</span></h2></div><table class="mr-table"><thead><tr><th>顧客</th><th>顧客生日</th><th>目前名單類別</th><th>會員註記</th><th>解控原因</th><th class="is-num"></th></tr></thead><tbody>' +
      list.map(function (r) { return '<tr><td>' + who(r.name, r.id) + '</td><td>' + r.birth + '</td><td>' + special({ type: '卡控名單', until: '9999/12/31' }) + '</td><td>Z-非大個金會員</td><td>' + r.reason + '</td><td class="is-num"><button class="btn btn--ghost btn--sm" type="button" data-action="toast" data-msg="已移除（示意）">移除</button></td></tr>'; }).join('') +
      '</tbody></table></section>' +
      '<div class="mr-actionbar"><span class="mr-actionbar__hint">共 ' + list.length + ' 筆</span><button class="btn btn--ghost" type="button" data-set="screen=main" data-noactive>取消</button><button class="btn btn--secondary" type="button" data-action="save">暫存</button><button class="btn btn--primary" type="button" data-action="toast" data-msg="已送出放行（示意）">送出放行</button></div>';
  };

  /* ------------------------------------------------------------ 共用對話框 */

  function injectDialogs() {
    var exportCols = cfg.page === 'individual'
      ? ['顧客姓名', '顧客ID', '會員等級', '入會日期', '近一次升降等日期', '本次異動', '近兩月往來總額', '近36月貢獻價值', '達成率', '特殊名單', '特殊名單迄日', '歸屬理專']
      : ['主戶姓名', '主戶ID', '家庭系統編號', '家庭會員等級', '成員數', '入會日期', '近一次升降等日期', '本次異動', '家庭往來總額', '家庭貢獻價值', '達成率', '理專'];
    var html =
      '<dialog class="ms-dialog" id="dlg-export"><div class="ms-dialog__head"><h2>匯出報表</h2><p>依目前查詢條件匯出，可選擇欄位。</p></div><div class="ms-dialog__body"><div class="ms-cols">' +
      exportCols.map(function (c) { return '<label><input class="check" type="checkbox" checked>' + c + '</label>'; }).join('') +
      '</div><div style="display:flex;gap:var(--space-4);font-size:var(--text-sm)"><label><input class="radio" type="radio" name="fmt" checked> .xlsx</label><label><input class="radio" type="radio" name="fmt"> .csv</label></div></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--primary" type="button" data-action="export">匯出</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-overwrite"><div class="ms-dialog__head"><h2>重新上傳</h2></div><div class="ms-dialog__body"><p>原上傳資料將被覆蓋，是否要上傳檔案?</p></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>否</button><button class="btn btn--primary" type="button" data-action="overwrite">是，選擇新檔案</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-pick"><div class="ms-dialog__head"><h2 data-pick-title>選擇</h2><p data-pick-desc></p></div><div class="ms-dialog__body"><div class="ms-pick" data-pick-body></div></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--primary" type="button" data-action="pick-confirm">確定</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-ack"><div class="ms-dialog__head"><h2>送出前確認提醒事項</h2><p>以下提醒不阻擋送出；確認後會記錄在案件中，供覆核人員檢視。</p></div><div class="ms-dialog__body"><div data-render="ackList"></div></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>返回檢查</button><button class="btn btn--primary" type="button" data-action="ack-confirm">已確認，送出覆核</button></div></dialog>';
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
  }

  /* ------------------------------------------------------------ 初始化 */

  MS.init = function (options) {
    cfg = options;
    document.addEventListener('DOMContentLoaded', function () {
      injectDialogs();
      qsa('[data-set][data-default]').forEach(function (el) {
        el.getAttribute('data-set').split(';').forEach(function (pair) { var p = pair.split('='); state[p[0]] = p[1]; });
      });
      Object.keys(options.defaults || {}).forEach(function (k) { if (state[k] == null) state[k] = options.defaults[k]; });
      new URLSearchParams(location.search).forEach(function (v, k) { state[k] = v; });
      render();
    });
  };
})();
