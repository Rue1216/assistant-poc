/* ==========================================================================
   會員經營・家庭會員補件（補文件）原型邏輯（family-member.html「補件查詢」）
   依賴 membership.js、family-apply.js（MS.FA），須在其後載入。
   規格：docs/member/會員經營/3_家庭會員.md「12/7 更新需求」「補件查詢列表」。

   - 補件＝替已結案（已生效）的家庭補上文件，不異動成員；來源為「一般申請」或「人工上傳」
   - 入口：補件查詢列表「＋上傳補件」、已結案申請案件與家庭會員明細上的「補件」按鈕
   - 流程：經辦（分行／總行）建檔送出 → 主管（分行／總行）覆核放行
   - 表單把「原檔案附件」與「補件檔案」分兩塊；送出時檢核（同申請表單 A 版）
   ========================================================================== */

(function () {
  var MS = window.MS;
  var h = MS.h;
  var state = MS.state;
  var FA = MS.FA;

  /* ------------------------------------------------------------ 資料（示意） */

  // 家庭的原始來源與原檔案附件
  var ORIGIN = {
    F1: { src: '一般申請', caseNo: 'FA-202503-001', date: '2025/03/01', files: [
      { name: '家庭會員申請書_王大明.pdf', desc: '申請書（親簽）', by: '10533 林怡君', time: '2025/03/01 10:12' },
      { name: '戶籍謄本_王家.pdf', desc: '親屬關係佐證', by: '10533 林怡君', time: '2025/03/01 10:13' }] },
    F2: { src: '一般申請', caseNo: 'FA-202611-003', date: '2026/11/05', files: [
      { name: '家庭會員申請書_李志強.pdf', desc: '申請書（親簽）', by: '10533 林怡君', time: '2026/11/05 14:30' }] },
    F3: { src: '人工上傳', caseNo: 'APP-202412-001', date: '2024/12/20', files: [
      { name: '家庭會員名單_202412.xlsx', desc: '人工上傳名單（極致家庭保留一年）', by: '10512 王小明', time: '2024/12/20 15:02' }] },
    F4: { src: '人工上傳', caseNo: 'APP-202501-007', date: '2025/01/08', files: [
      { name: '家庭會員名單_202501.xlsx', desc: '人工上傳名單', by: '10533 林怡君', time: '2025/01/08 09:40' }] },
    F5: { src: '人工上傳', caseNo: 'APP-202506-012', date: '2025/06/01', files: [
      { name: '家庭會員名單_202506.xlsx', desc: '人工上傳名單', by: '10533 林怡君', time: '2025/06/01 11:20' }] }
  };

  var SUPPS = [
    { no: 'SU-202612-003', fam: 'F1', eff: '—', status: '經辦處理中', by: '10533 林怡君', date: '2026/12/05',
      files: [{ name: '戶籍謄本_王小安_更新.pdf', desc: '成員更新之親屬關係佐證', by: '10533 林怡君', time: '2026/12/05 16:10' }], note: '王小安戶籍遷入，補附最新戶籍謄本。' },
    { no: 'SU-202612-001', fam: 'F5', eff: '—', status: '主管覆核中', by: '10471 黃建宏', date: '2026/12/02',
      files: [{ name: '家庭會員申請書_蔡宜蓁.pdf', desc: '申請書（親簽，補件）', by: '10471 黃建宏', time: '2026/12/02 10:05' }, { name: '戶籍謄本_蔡家.pdf', desc: '親屬關係佐證', by: '10471 黃建宏', time: '2026/12/02 10:06' }],
      note: '人工上傳生效之家庭，補齊申請書與親屬關係佐證。' },
    { no: 'SU-202611-006', fam: 'F2', eff: '—', status: '主管退回', by: '10533 林怡君', date: '2026/11/27',
      files: [{ name: '戶籍謄本_李家.jpg', desc: '親屬關係佐證', by: '10533 林怡君', time: '2026/11/27 13:40' }], note: '補附戶籍謄本。',
      returned: '戶籍謄本影像模糊，請重新掃描後上傳。—— 2026/11/28・營業單位主管 10305 張雅惠' },
    { no: 'SU-202611-002', fam: 'F3', eff: '2026/11/20', status: '已結案', by: '10512 王小明', date: '2026/11/18',
      files: [{ name: '極致家庭申請書_周子豪.pdf', desc: '申請書（親簽，補件）', by: '10512 王小明', time: '2026/11/18 09:30' }], note: '極致家庭補齊申請書。' },
    { no: 'SU-202610-004', fam: 'F4', eff: '—', status: '已銷案', by: '10288 陳志豪', date: '2026/10/12',
      files: [], note: '誤建，銷案。' }
  ];
  var BADGE = { '經辦處理中': 'draft', '主管覆核中': 'info', '主管退回': 'error', '已結案': 'published', '已銷案': 'archived' };
  var STAB_OF = { '經辦處理中': 'ongoing', '主管退回': 'ongoing', '主管覆核中': 'review', '已結案': 'closed', '已銷案': 'voided' };

  function fam(key) { return FA.family(key); }
  function visible() {
    return SUPPS.filter(function (c) {
      var f = fam(c.fam);
      if (FA.role() === 'rm') return f.rm === FA.ME;
      if (FA.role() === 'bm') return FA.BRANCH[f.rm] === FA.MY_BRANCH;
      return true;
    });
  }
  MS.suppCount = function (tab) { return visible().filter(function (c) { return STAB_OF[c.status] === tab; }).length; };

  /* ------------------------------------------------------------ 補件查詢列表 */

  MS.R.suppCases = function () {
    var tab = state.stab || 'ongoing';
    var list = MS.paginate('fam', visible().filter(function (c) { return STAB_OF[c.status] === tab; }));
    if (!list.length) return '<div class="mr-empty">沒有' + { ongoing: '進行中', review: '待放行', closed: '已結案', voided: '已銷案' }[tab] + '的補件案件</div>';
    return '<table class="mr-table ms-sticky"><thead><tr><th>操作</th><th>家庭編號</th><th>原案件申請日期</th><th>補件生效日期</th><th>顧客</th><th>家庭會員等級</th><th>所屬分行</th><th>所屬理專</th><th>異動類別</th><th>補件狀態</th></tr></thead><tbody>' +
      list.map(function (c) {
        var f = fam(c.fam), o = ORIGIN[c.fam];
        var label = (c.status === '經辦處理中' || c.status === '主管退回') && FA.isMaker() ? '編輯' : c.status === '主管覆核中' && FA.isChecker() ? '覆核' : '查看';
        return '<tr' + (c.status === '主管退回' ? ' class="sev-err"' : '') + '><td><button class="btn btn--secondary btn--sm" type="button" data-action="fs-open" data-no="' + c.no + '">' + label + '</button></td>' +
          '<td style="font-family:var(--font-mono)">' + f.no + '</td><td>' + o.date + '</td><td>' + c.eff + '</td><td>' + h.who(f.headName, f.headId) + '</td><td>' + h.lv(f.lv) + '</td>' +
          '<td>' + (FA.BRANCH[f.rm] || '—') + '</td><td>' + f.rm + '</td><td><span class="ms-tag' + (o.src === '人工上傳' ? ' ms-tag--block' : '') + '">' + o.src + '</span></td>' +
          '<td><span class="badge badge--' + BADGE[c.status] + '">' + c.status + '</span></td></tr>';
      }).join('') + '</tbody></table>';
  };

  /* ------------------------------------------------------------ 補件表單 */

  var S = (MS.S = null);
  function blank(famKey) {
    return { no: 'SU-202612-004', fam: famKey || null, status: 'draft', files: [], note: '', opinion: '', query: '', tried: false, returned: '', by: FA.role() === 'rm' ? FA.ME : '10512 王小明' };
  }
  function fromCase(no) {
    var c = SUPPS.filter(function (x) { return x.no === no; })[0];
    var x = blank(c.fam);
    x.no = c.no; x.files = c.files.slice(); x.note = c.note; x.by = c.by; x.returned = c.returned || '';
    x.status = { '經辦處理中': 'draft', '主管退回': 'returned', '主管覆核中': 'review', '已結案': 'closed', '已銷案': 'voided' }[c.status];
    return x;
  }
  function editable() { return (S.status === 'draft' || S.status === 'returned') && FA.isMaker(); }
  function ongoingFor(key) { return SUPPS.some(function (c) { return c.fam === key && (STAB_OF[c.status] === 'ongoing' || STAB_OF[c.status] === 'review') && c.no !== S.no; }); }

  function checks() {
    var out = [];
    if (!S.fam) out.push({ sec: 'family', msg: '請先選擇要補件的家庭' });
    if (!S.files.length) out.push({ sec: 'newfiles', msg: '補件檔案為必填' });
    return out;
  }

  function sec(id, title, sub, body, tools) {
    return '<section class="card mr-card fa-sec" id="fs-' + id + '"><div class="mr-card__head"><div><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (tools || '') + '</div>' + body + '</section>';
  }
  function fileTable(files, can, emptyText) {
    var rows = files.length ? files.map(function (f, i) {
      return '<tr><td><span class="fa-file">' + (/\.xlsx$/.test(f.name) ? 'XLS' : /\.jpg$/.test(f.name) ? 'JPG' : 'PDF') + '</span> ' + f.name + '</td><td>' + f.desc + '</td><td>' + f.by + '</td><td>' + f.time + '</td>' +
        '<td class="is-num"><button class="btn btn--ghost btn--sm" type="button" data-action="toast" data-msg="已開啟檔案（示意）">檢視</button>' + (can ? '<button class="btn btn--ghost btn--sm" type="button" data-action="fs-file-del" data-idx="' + i + '">刪除</button>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="mr-empty">' + emptyText + '</td></tr>';
    return '<div class="mr-table-wrap"><table class="mr-table"><thead><tr><th>檔案名稱</th><th>檔案說明</th><th>上傳人員</th><th>上傳時間</th><th class="is-num">操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function familySection() {
    if (!S.fam) {
      var picker = editable() ? '<div class="mr-filter" style="grid-template-columns:minmax(0,1.4fr) auto;padding:0"><label class="field"><span class="field__label">家庭編號／主戶ID <span style="color:var(--red-700)">*</span></span><input class="input" data-s="query" value="' + S.query + '" placeholder="例：FM-000140 或主戶身分證號"></label><div class="mr-filter__btns"><button class="btn btn--primary" type="button" data-action="fs-pick">查詢</button></div></div>' +
        '<p class="mr-muted" style="font-size:var(--text-xs);margin-top:var(--space-2)">只能選已結案（已生效）的家庭；同一家庭有進行中的補件時不可再建立。原型：FM-000140（人工上傳）、FM-000102、FM-000123（已有進行中補件）</p>' : '';
      return sec('family', '1. 家庭資料', '選擇要補件的家庭', '<div class="mr-card__body">' + picker + '</div>');
    }
    var f = fam(S.fam), o = ORIGIN[S.fam];
    var detail = 'screen=detail;cust=' + f.head + ';fam=' + f.key + ';dtab=family';
    return sec('family', '1. 家庭資料', '補件不異動成員與等級', '<div class="mr-card__body" style="display:grid;gap:var(--space-4)"><dl class="mr-info">' +
      '<div><dt>家庭編號</dt><dd style="font-family:var(--font-mono)">' + f.no + '</dd></div><div><dt>主戶</dt><dd>' + f.headName + ' <span class="mr-muted" style="font-family:var(--font-mono);font-size:var(--text-xs)">' + f.headId + '</span></dd></div>' +
      '<div><dt>家庭會員等級</dt><dd>' + h.lv(f.lv) + '</dd></div><div><dt>所屬分行／理專</dt><dd>' + (FA.BRANCH[f.rm] || '—') + '・' + f.rm + '</dd></div>' +
      '<div><dt>異動類別</dt><dd><span class="ms-tag' + (o.src === '人工上傳' ? ' ms-tag--block' : '') + '">' + o.src + '</span></dd></div><div><dt>原案件</dt><dd>' + o.caseNo + '</dd></div><div><dt>原案件申請日期</dt><dd>' + o.date + '</dd></div>' +
      '<div><dt>成員</dt><dd>' + f.members.length + ' 人 <button class="mr-link" type="button" data-set="' + detail + '" data-noactive>家庭會員明細 →</button></dd></div></dl>' +
      '<p style="font-size:var(--text-sm)" class="mr-muted">' + f.members.map(function (m) { return m.name + '（' + m.rel + '）'; }).join('、') + '</p></div>');
  }

  function originSection() {
    if (!S.fam) return '';
    var o = ORIGIN[S.fam];
    var note = o.src === '人工上傳' ? '<div class="mr-banner mr-banner--info" style="margin:var(--space-4) var(--space-5) 0"><span class="mr-banner__icon">i</span><div>此家庭由<strong>人工上傳名單</strong>生效，沒有申請表單；以下為當時的上傳名單檔案。可透過補件補齊申請書與親屬關係佐證。</div></div>' : '';
    return sec('origfiles', '2. 原檔案附件', o.caseNo + '・唯讀', note + fileTable(o.files, false, '原案件沒有附件'));
  }

  function newFilesSection() {
    var can = editable();
    return sec('newfiles', (S.fam ? '3' : '2') + '. 補件檔案', '本次補上的文件；放行後併入家庭會員文件', fileTable(S.files, can, '尚未上傳。補件檔案為必填。'),
      can ? '<button class="btn btn--secondary btn--sm" type="button" data-action="fa-file-open">＋ 上傳檔案</button>' : '');
  }

  function noteSection() {
    var body = editable() ? '<textarea class="textarea" rows="2" data-s="note" placeholder="例：人工上傳生效之家庭，補齊申請書與戶籍謄本">' + S.note + '</textarea>' : '<p style="font-size:var(--text-sm)">' + (S.note || '<span class="mr-muted">—</span>') + '</p>';
    return sec('note', (S.fam ? '4' : '3') + '. 補件說明', '選填', '<div class="mr-card__body">' + body + '</div>');
  }

  function reviewSection() {
    if (S.status !== 'review') return '';
    if (!FA.isChecker()) return '<div class="mr-banner mr-banner--info"><span class="mr-banner__icon">i</span><div>補件由分行／總行主管覆核放行。（左下角切換「營業單位主管」或「總行主管」）</div></div>';
    return sec('review', '覆核意見', '退回時必填', '<div class="mr-card__body ms-review"><textarea class="textarea" rows="3" data-s="opinion" placeholder="例：戶籍謄本影像模糊，請重新上傳">' + S.opinion + '</textarea></div>');
  }

  function headerBlock() {
    var badge = { draft: ['draft', '經辦處理中'], returned: ['error', '主管退回'], review: ['info', '主管覆核中'], closed: ['published', '已結案'], voided: ['archived', '已銷案'] }[S.status];
    var cur = { draft: 0, returned: 0, review: 1, closed: 2, voided: 0 }[S.status];
    var f = S.fam ? fam(S.fam) : null;
    return '<div class="ms-toolbar"><button class="ms-back" type="button" data-set="screen=main;tab1=supp" data-noactive>返回補件查詢</button></div>' +
      '<div class="mr-head"><div><h1>家庭會員補件' + (f ? '・' + f.headName + ' 家' : '') + ' <span class="badge badge--' + badge[0] + '">' + badge[1] + '</span></h1><p>' + S.no + '・建檔 ' + S.by + '</p></div></div>' +
      '<ol class="mr-steps mr-steps--compact" style="margin-bottom:var(--space-4)">' + ['建檔', '主管覆核', '放行生效'].map(function (l, i) {
        return '<li class="mr-step' + (S.status !== 'voided' && i < cur ? ' is-done' : i === cur && S.status !== 'voided' ? ' is-current' : '') + '"><span class="mr-step__dot"></span><span class="mr-step__label">' + l + '</span></li>';
      }).join('') + '</ol>' +
      (S.status === 'returned' ? '<div class="mr-banner mr-banner--error"><span class="mr-banner__icon">↩</span><div><strong>主管退回：</strong>' + S.returned + '<br><span class="mr-muted">可修改後重新送出，或「銷案」刪除本次補件。</span></div></div>' : '');
  }

  function errorPanel() {
    if (!S.tried || !editable()) return '';
    var errs = checks();
    if (!errs.length) return '';
    var label = { family: '家庭資料', newfiles: '補件檔案' };
    return '<div class="mr-banner mr-banner--error fa-errpanel" role="alert"><span class="mr-banner__icon">✕</span><div><strong>無法送出，請處理以下 ' + errs.length + ' 項：</strong><ul class="ms-list" style="margin-top:6px">' +
      errs.map(function (c) { return '<li><button class="mr-link" type="button" data-action="fs-jump" data-sec="' + c.sec + '">' + label[c.sec] + '</button>：' + c.msg + '</li>'; }).join('') + '</ul></div></div>';
  }

  function actionBar() {
    if (editable()) {
      var n = S.tried ? checks().length : 0;
      return '<div class="mr-actionbar"><span class="mr-actionbar__hint">' + (n ? '<span style="color:var(--red-700);font-weight:600">尚有 ' + n + ' 項須處理</span>' : '送出時一併檢核，未通過的項目會列在頁首') + '</span>' +
        (S.no !== 'SU-202612-004' ? '<button class="btn btn--ghost" type="button" data-action="fs-void">銷案</button>' : '<button class="btn btn--ghost" type="button" data-set="screen=main;tab1=supp" data-noactive>取消</button>') +
        '<button class="btn btn--secondary" type="button" data-action="toast" data-msg="已暫存">暫存</button><button class="btn btn--primary" type="button" data-action="fs-submit">送出覆核</button></div>';
    }
    if (S.status === 'review' && FA.isChecker()) {
      return '<div class="mr-actionbar"><span class="mr-actionbar__hint">放行後補件檔案併入家庭會員文件</span><button class="btn btn--secondary" type="button" data-action="fs-reject">退回</button><button class="btn btn--primary" type="button" data-action="fs-approve">放行</button></div>';
    }
    return '';
  }

  MS.R.suppForm = function () {
    if (!S) return '';
    return headerBlock() + errorPanel() + familySection() + originSection() + newFilesSection() + noteSection() + reviewSection() + actionBar();
  };

  /* ------------------------------------------------------------ 動作 */

  var A = MS.actions;
  var toast = h.toast;
  function open(x) { S = MS.S = x; window.scrollTo(0, 0); MS.set('screen=supp'); }
  function done(msg) { toast(msg); setTimeout(function () { S = MS.S = null; MS.set('screen=main;tab1=supp'); }, 700); }

  A['fs-new'] = function (t) {
    var key = t.getAttribute('data-fam');
    var x = blank(null);
    S = MS.S = x;
    if (key && ongoingFor(key)) { toast('此家庭已有進行中的補件案件（訊息待提供）', true); S = MS.S = null; return; }
    x.fam = key || null;
    open(x);
  };
  A['fs-open'] = function (t) { open(fromCase(t.getAttribute('data-no'))); };
  A['fs-pick'] = function () {
    var q = S.query.trim();
    var f = MS.data.FAMILIES.filter(function (x) { return x.no === q || x.headId === q; })[0];
    if (!f) { toast('查無已生效之家庭會員', true); return; }
    if (FA.role() === 'rm' && f.rm !== FA.ME) { toast('非名下經管顧客之家庭，無法補件', true); return; }
    if (ongoingFor(f.key)) { toast('此家庭已有進行中的補件案件（訊息待提供）', true); return; }
    S.fam = f.key; MS.render(); toast('已帶入 ' + f.headName + ' 家');
  };
  A['fs-file-del'] = function (t) { S.files.splice(Number(t.getAttribute('data-idx')), 1); MS.render(); };
  A['fs-jump'] = function (t) {
    var el = document.getElementById('fs-' + t.getAttribute('data-sec'));
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.remove('is-flash'); void el.offsetWidth; el.classList.add('is-flash'); }
  };
  A['fs-submit'] = function () {
    S.tried = true;
    var errs = checks();
    MS.render();
    if (errs.length) { toast('尚有 ' + errs.length + ' 項須處理，無法送出', true); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    done('補件已送出，待主管覆核（示意）');
  };
  A['fs-void'] = function () { document.getElementById('dlg-fsvoid').showModal(); };
  A['fs-void-confirm'] = function () { document.getElementById('dlg-fsvoid').close(); done('已銷案，案件移至「已銷案」'); };
  A['fs-reject'] = function () {
    var op = document.querySelector('[data-s="opinion"]');
    if (!S.opinion.trim()) { if (op) { op.classList.add('is-invalid'); op.focus(); } toast('退回時須填寫覆核意見', true); return; }
    done('已退回經辦（示意）');
  };
  A['fs-approve'] = function () { done('已放行，補件檔案併入家庭會員文件（示意）'); };

  function bind(e) {
    var k = e.target.getAttribute && e.target.getAttribute('data-s');
    if (k && S) S[k] = e.target.value;
  }
  document.addEventListener('input', bind);
  document.addEventListener('change', bind);

  /* ------------------------------------------------------------ 初始化、對話框 */

  MS.setHooks.push(function (key, value, st) {
    // 從其他頁連過來：?screen=supp&fam=F1
    if (key === 'init' && st.screen === 'supp') {
      S = MS.S = blank(st.fam && st.fam !== 'none' ? st.fam : null);
      if (st.case) S = MS.S = fromCase(st.case);
    }
  });

  MS.initHooks.push(function () {
    MS.injectHtml(
      '<dialog class="ms-dialog" id="dlg-fsvoid"><div class="ms-dialog__head"><h2>銷案</h2></div><div class="ms-dialog__body"><p>請確認是否刪除本次申請項目，刪除後將無法復原及修改。</p></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>返回</button><button class="btn btn--danger" type="button" data-action="fs-void-confirm">確認銷案</button></div></dialog>');
  });
})();
