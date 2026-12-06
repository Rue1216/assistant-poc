/* ==========================================================================
   會員經營・家庭會員申請原型邏輯（family-member.html）
   依賴 membership.js（MS 狀態機與 MS.h），須在其後載入。
   規格：docs/member/會員經營/3_家庭會員.md「家庭會員申請」「介面需求」。

   - 列表＝家庭會員查詢（申請案件），12/07 起分「進行中｜待放行｜已結案｜已銷案」；補件（補文件）見 family-supp.js
   - 表單三種模式：new（新申請）／edit（編輯成員：可同時新增與刪除）／cancel（取消家庭會員）
   - 角色：rm 分行理專｜bm 營業單位主管｜hqm 總行經辦｜hqc 總行主管
   - 12/02 決議採 A 版「送出時檢核」：直式單頁，按送出後於頁首列出所有阻擋項目（規格「送出時一起檢核顯示」）
   ========================================================================== */

(function () {
  var MS = window.MS;
  var h = MS.h;
  var state = MS.state;
  var ME = '10533 林怡君';         // 原型：分行理專登入者
  var MY_BRANCH = '信義分行'; // 原型：營業單位主管所屬分行
  var TODAY = '2026/12/02';

  /* ------------------------------------------------------------ 主機資料（示意） */

  var C = {
    'M310***246': { birth: '1975/04/12', name: '吳志偉', lv: '會員4', rm: '10533 林怡君', aum: [1500, 1480] },
    'M311***357': { birth: '1977/08/03', name: '吳林淑芬', lv: '會員3', rm: '10533 林怡君', aum: [560, 540] },
    'M330***468': { birth: '2003/02/14', name: '吳承恩', lv: '會員2', rm: '10533 林怡君', aum: [80, 75] },
    'M331***579': { birth: '2005/09/09', name: '吳佳穎', lv: '會員1', rm: '10288 陳志豪', aum: [30, 30] },
    'Z901***112': { birth: '1990/01/01', name: '許志宏', lv: '非會員', rm: '10533 林怡君', aum: [5, 5] },
    'T106***999': { birth: '1991/04/04', name: '李小華', lv: '會員3', rm: '10533 林怡君', aum: [200, 190], pending: '個人卡控/白名單申請中' },
    'N501***234': { birth: '1983/03/03', name: '蘇文傑', lv: '會員2', rm: '', aum: [60, 60] },
    'R512***333': { birth: '1969/06/06', name: '周美君', lv: '會員4', rm: '10471 黃建宏', aum: [1200, 1180] },
    'Q106***888': { birth: '1978/10/21', name: '游文彬', lv: '會員3', rm: '10533 林怡君', aum: [1400, 1350] },
    'Q130***111': { birth: '2005/03/03', name: '游承翰', lv: '會員1', rm: '10533 林怡君', aum: [700, 690] },
    'A232***468': { birth: '2010/09/18', name: '王小晴', lv: '會員1', rm: '10533 林怡君', aum: [20, 20] }
  };
  var BRANCH = { '10533 林怡君': '信義分行', '10288 陳志豪': '板橋分行', '10471 黃建宏': '東門分行' };

  // 既有家庭成員也當成可查到的顧客
  MS.data.FAMILIES.forEach(function (f) {
    f.members.forEach(function (m) {
      if (!C[m.id]) C[m.id] = { birth: m.birth || '', name: m.name, lv: m.lv, rm: f.rm, aum: [m.aum, m.aum], fam: f.key };
      else C[m.id].fam = f.key;
    });
  });
  function find(id, birth) { var c = C[id]; return c && (!c.birth || !birth || c.birth === birth) ? c : null; }
  function family(key) { return MS.data.FAMILIES.filter(function (f) { return f.key === key; })[0]; }

  /* ------------------------------------------------------------ 申請案件 */

  var CASES = [
    { no: 'FA-202612-006', date: '2026/12/02', upd: '2026/12/02', head: 'M310***246', name: '吳志偉', plv: '會員4', flv: '', branch: '信義分行', rm: '10533 林怡君', status: '理專處理中', mode: 'new' },
    { no: 'FA-202612-004', date: '2026/12/01', upd: '2026/12/01', head: 'A123***789', name: '王大明', plv: '會員4', flv: '家庭會員4', branch: '信義分行', rm: '10533 林怡君', status: '主管覆核中', mode: 'edit', fam: 'F1' },
    { no: 'FA-202611-012', date: '2026/11/28', upd: '2026/11/29', head: 'Q106***888', name: '游文彬', plv: '會員3', flv: '', branch: '信義分行', rm: '10533 林怡君', status: '主管退回', mode: 'new' },
    { no: 'FA-202611-008', date: '2026/11/25', upd: '2026/11/25', head: 'M209***963', name: '蔡宜蓁', plv: '會員3', flv: '家庭會員4', branch: '東門分行', rm: '10471 黃建宏', status: '主管覆核中', mode: 'cancel', fam: 'F5' },
    { no: 'FA-202611-003', date: '2026/11/05', upd: '2026/11/06', head: 'C101***321', name: '李志強', plv: '會員5', flv: '家庭會員5', branch: '信義分行', rm: '10533 林怡君', status: '已結案', mode: 'new', fam: 'F2' },
    { no: 'FA-202503-001', date: '2025/03/01', upd: '2025/03/03', head: 'A123***789', name: '王大明', plv: '會員4', flv: '家庭會員4', branch: '信義分行', rm: '10533 林怡君', status: '已結案', mode: 'new', fam: 'F1' },
    { no: 'FA-202611-001', date: '2026/11/02', upd: '2026/11/04', head: 'R512***333', name: '周美君', plv: '會員4', flv: '', branch: '東門分行', rm: '10471 黃建宏', status: '已銷案', mode: 'new' },
    { no: 'FA-202610-005', date: '2026/10/15', upd: '2026/10/16', head: 'M310***246', name: '吳志偉', plv: '會員4', flv: '', branch: '信義分行', rm: '10533 林怡君', status: '已銷案', mode: 'new' }
  ];
  var STATUS_BADGE = { '理專處理中': 'draft', '主管覆核中': 'info', '主管退回': 'error', '已結案': 'published', '已銷案': 'archived' };
  var STAB_OF = { '理專處理中': 'ongoing', '主管退回': 'ongoing', '主管覆核中': 'review', '已結案': 'closed', '已銷案': 'voided' };
  var MODE_LABEL = { new: '新申請', edit: '編輯成員', cancel: '取消家庭會員' };

  function role() { return state.role || 'rm'; }
  function isMaker() { return role() === 'rm' || role() === 'hqm'; }
  function isChecker() { return role() === 'bm' || role() === 'hqc'; }
  function visibleCases() {
    return CASES.filter(function (c) {
      if (role() === 'rm') return c.rm === ME;
      if (role() === 'bm') return c.branch === MY_BRANCH;
      return true;
    });
  }

  MS.R.applyCases = function () {
    var tab = state.stab || 'ongoing';
    var list = MS.paginate('fam', visibleCases().filter(function (c) { return STAB_OF[c.status] === tab; }));
    if (!list.length) return '<div class="mr-empty">沒有' + { ongoing: '進行中', review: '待放行', closed: '已結案', voided: '已銷案' }[tab] + '的申請案件</div>';
    return '<table class="mr-table ms-sticky"><thead><tr><th>操作</th><th>案件編號</th><th>申請日期</th><th>資料更新日期</th><th>主戶</th><th>個人會員等級</th><th>家庭會員等級</th><th>所屬分行</th><th>所屬理專</th><th>申請狀態</th></tr></thead><tbody>' +
      list.map(function (c) {
        var ops = '<button class="btn btn--secondary btn--sm" type="button" data-action="fa-open" data-no="' + c.no + '">' + ((c.status === '理專處理中' || c.status === '主管退回') && isMaker() ? '編輯' : c.status === '主管覆核中' && isChecker() ? '覆核' : '查看') + '</button>';
        if (c.status === '已結案' && c.fam) ops += ' <button class="btn btn--ghost btn--sm" type="button" data-set="screen=detail;cust=' + family(c.fam).head + ';fam=' + c.fam + ';dtab=family" data-noactive>家庭會員明細</button>';
        return '<tr' + (c.status === '主管退回' ? ' class="sev-err"' : '') + '><td>' + ops + '</td><td>' + c.no + '</td><td>' + c.date + '</td><td>' + c.upd + '</td><td>' + h.who(c.name, c.head) + '</td><td>' + h.lv(c.plv) + '</td><td>' + (c.flv ? h.lv(c.flv) : '<span class="mr-muted">—</span>') + '</td><td>' + c.branch + '</td><td>' + c.rm + '</td>' +
          '<td><span class="badge badge--' + STATUS_BADGE[c.status] + '">' + c.status + '</span></td></tr>';
      }).join('') + '</tbody></table>';
  };

  MS.R.famCount = function (el) {
    var t = el.getAttribute('data-tab');
    var n = state.tab1 === 'supp' ? (MS.suppCount ? MS.suppCount(t) : 0) : visibleCases().filter(function (c) { return STAB_OF[c.status] === t; }).length;
    return n ? '<span class="ms-subtabs__count">' + n + '</span>' : '';
  };

  /* ------------------------------------------------------------ 表單模型 */

  var F = (MS.F = null);

  function member(id, kind, rel) {
    var c = C[id] || {};
    return { id: id, birth: c.birth, name: c.name, lv: c.lv, rm: c.rm, fam: c.fam, pending: c.pending, aum: c.aum || [0, 0], rel: rel || '', kind: kind, remove: false };
  }
  function blank(mode) {
    return { mode: mode, no: 'FA-202612-007', status: 'draft', headId: '', headBirth: '', head: null, queried: false, members: [], files: [], calc: null, stale: false,
      addId: '', addBirth: '', applicant: 'head', opinion: '', tried: false, returnedNote: '', fam: null };
  }
  function fromFamily(key, mode) {
    var f = family(key);
    var x = blank(mode);
    x.fam = key; x.queried = true;
    x.headId = f.headId; x.head = C[f.headId] || { name: f.headName, lv: f.members[0].lv, rm: f.rm };
    x.members = f.members.map(function (m) { return member(m.id, m.rel === '主戶' ? 'head' : 'existing', m.rel); });
    return x;
  }
  function fromCase(no) {
    var c = CASES.filter(function (x) { return x.no === no; })[0];
    var x;
    if (c.no === 'FA-202612-006') {
      x = blank('new'); x.headId = c.head; x.headBirth = '1975/04/12'; x.head = C[c.head]; x.queried = true;
      x.members = [member('M310***246', 'head', '主戶'), member('M311***357', 'new', '配偶'), member('M330***468', 'new', '父子'), member('M331***579', 'new', '父女')];
      x.files = [{ name: '家庭會員申請書_吳志偉.pdf', desc: '申請書（親簽）', by: '10533 林怡君', time: '2026/12/02 09:40' }];
    } else if (c.no === 'FA-202611-012') {
      x = blank('new'); x.headId = c.head; x.headBirth = '1978/10/21'; x.head = C[c.head]; x.queried = true;
      x.members = [member('Q106***888', 'head', '主戶'), member('Q130***111', 'new', '父子')];
      x.files = [{ name: '家庭會員申請書_游文彬.pdf', desc: '申請書（親簽）', by: '10533 林怡君', time: '2026/11/28 14:02' }];
      x.calc = calc(x);
      x.returnedNote = '親屬關係佐證文件未上傳（戶籍謄本），請補件後重送。—— 2026/11/29・營業單位主管 10305 張雅惠';
    } else if (c.mode === 'edit') {
      x = fromFamily(c.fam, 'edit');
      x.members.push(member('A232***468', 'new', '父女'));
      x.files = [{ name: '家庭會員變更申請書_王大明.pdf', desc: '變更申請書（親簽）', by: '10533 林怡君', time: '2026/12/01 16:20' }, { name: '戶籍謄本_王小晴.pdf', desc: '親屬關係佐證', by: '10533 林怡君', time: '2026/12/01 16:21' }];
    } else if (c.mode === 'cancel') {
      x = fromFamily(c.fam, 'cancel');
      x.files = [{ name: '家庭會員取消申請書_蔡宜蓁.pdf', desc: '取消申請書（親簽）', by: '10471 黃建宏', time: '2026/11/25 11:05' }];
    } else {
      x = fromFamily(c.fam, 'new');
      x.files = [{ name: '家庭會員申請書.pdf', desc: '申請書（親簽）', by: c.rm, time: c.date + ' 10:00' }];
      x.calc = calc(x);
    }
    x.no = c.no;
    x.status = { '理專處理中': 'draft', '主管退回': 'returned', '主管覆核中': 'review', '已結案': 'closed' }[c.status];
    x.caseRm = c.rm; x.caseBranch = c.branch;
    return x;
  }
  MS.buildApply = { blank: blank, fromCase: fromCase, fromFamily: fromFamily };

  function active() { return F.members.filter(function (m) { return !m.remove; }); }
  function editable() { return (F.status === 'draft' || F.status === 'returned') && isMaker(); }
  function calc(x) {
    var mem = x.members.filter(function (m) { return !m.remove; });
    var t1 = mem.reduce(function (s, m) { return s + m.aum[0]; }, 0);
    var t2 = mem.reduce(function (s, m) { return s + m.aum[1]; }, 0);
    var level = t1 >= 6000 && t2 >= 6000 ? '家庭會員5' : t1 >= 2000 && t2 >= 2000 ? '家庭會員4' : '';
    return { t1: t1, t2: t2, level: level };
  }

  /* ------------------------------------------------------------ 檢核（訊息為規格條件，正式文字待業務提供） */

  function checks() {
    var out = [];
    var err = function (msg, sec, idx) { out.push({ sev: 'err', msg: msg, sec: sec, idx: idx }); };
    if (F.mode === 'new') {
      if (!F.queried) err('請先查詢主戶資料', 'head');
      else if (!F.head) err('查無主戶資料', 'head');
      else {
        if (F.head.lv === '非會員') err('主戶非個人會員身分', 'head');
        if (role() === 'rm' && F.head.rm !== ME) err('主戶非名下經管顧客', 'head');
        if (F.head.fam) err('主戶屬其他家庭成員之一（含申請中、已生效）', 'head');
      }
    }
    var headRm = F.head ? F.head.rm : '';
    F.members.forEach(function (m, i) {
      if (m.remove || m.kind === 'existing' || (m.kind === 'head' && F.mode !== 'new')) return;
      var who = m.name + '（' + m.id + '）';
      if (!m.rel) err(who + '：「關係」為必填欄位', 'members', i);
      if (m.kind === 'head') return;
      if (!m.rm) err(who + '：家庭成員無歸屬理專', 'members', i);
      else if (role() === 'rm' && m.rm !== ME) err(who + '：家庭成員非名下經管顧客', 'members', i);
      else if (m.rm !== headRm) err(who + '：家庭成員歸屬理專須與主戶相同（訊息待提供）', 'members', i);
      if (m.lv === '非會員') err(who + '：家庭成員非個人會員身分', 'members', i);
      if (m.fam) err(who + '：已完成申請之顧客不得重複（屬其他家庭成員）', 'members', i);
      if (m.pending) err(who + '：家庭成員為「案件申請中」狀態（' + m.pending + '）', 'members', i);
    });
    if (F.mode !== 'cancel' && active().length < 2) {
      err(F.mode === 'edit' ? '刪除後家庭成員人數小於2人，無法送出；如需解散請改用「取消家庭會員」（訊息待提供）' : '家庭人數小於2人', 'members');
    }
    if (F.mode === 'edit' && !F.members.some(function (m) { return m.kind === 'new' || m.remove; })) err('尚未新增或刪除任何成員', 'members');
    if (!F.files.length) err('申請書／證明文件為必填', 'files');
    if (F.mode === 'new') {
      if (!F.calc || F.stale) err('AuM資產未計算完畢', 'calc');
      else if (!F.calc.level) err('未達家庭會員門檻', 'calc');
    }
    return out;
  }
  MS.applyChecks = function () { return checks(); };
  function rowErrors(i) { return checks().filter(function (c) { return c.idx === i; }); }

  /* ------------------------------------------------------------ 表單呈現 */

  var RELS = ['主戶', '配偶', '父子', '父女', '母子', '母女', '其他'];
  function sec(id, title, sub, body, tools) {
    return '<section class="card mr-card fa-sec" id="fa-' + id + '"><div class="mr-card__head"><div><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (tools || '') + '</div>' + body + '</section>';
  }

  function headSection() {
    var canQuery = editable() && F.mode === 'new';
    var form = canQuery ? '<div class="mr-filter" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;padding:0 0 var(--space-4)"><label class="field"><span class="field__label">身分證字號 <span style="color:var(--red-700)">*</span></span><input class="input" data-f="headId" value="' + F.headId + '" placeholder="主戶身分證字號"></label>' +
      '<label class="field"><span class="field__label">顧客生日 <span style="color:var(--red-700)">*</span></span><input class="input" data-f="headBirth" value="' + F.headBirth + '" placeholder="YYYY/MM/DD"></label><div class="mr-filter__btns"><button class="btn btn--primary" type="button" data-action="fa-query">查詢</button></div></div>' : '';
    var hd = F.head;
    var info = hd ? '<dl class="mr-info"><div><dt>顧客姓名</dt><dd>' + hd.name + '</dd></div><div><dt>身分證字號</dt><dd style="font-family:var(--font-mono)">' + F.headId + '</dd></div><div><dt>所屬分行</dt><dd>' + (BRANCH[hd.rm] || '—') + '</dd></div><div><dt>所屬理專</dt><dd>' + (hd.rm || '—') + '</dd></div>' +
      '<div><dt>個人會員等級</dt><dd>' + h.lv(hd.lv) + '</dd></div><div><dt>家庭會員等級</dt><dd>' + (F.fam ? h.lv(family(F.fam).lv) : hd.fam ? h.lv(family(hd.fam).lv) : '<span class="mr-muted">非家庭會員</span>') + '</dd></div>' +
      '<div class="is-wide"><dt>顧客AuM查詢</dt><dd><a class="mr-link" href="chatbot.html" target="_blank" rel="noopener">開啟個人 360 ↗</a></dd></div></dl>'
      : (F.queried ? '<div class="mr-banner mr-banner--error" style="margin:0"><span class="mr-banner__icon">✕</span><div>查無主戶資料</div></div>' : '<p class="mr-muted" style="font-size:var(--text-sm)">輸入主戶身分證字號與生日後查詢；查詢時檢核主戶是否為個人會員、名下經管顧客、是否已屬其他家庭。（原型：M310***246／1975/04/12）</p>');
    var errs = checks().filter(function (c) { return c.sec === 'head' && F.queried; });
    var msg = errs.length && F.head ? '<div class="fa-msgs">' + errs.map(function (c) { return '<span class="mr-msg">' + c.msg + '</span>'; }).join('') + '</div>' : '';
    return sec('head', '1. 主戶資料', F.mode === 'new' ? '申請人＝主戶' : '既有家庭戶・' + family(F.fam).no, '<div class="mr-card__body">' + form + info + msg + '</div>');
  }

  function membersSection() {
    var can = editable() && F.mode !== 'cancel';
    var selfOnly = F.mode === 'edit' && F.applicant !== 'head';
    var rows = F.members.map(function (m, i) {
      var errs = F.tried || F.mode !== 'new' ? rowErrors(i) : [];
      var tag = m.kind === 'new' ? '<span class="ms-mark ms-mark--added">新增</span>' : m.kind === 'existing' ? '<span class="ms-mark fa-mark--existing">既有</span>' : '';
      if (m.remove) tag = '<span class="ms-mark fa-mark--removed">將刪除</span>';
      var rel = can && m.kind === 'new' ? '<select class="input select ms-edit" data-f="rel:' + i + '"><option value="">請選擇</option>' + RELS.slice(1).map(function (r) { return '<option' + (r === m.rel ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select>' : (m.rel || '<span class="mr-muted">—</span>');
      var op = '';
      if (can) {
        if (m.kind === 'head') op = '<button class="btn btn--ghost btn--sm" type="button" disabled title="主戶不得刪除本人">刪除</button>';
        else if (m.kind === 'new') op = '<button class="btn btn--ghost btn--sm" type="button" data-action="fa-del" data-idx="' + i + '">刪除</button>';
        else {
          var allowed = !selfOnly || F.applicant === m.id;
          op = '<button class="btn btn--ghost btn--sm" type="button" data-action="fa-del" data-idx="' + i + '"' + (allowed ? '' : ' disabled title="由家庭成員本人提出時，僅可刪除自己"') + '>' + (m.remove ? '復原' : '刪除') + '</button>';
        }
      }
      return '<tr class="' + (m.remove ? 'is-removed' : '') + (errs.length ? ' sev-err' : '') + '"><td class="is-num">' + (i + 1) + '</td><td><span class="ms-who"><strong>' + m.name + ' ' + tag + '</strong><small>' + m.id + '</small></span>' +
        (errs.length ? '<div class="fa-msgs">' + errs.map(function (c) { return '<span class="mr-msg">' + c.msg.replace(/^.+?：/, '') + '</span>'; }).join('') + '</div>' : '') + '</td>' +
        '<td>' + rel + '</td><td>' + h.lv(m.lv) + '</td><td>' + (m.fam ? h.lv(family(m.fam).lv) : '<span class="mr-muted">—</span>') + '</td><td>' + (m.rm || '<span class="mr-muted">無</span>') + '</td><td class="is-num">' + op + '</td></tr>';
    }).join('');
    var add = can && !selfOnly && (F.mode === 'edit' || F.head) ? '<div class="fa-add"><span class="field__label">新增家庭成員</span><input class="input" data-f="addId" value="' + F.addId + '" placeholder="身分證字號"><input class="input" data-f="addBirth" value="' + F.addBirth + '" placeholder="生日 YYYY/MM/DD"><button class="btn btn--secondary" type="button" data-action="fa-add">引入顧客資料</button>' +
      '<span class="mr-muted" style="font-size:var(--text-xs)">原型：M311***357、M330***468、M331***579（理專不同）、Z901***112（非會員）、T106***999（申請中）、A232***468</span></div>' : '';
    var applicant = F.mode === 'edit' && editable() ? '<div class="fa-applicant"><span class="field__label">申請人</span><select class="input select" data-f="applicant" style="width:auto"><option value="head"' + (F.applicant === 'head' ? ' selected' : '') + '>主戶 ' + (F.head ? F.head.name : '') + '（可新增成員、刪除其他成員）</option>' +
      F.members.filter(function (m) { return m.kind === 'existing'; }).map(function (m) { return '<option value="' + m.id + '"' + (F.applicant === m.id ? ' selected' : '') + '>家庭成員本人 ' + m.name + '（僅可刪除自己）</option>'; }).join('') + '</select></div>' : '';
    var count = active().length;
    var sub = F.mode === 'cancel' ? '取消後主戶與所有成員的家庭會員關係一併解除' : '成員共 ' + count + ' 人' + (F.mode === 'edit' ? '（新增 ' + F.members.filter(function (m) { return m.kind === 'new'; }).length + '、將刪除 ' + F.members.filter(function (m) { return m.remove; }).length + '）' : '') + '・須為主戶之配偶或直系血親、同一歸屬理專';
    var memErr = checks().filter(function (c) { return c.sec === 'members' && c.idx === undefined; });
    var showMemErr = memErr.length && (F.tried || F.mode === 'edit');
    return sec('members', '2. 家庭成員', sub, applicant + '<div class="ms-wide"><table class="mr-table fa-members"><thead><tr><th class="is-num">No</th><th>家庭成員</th><th>關係</th><th>個人會員等級</th><th>家庭會員等級</th><th>所屬理專</th><th class="is-num">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (showMemErr ? '<div class="mr-card__body" style="padding-top:var(--space-3);padding-bottom:0">' + memErr.map(function (c) { return '<span class="mr-msg">' + c.msg + '</span>'; }).join('') + '</div>' : '') + add);
  }

  function filesSection() {
    var can = editable();
    var rows = F.files.length ? F.files.map(function (f, i) {
      return '<tr><td><span class="fa-file">PDF</span> ' + f.name + '</td><td>' + f.desc + '</td><td>' + f.by + '</td><td>' + f.time + '</td><td class="is-num"><button class="btn btn--ghost btn--sm" type="button" data-action="toast" data-msg="已開啟檔案（示意）">檢視</button>' + (can ? '<button class="btn btn--ghost btn--sm" type="button" data-action="fa-file-del" data-idx="' + i + '">刪除</button>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="mr-empty">尚未上傳。' + { new: '新申請', edit: '每次異動', cancel: '取消家庭會員' }[F.mode] + '都須上傳申請書／證明文件。</td></tr>';
    return sec('files', '3. 證明文件與申請書', '申請書正本由營業單位控管保存；親屬關係由分行線下審核', '<div class="mr-table-wrap"><table class="mr-table"><thead><tr><th>檔案名稱</th><th>檔案說明</th><th>上傳人員</th><th>上傳時間</th><th class="is-num">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>',
      can ? '<button class="btn btn--secondary btn--sm" type="button" data-action="fa-file-open">＋ 上傳檔案</button>' : '');
  }

  function calcSection() {
    if (F.mode !== 'new') {
      var f = family(F.fam);
      return sec('calc', '4. 家庭會員等級', '', '<div class="mr-card__body"><p style="font-size:var(--text-sm)">目前 ' + h.lv(f.lv) + '。' + (F.mode === 'edit' ? '新增／刪除成員放行後即生效，<b>新等級次月開始滾算</b>，本次不需計算 AuM。' : '取消後主戶與所有成員的家庭會員關係一併解除。') + '</p></div>');
    }
    var can = editable();
    var body;
    if (state.facalc === 'running') body = '<div class="ms-progress"><div class="ms-progress__text"><span>計算中…（T-1：2026/11、T-2：2026/10）</span><span></span></div><div class="ms-progress__track"><div class="ms-progress__bar" style="width:60%"></div></div></div>';
    else if (!F.calc) body = '<div class="mr-card__body"><p class="mr-muted" style="font-size:var(--text-sm)">成員確定後按「開始計算」，加總全體成員 T-1、T-2 的 AuM（不含 LuM）。</p></div>';
    else {
      body = (F.stale ? '<div class="mr-banner mr-banner--warn" style="margin:var(--space-4) var(--space-5) 0"><span class="mr-banner__icon">!</span><div>成員已變動，以下結果已失效，請重新計算。</div></div>' : '') +
        '<div class="mr-table-wrap"><table class="mr-table"><thead><tr><th class="is-num">T-1 AuM（2026/11）</th><th class="is-num">T-2 AuM（2026/10）</th><th>符合家庭會員資格</th></tr></thead><tbody><tr' + (F.stale ? ' style="opacity:.5"' : '') + '><td class="is-num">' + h.amt(F.calc.t1) + '</td><td class="is-num">' + h.amt(F.calc.t2) + '</td><td>' +
        (F.calc.level ? '<span class="ms-check__line ms-check--ok"><span class="ms-check__icon">✓</span>符合（連續兩個月達 ' + (F.calc.level === '家庭會員5' ? '6,000' : '2,000') + ' 萬）</span>' : '<span class="ms-check__line ms-check--err"><span class="ms-check__icon">✕</span>未達門檻（任一月份未達 2,000 萬）</span>') + '</td></tr></tbody></table></div>';
    }
    var level = '<div class="fa-level"><span class="mr-muted">5. 符合之家庭會員等級</span>' + (F.calc && !F.stale ? (F.calc.level ? h.lv(F.calc.level) + '<small>放行後全體成員皆成為' + F.calc.level + '家庭會員</small>' : '<b style="color:var(--red-700)">未達門檻，申請失敗</b>') : '<span class="mr-muted">— 計算後顯示</span>') + '</div>';
    return sec('calc', '4. 家庭成員總計', '門檻：T-1、T-2 家庭 AuM 皆 ≥ 2,000 萬為家庭會員4，皆 ≥ 6,000 萬為家庭會員5', body + level,
      can ? '<button class="btn btn--secondary btn--sm" type="button" data-action="fa-calc">' + (F.calc ? '重新計算' : '開始計算') + '</button>' : '');
  }

  function reviewSection() {
    if (F.status !== 'review') return '';
    if (!isChecker()) return '<div class="mr-banner mr-banner--info"><span class="mr-banner__icon">i</span><div>案件由營業單位主管覆核；總行主管可代為放行。（左下角切換「營業單位主管」或「總行主管」）</div></div>';
    return sec('review', '覆核意見', '退回時必填', '<div class="mr-card__body ms-review"><textarea class="textarea" rows="3" data-f="opinion" placeholder="例：請補上親屬關係佐證文件">' + F.opinion + '</textarea></div>');
  }

  function stepsBar() {
    var cur = { draft: 0, returned: 0, review: 1, closed: 2 }[F.status];
    return '<ol class="mr-steps mr-steps--compact" style="margin-bottom:var(--space-4)">' + ['建檔', '主管覆核', '放行生效'].map(function (l, i) {
      return '<li class="mr-step' + (i < cur ? ' is-done' : i === cur ? ' is-current' : '') + '"><span class="mr-step__dot"></span><span class="mr-step__label">' + l + '</span></li>';
    }).join('') + '</ol>';
  }

  function headerBlock() {
    var badge = { draft: ['draft', '理專處理中'], returned: ['error', '主管退回'], review: ['info', '主管覆核中'], closed: ['published', '已結案'] }[F.status];
    var title = MODE_LABEL[F.mode] + (F.mode === 'new' ? '' : '・' + (F.head ? F.head.name : '') + ' 家');
    var tools = '';
    if (F.status === 'closed' && isMaker() && F.fam && family(F.fam)) {
      tools = '<div style="display:flex;gap:var(--space-2)"><button class="btn btn--secondary" type="button" data-action="fs-new" data-fam="' + F.fam + '">補件</button><button class="btn btn--secondary" type="button" data-action="fa-edit-family" data-fam="' + F.fam + '">編輯成員</button><button class="btn btn--danger" type="button" data-action="fa-cancel-family" data-fam="' + F.fam + '">取消家庭會員</button></div>';
    }
    return '<div class="ms-toolbar"><button class="ms-back" type="button" data-set="screen=main" data-noactive>返回家庭會員查詢</button></div>' +
      '<div class="mr-head"><div><h1>家庭會員' + title + ' <span class="badge badge--' + badge[0] + '">' + badge[1] + '</span></h1><p>' + F.no + '・建檔 ' + (F.caseRm || (role() === 'rm' ? ME : '10512 王小明')) + '・' + (F.caseBranch || '信義分行') + '</p></div>' + tools + '</div>' + stepsBar() +
      (F.status === 'returned' ? '<div class="mr-banner mr-banner--error"><span class="mr-banner__icon">↩</span><div><strong>主管退回：</strong>' + F.returnedNote + '<br><span class="mr-muted">可「編輯」調整後重新送出，或「銷案」刪除本次申請。</span></div></div>' : '') +
      (F.mode === 'edit' && F.fam === 'F1' ? '<div class="mr-banner mr-banner--info"><span class="mr-banner__icon">i</span><div>此家庭目前有<strong>家庭體驗名單</strong>（名單上傳強押，至 2027/12/31）。透過申請新增成員且檢核通過時，將取消體驗名單效期。</div></div>' : '') +
      (F.mode === 'cancel' ? '<div class="mr-banner mr-banner--warn"><span class="mr-banner__icon">!</span><div><strong>取消家庭會員</strong>：放行後主戶與所有家庭成員之家庭會員關係一併解除，且無法復原或修改。</div></div>' : '');
  }

  // 送出後頁首列出所有阻擋項目，點擊跳到對應區塊（12/02 決議採 A：送出時檢核）
  function errorPanel() {
    if (!F.tried || !editable()) return '';
    var errs = checks();
    if (!errs.length) return '';
    var label = { head: '主戶資料', members: '家庭成員', files: '證明文件', calc: '家庭成員總計' };
    return '<div class="mr-banner mr-banner--error fa-errpanel" role="alert"><span class="mr-banner__icon">✕</span><div><strong>無法送出，請處理以下 ' + errs.length + ' 項：</strong><ul class="ms-list" style="margin-top:6px">' +
      errs.map(function (c) { return '<li><button class="mr-link" type="button" data-action="fa-jump" data-sec="' + c.sec + '">' + label[c.sec] + '</button>：' + c.msg + '</li>'; }).join('') + '</ul></div></div>';
  }

  function actionBar() {
    if (editable()) {
      var n = F.tried ? checks().length : 0;
      var hint = n ? '<span style="color:var(--red-700);font-weight:600">尚有 ' + n + ' 項須處理</span>' : '送出時一併檢核，未通過的項目會列在頁首';
      return '<div class="mr-actionbar"><span class="mr-actionbar__hint">' + hint + '</span>' +
        (F.no !== 'FA-202612-007' ? '<button class="btn btn--ghost" type="button" data-action="fa-void">銷案</button>' : '<button class="btn btn--ghost" type="button" data-set="screen=main" data-noactive>取消</button>') +
        '<button class="btn btn--secondary" type="button" data-action="fa-save">暫存</button><button class="btn btn--primary" type="button" data-action="fa-submit">' + (F.mode === 'cancel' ? '送出取消申請' : '送出覆核') + '</button></div>';
    }
    if (F.status === 'review' && isChecker()) {
      return '<div class="mr-actionbar"><span class="mr-actionbar__hint">放行後即生效' + (role() === 'hqc' ? '（總行主管可代為放行分行案件）' : '') + '</span><button class="btn btn--secondary" type="button" data-action="fa-reject">退回</button><button class="btn btn--primary" type="button" data-action="fa-approve">放行</button></div>';
    }
    return '';
  }

  MS.R.applyForm = function () {
    if (!F) return '';
    return headerBlock() + errorPanel() + headSection() + membersSection() + filesSection() + calcSection() + reviewSection() + actionBar();
  };

  /* ------------------------------------------------------------ 動作 */

  var A = MS.actions;
  var toast = h.toast;
  function open(x) { F = MS.F = x; state.facalc = 'idle'; window.scrollTo(0, 0); MS.set('screen=form'); }
  function invalidate() { if (F.mode === 'new' && F.calc) F.stale = true; }

  A['fa-new'] = function () { open(blank('new')); };
  A['fa-open'] = function (t) { open(fromCase(t.getAttribute('data-no'))); };
  A['fa-edit-family'] = function (t) { open(fromFamily(t.getAttribute('data-fam'), 'edit')); };
  A['fa-cancel-family'] = function (t) { open(fromFamily(t.getAttribute('data-fam'), 'cancel')); };
  A['fa-query'] = function () {
    F.queried = true;
    F.head = find(F.headId, F.headBirth);
    F.members = F.head ? [member(F.headId, 'head', '主戶')] : [];
    F.calc = null; F.stale = false;
    MS.render();
    var errs = checks().filter(function (c) { return c.sec === 'head'; });
    toast(!F.head ? '查無主戶資料' : errs.length ? '主戶檢核未通過：' + errs[0].msg : '已帶入主戶資料', !F.head || errs.length > 0);
  };
  A['fa-add'] = function () {
    var c = find(F.addId, F.addBirth);
    if (!F.addId || !F.addBirth) { toast('請輸入身分證字號與生日', true); return; }
    if (!c) { toast('查無顧客資料', true); return; }
    if (F.members.some(function (m) { return m.id === F.addId; })) { toast('此顧客已在家庭成員中', true); return; }
    F.members.push(member(F.addId, 'new', ''));
    F.addId = ''; F.addBirth = '';
    invalidate(); MS.render(); toast('已引入 ' + c.name + '，請選擇關係');
  };
  A['fa-del'] = function (t) {
    var i = Number(t.getAttribute('data-idx'));
    var m = F.members[i];
    if (m.kind === 'new') F.members.splice(i, 1); else m.remove = !m.remove;
    invalidate(); MS.render();
  };
  A['fa-calc'] = function () {
    if (!F.head) { toast('請先查詢主戶資料', true); return; }
    MS.set('facalc=running');
    setTimeout(function () { F.calc = calc(F); F.stale = false; MS.set('facalc=idle'); toast(F.calc.level ? '計算完成：符合' + F.calc.level : '計算完成：未達家庭會員門檻', !F.calc.level); }, 700);
  };
  A['fa-file-open'] = function () { document.getElementById('dlg-fafile').showModal(); };
  A['fa-file-save'] = function () {
    var d = document.getElementById('dlg-fafile');
    var name = d.querySelector('[data-fafile="name"]').value.trim() || '家庭會員申請書.pdf';
    var desc = d.querySelector('[data-fafile="desc"]').value.trim();
    if (!desc) { toast('請輸入檔案說明', true); return; }
    var target = state.screen === 'supp' && MS.S ? MS.S : F;
    target.files.push({ name: name, desc: desc, by: role() === 'rm' ? ME : '10512 王小明', time: TODAY + ' 10:30' });
    d.close(); MS.render(); toast('已上傳檔案');
  };
  A['fa-file-del'] = function (t) { F.files.splice(Number(t.getAttribute('data-idx')), 1); MS.render(); };
  A['fa-jump'] = function (t) {
    var el = document.getElementById('fa-' + t.getAttribute('data-sec'));
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.remove('is-flash'); void el.offsetWidth; el.classList.add('is-flash'); }
  };
  A['fa-save'] = function () { toast('已暫存'); };
  function done(msg) { toast(msg); setTimeout(function () { F = MS.F = null; MS.set('screen=main;tab1=apply'); }, 700); }
  A['fa-submit'] = function () {
    F.tried = true;
    var errs = checks();
    MS.render();
    if (errs.length) { toast('尚有 ' + errs.length + ' 項須處理，無法送出', true); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (F.mode === 'cancel') { document.getElementById('dlg-facancel').showModal(); return; }
    done('已送出，待主管覆核（示意）');
  };
  A['fa-cancel-confirm'] = function () { document.getElementById('dlg-facancel').close(); done('已送出取消申請，待主管覆核（示意）'); };
  A['fa-void'] = function () { document.getElementById('dlg-favoid').showModal(); };
  A['fa-void-confirm'] = function () { document.getElementById('dlg-favoid').close(); done('已銷案，既有已生效之家庭成員不受影響'); };
  A['fa-reject'] = function () {
    var op = document.querySelector('[data-f="opinion"]');
    if (!F.opinion.trim()) { if (op) { op.classList.add('is-invalid'); op.focus(); } toast('退回時須填寫覆核意見', true); return; }
    done('已退回（示意）');
  };
  A['fa-approve'] = function () { done('已放行，家庭會員註記即日生效；新等級次月開始滾算（示意）'); };

  // 表單輸入即時寫回模型
  function bind(e) {
    var k = e.target.getAttribute && e.target.getAttribute('data-f');
    if (!k || !F) return;
    var v = e.target.value;
    if (k.indexOf('rel:') === 0) { F.members[Number(k.slice(4))].rel = v; if (e.type === 'change') MS.render(); return; }
    if (k === 'applicant') {
      F.applicant = v;
      if (v !== 'head') F.members.forEach(function (m) { if (m.kind === 'existing' && m.id !== v) m.remove = false; });
      if (v !== 'head') F.members = F.members.filter(function (m) { return m.kind !== 'new'; });
      MS.render(); return;
    }
    F[k] = k === 'opinion' ? v : v.trim();
  }
  document.addEventListener('input', bind);
  document.addEventListener('change', bind);

  MS.FA = { family: family, role: role, isMaker: isMaker, isChecker: isChecker, ME: ME, MY_BRANCH: MY_BRANCH, BRANCH: BRANCH, TODAY: TODAY };

  /* ------------------------------------------------------------ 初始化、對話框 */

  MS.setHooks.push(function (key, value, st) {
    // 從其他頁連過來：?screen=form&fmode=edit&fam=F1
    if (key === 'init' && st.screen === 'form') {
      if (st.fam && st.fam !== 'none' && (st.fmode === 'edit' || st.fmode === 'cancel')) F = MS.F = fromFamily(st.fam, st.fmode);
      else if (st.case) F = MS.F = fromCase(st.case);
      else F = MS.F = blank('new');
    }
  });

  MS.initHooks.push(function () {
    MS.injectHtml(
      '<dialog class="ms-dialog" id="dlg-fafile"><div class="ms-dialog__head"><h2>上傳檔案</h2><p>申請書（親簽）、親屬關係佐證或補件文件，支援 PDF／JPG／PNG。</p></div><div class="ms-dialog__body">' +
      '<div class="ms-drop" style="padding:var(--space-5)"><span class="ms-drop__icon">⇪</span><strong>拖曳檔案到這裡，或選擇檔案</strong><input class="input" data-fafile="name" value="戶籍謄本.pdf" style="max-width:260px" aria-label="檔案名稱（原型）"></div>' +
      '<label class="field"><span class="field__label">檔案說明 <span style="color:var(--red-700)">*</span></span><input class="input" data-fafile="desc" placeholder="例：親屬關係佐證（戶籍謄本）"></label></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--primary" type="button" data-action="fa-file-save">上傳</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-favoid"><div class="ms-dialog__head"><h2>銷案</h2></div><div class="ms-dialog__body"><p>請確認是否刪除本次申請項目，刪除後將無法復原及修改。</p><p class="mr-muted" style="font-size:var(--text-sm)">既有已生效之家庭成員不受影響。</p></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>返回</button><button class="btn btn--danger" type="button" data-action="fa-void-confirm">確認銷案</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-facancel"><div class="ms-dialog__head"><h2>取消家庭會員</h2></div><div class="ms-dialog__body"><p>請確認是否取消家庭會員？取消後，主戶與所有家庭成員之家庭會員關係將一併解除且無法復原或修改。</p></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>返回</button><button class="btn btn--danger" type="button" data-action="fa-cancel-confirm">確認送出</button></div></dialog>');
  });
})();
