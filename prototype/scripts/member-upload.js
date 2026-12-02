/* ==========================================================================
   會員經營・名單上傳（/member-upload）原型邏輯：member-upload.html
   依賴 membership.js（MS 狀態機與 MS.h 小工具），須在其後載入。
   只為原型示意，Vue 版不沿用；檢核規則與訊息依 docs/member/會員經營/1_名單上傳.md「檢核總表」。

   - 上傳後的名單可逐筆修改、新增、移除；儲存一筆即重新檢核該筆（家庭會員重檢整戶）
   - 每筆記錄來源：file（檔案原值）／edited（已修改，保留原值供覆核比對）／added（手動新增）
   - 移除的資料收在「已移除」清單，送出前可復原，覆核看得到
   - 12/02 決議採 A 版：在表格內直接修改（該列變成輸入欄位）
   ========================================================================== */

(function () {
  var MS = window.MS;
  var h = MS.h;
  var state = MS.state;
  var U = (MS.U = { rows: [], removed: [], picked: {}, filter: 'all', editing: null, draft: null, selected: {}, seq: 100, ack: null });
  var TODAY = '2026/12/02';

  /* ------------------------------------------------------------ 代碼 */

  var IND_CODES = [['M', '會員5'], ['N', '會員4'], ['P', '會員3'], ['T', '會員2'], ['U', '會員1'], ['V', '極致'], ['Z', '非會員']];
  var FAM_CODES = [['F', '家庭會員5'], ['H', '家庭會員4'], ['V', '極致家庭（主戶）'], ['W', '極致家庭成員'], ['Z', '非家庭會員']];
  var LISTS = [['1', '1-卡控名單'], ['2', '2-白名單']];
  var GRADES = [['1', '1-維持原等級'], ['2', '2-僅可升等']];
  var RELS = ['主戶', '配偶', '父子', '父女', '母子', '母女', '其他'];
  var RANK = { '非會員': 0, '會員1': 1, '會員2': 2, '會員3': 3, '會員4': 4, '會員5': 5, '極致': 6 };
  var FIELD_LABEL = { cid: '顧客ID', birth: '顧客生日', code: '保障會員等級', list: '名單類別', grade: '會員升降等資格', until: '會員資格保護截止日', note: '備註', no: '家庭編號', rel: '親屬關係', head: '主戶ID' };

  function codeName(code, fam) {
    var m = (fam ? FAM_CODES : IND_CODES).filter(function (c) { return c[0] === code; })[0];
    if (!m) return '';
    if (!fam) return m[1];
    return code === 'V' || code === 'W' ? '極致家庭' : m[1];
  }
  function optLabel(list, v) { var m = list.filter(function (x) { return x[0] === v; })[0]; return m ? m[1] : ''; }

  /* ------------------------------------------------------------ 主機資料（示意） */

  var CUST = {
    'A123***789': { birth: '1980/03/12', name: '王大明', lv: '會員4', rm: '林怡君' },
    'B223***456': { birth: '1985/07/30', name: '陳美玲', lv: '會員3', rm: '陳志豪', otherWL: true },
    'C101***321': { birth: '1972/11/02', name: '李志強', lv: '會員5', rm: '林怡君' },
    'D202***654': { birth: '1990/01/15', name: '張雅婷', lv: '會員2', rm: '黃建宏' },
    'F208***147': { birth: '1979/05/21', name: '吳淑芬', lv: '非會員', rm: '黃建宏' },
    'Q211***666': { birth: '1966/02/14', name: '趙子龍', lv: '會員1', rm: '陳志豪', block: '死亡' },
    'R102***777': { birth: '1993/09/09', name: '錢佳蓉', lv: '會員2', rm: '陳志豪' },
    'G110***258': { birth: '1975/12/01', name: '周子豪', lv: '極致', rm: '林怡君' },
    'S203***888': { birth: '1982/03/04', name: '孫立人', lv: '會員2', rm: '陳志豪' },
    'T106***999': { birth: '1991/04/04', name: '李小華', lv: '會員3', rm: '黃建宏', openCase: true },
    'U115***111': { birth: '1987/10/10', name: '林志明／林志銘', lv: '會員2', rm: '陳志豪',
      cip: [{ v: 'U1', label: '林志明', sub: 'CIP 00182736・會員2・信義分行' }, { v: 'U2', label: '林志銘', sub: 'CIP 00918273・會員1・板橋分行' }] },
    'V208***222': { birth: '1995/06/06', name: '黃美華', lv: '會員2', rm: '林怡君' },
    'H221***369': { birth: '1971/08/08', name: '許文華', lv: '會員1', rm: '陳志豪' },
    'J310***246': { birth: '1977/07/17', name: '馮雅琪', lv: '會員3', rm: '黃建宏', pb: '私銀會員' },
    // 家庭成員
    'B220***135': { birth: '1982/06/18', name: '王林秀英', lv: '會員3', rm: '林怡君', otherWL: true },
    'A131***246': { birth: '2008/01/09', name: '王小安', lv: '會員3', rm: '林怡君' },
    'N104***333': { birth: '1970/09/01', name: '何俊宏', lv: '會員2', rm: '陳志豪' },
    'N205***444': { birth: '1972/02/27', name: '何陳雅文', lv: '會員2', rm: '陳志豪' },
    'N130***555': { birth: '2001/11/30', name: '何柏翰', lv: '會員1', rm: '黃建宏' },
    'P118***666': { birth: '1965/04/04', name: '高志遠', lv: '會員4', rm: '林怡君' },
    'P219***777': { birth: '1967/08/15', name: '高林玉珍', lv: '會員3', rm: '林怡君' },
    'K103***741': { birth: '1984/05/05', name: '鄭家豪', lv: '會員3', rm: '黃建宏' },
    'K230***852': { birth: '1986/02/02', name: '鄭林美玲', lv: '會員2', rm: '黃建宏' },
    'Q106***888': { birth: '1978/10/21', name: '游文彬', lv: '會員3', rm: '黃建宏' },
    'Q207***999': { birth: '1980/12/12', name: '游林佩君／游林佩珺', lv: '會員3', rm: '黃建宏',
      cip: [{ v: 'Q1', label: '游林佩君', sub: 'CIP 00456123・會員3・東門分行' }, { v: 'Q2', label: '游林佩珺', sub: 'CIP 00789456・非會員・中壢分行' }] },
    'Q130***111': { birth: '2005/03/03', name: '游承翰', lv: '會員1', rm: '黃建宏' },
    'A232***468': { birth: '2010/09/18', name: '王小晴', lv: '會員1', rm: '林怡君' },
    'C133***579': { birth: '2003/02/11', name: '李宗翰', lv: '會員2', rm: '黃建宏' },
    'Y288***135': { birth: '1999/07/07', name: '江佩玲', lv: '會員2', rm: '陳志豪' }
  };
  function lookup(r) {
    var c = CUST[r.cid];
    return c && c.birth === r.birth ? c : null;
  }
  function familyByHead(id) { return MS.data.FAMILIES.filter(function (f) { return f.headId === id; })[0]; }
  function familyOfMember(id) { return MS.data.FAMILIES.filter(function (f) { return f.members.some(function (m) { return m.id === id; }); })[0]; }

  /* ------------------------------------------------------------ 範例檔案 */

  function indFile() {
    return [
      { cid: 'A123***789', birth: '1980/03/12', code: 'M', list: '2', grade: '2', until: '2027/12/31', note: '2027/12月潛力名單' },
      { cid: 'B223***456', birth: '1985/07/30', code: 'N', list: '2', grade: '2', until: '2027/12/31', note: '' },
      { cid: 'C101***321', birth: '1972/11/02', code: 'N', list: '2', grade: '1', until: '2027/06/30', note: '專案調整' },
      { cid: 'D202***654', birth: '1990/01/15', code: 'P', list: '2', grade: '2', until: '', note: '' },
      { cid: 'F208***147', birth: '1979/05/21', code: 'Z', list: '1', grade: '1', until: '2028/01/01', note: '顧客 11/6 申請不加入會員' },
      { cid: 'P120***555', birth: '1988/08/08', code: 'P', list: '2', grade: '2', until: '2027/12/31', note: '' },
      { cid: 'Q211***666', birth: '1966/02/14', code: 'N', list: '2', grade: '2', until: '2027/12/31', note: '' },
      { cid: 'R102***777', birth: '1993/09/09', code: 'P', list: '1', grade: '2', until: '', note: '' },
      { cid: 'G110***258', birth: '1975/12/01', code: 'V', list: '2', grade: '1', until: '', note: '極致會員' },
      { cid: 'S203***888', birth: '1982/13/40', code: 'P', list: '2', grade: '2', until: '2027/12/31', note: '' },
      { cid: 'T106***999', birth: '1991/04/04', code: 'N', list: '2', grade: '2', until: '2027/12/31', note: '' },
      { cid: 'U115***111', birth: '1987/10/10', code: 'P', list: '2', grade: '2', until: '2027/12/31', note: '' },
      { cid: 'V208***222', birth: '1995/06/06', code: 'P', list: '2', grade: '2', until: '2027/06/30', note: '第 13 列' },
      { cid: 'V208***222', birth: '1995/06/06', code: 'N', list: '2', grade: '2', until: '2027/12/31', note: '第 14 列' }
    ];
  }
  function famFile() {
    return [
      { no: '0001', cid: 'A123***789', birth: '1980/03/12', code: 'F', rel: '主戶', grade: '2', until: '2027/12/31', note: '' },
      { no: '0001', cid: 'B220***135', birth: '1982/06/18', code: 'F', rel: '配偶', grade: '2', until: '2027/12/31', note: '' },
      { no: '0001', cid: 'A131***246', birth: '2008/01/09', code: 'F', rel: '父子', grade: '2', until: '2027/12/31', note: '' },
      { no: '0002', cid: 'N104***333', birth: '1970/09/01', code: 'H', rel: '主戶', grade: '2', until: '', note: '' },
      { no: '0002', cid: 'N205***444', birth: '1972/02/27', code: 'H', rel: '主戶', grade: '2', until: '', note: '' },
      { no: '0002', cid: 'N130***555', birth: '2001/11/30', code: 'H', rel: '父子', grade: '2', until: '', note: '' },
      { no: '0003', cid: 'P118***666', birth: '1965/04/04', code: 'V', rel: '主戶', grade: '1', until: '', note: '極致家庭' },
      { no: '0003', cid: 'P219***777', birth: '1967/08/15', code: 'W', rel: '配偶', grade: '1', until: '', note: '極致家庭' },
      { no: '0004', cid: 'K103***741', birth: '1984/05/05', code: 'H', rel: '主戶', grade: '2', until: '2027/12/31', note: '' },
      { no: '0005', cid: 'Q106***888', birth: '1978/10/21', code: 'H', rel: '主戶', grade: '2', until: '2027/12/31', note: '' },
      { no: '0005', cid: 'Q207***999', birth: '1980/12/12', code: 'H', rel: '配偶', grade: '2', until: '2027/12/31', note: '' },
      { no: '0005', cid: 'Q130***111', birth: '2005/03/03', code: 'H', rel: '父子', grade: '2', until: '2027/12/31', note: '' }
    ];
  }
  function suppFile() {
    return [
      { head: 'A123***789', cid: 'A232***468', birth: '2010/09/18', rel: '父女', note: '新增成員' },
      { head: 'C101***321', cid: 'C133***579', birth: '2003/02/11', rel: '父子', note: '' },
      { head: 'X999***000', cid: 'Y288***135', birth: '1999/07/07', rel: '配偶', note: '' }
    ];
  }
  var FIELDS = {
    individual: ['cid', 'birth', 'code', 'list', 'grade', 'until', 'note'],
    family: ['no', 'cid', 'birth', 'code', 'rel', 'grade', 'until', 'note'],
    supp: ['head', 'cid', 'birth', 'rel', 'note']
  };
  function ut() { return state.ut || 'individual'; }
  function isFam() { return ut() !== 'individual'; }

  function fromFile(list) {
    return list.map(function (x, i) {
      var r = Object.assign({ id: 'r' + (i + 1), line: i + 1, status: 'file' }, x);
      r.orig = Object.assign({}, x);
      return r;
    });
  }

  // 「已修正」示範：從錯誤檔案出發，模擬經辦在線上修改、新增、移除後的結果（覆核頁也用這份）
  function fixedData() {
    var kind = ut();
    var rows = fromFile(kind === 'individual' ? indFile() : kind === 'family' ? famFile() : suppFile());
    var removed = [];
    var byId = function (id) { return rows.filter(function (r) { return r.id === id; })[0]; };
    var drop = function (id) { var r = byId(id); rows.splice(rows.indexOf(r), 1); removed.push(r); };
    var edit = function (id, patch) { var r = byId(id); Object.assign(r, patch); r.status = 'edited'; };
    var picked = {};
    if (kind === 'individual') {
      drop('r6'); drop('r7'); drop('r11');
      edit('r8', { list: '2' });
      edit('r9', { until: '2027/12/31' });
      edit('r10', { birth: '1982/03/04' });
      rows.push({ id: 'n1', line: null, status: 'added', orig: null, cid: 'H221***369', birth: '1971/08/08', code: 'T', list: '2', grade: '2', until: '2027/12/31', note: '分行補提名單' });
      picked.r12 = 'U1';
      picked['dup:V208***222|1995/06/06'] = 'r14';
    } else if (kind === 'family') {
      edit('r5', { rel: '配偶' });
      drop('r6');
      edit('r7', { until: '2027/12/31' });
      edit('r8', { until: '2027/12/31' });
      rows.push({ id: 'n1', line: null, status: 'added', orig: null, no: '0004', cid: 'K230***852', birth: '1986/02/02', code: 'H', rel: '配偶', grade: '2', until: '2027/12/31', note: '' });
      picked.r11 = 'Q1';
    } else {
      drop('r2'); drop('r3');
    }
    return { rows: rows, removed: removed, picked: picked };
  }

  function load(kind) {
    U.editing = null; U.draft = null; U.selected = {}; U.filter = 'all'; U.lastKind = kind;
    if (kind === 'empty') { U.rows = []; U.removed = []; U.picked = {}; return; }
    if (kind === 'fixed') { var d = fixedData(); U.rows = d.rows; U.removed = d.removed; U.picked = d.picked; return; }
    U.rows = fromFile(ut() === 'individual' ? indFile() : ut() === 'family' ? famFile() : suppFile());
    U.removed = []; U.picked = {};
  }
  MS.loadUpload = load;

  /* ------------------------------------------------------------ 檢核 */

  var DATE_RE = /^\d{4}\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/;
  function isDate(v) { return DATE_RE.test(v); }

  function rowChecks(r, ctx) {
    var c = [];
    var err = function (msg, cell) { c.push({ sev: 'err', msg: msg, cell: cell }); };
    var warn = function (msg, cell) { c.push({ sev: 'warn', msg: msg, cell: cell }); };
    var kind = ut();
    FIELDS[kind].forEach(function (f) {
      if (f === 'note' || f === 'until') return;
      if (!r[f]) err('「' + FIELD_LABEL[f] + '」為必填欄位', f);
    });
    if (r.birth && !isDate(r.birth)) err('「顧客生日」格式錯誤', 'birth');
    if (r.until) {
      if (!isDate(r.until)) err('「會員資格保護截止日」格式錯誤', 'until');
      else if (r.until < TODAY) err('會員資格保護截止日不得早於系統日期', 'until');
    }
    if (r.note && r.note.length > 50) err('備註不可超過50字', 'note');

    if (kind === 'individual') {
      if (r.list === '1' && r.code && r.code !== 'Z') err('卡控名單之會員註記僅能為Z-非大個金會員', 'code');
      if (r.list === '1' && r.grade === '2') err('卡控名單，會員升降等資格欄位僅能設定1-維持原等級', 'grade');
      if (r.list === '2' && r.code === 'V' && r.grade === '2') err('極致會員之會員升降等資格僅能設定1-維持原等級', 'grade');
      if (r.list === '2' && r.code === 'V' && !r.until) err('極致會員須設定會員資格保護日', 'until');
      if (r.list === '1' && r.until) warn('會員資格保護截止日由系統自動帶入9999/12/31', 'until');
      if (r.list === '2' && r.code !== 'V' && !r.until) warn('請確認是否設定會員資格保護截止日', 'until');
    } else if (kind === 'family') {
      var xt = r.code === 'V' || r.code === 'W';
      if (xt && r.grade === '2') err('極致會員之會員升降等資格僅能設定1-維持原級', 'grade');
      if (xt && !r.until) err('極致會員/極致家庭成員須設定會員資格保護截止日', 'until');
      if ((r.code === 'V' && r.rel && r.rel !== '主戶') || (r.code === 'W' && r.rel === '主戶')) err('「親屬關係」註記有誤，僅有會員註記=V-極致理財會員可為主戶', 'rel');
      if (!xt && !r.until) warn('請確認是否設定會員資格保護截止日', 'until');
    } else {
      if (r.rel === '主戶') err('補件成員之親屬關係不得為主戶（訊息待提供）', 'rel');
    }

    // 主機資料（ID ＋生日格式正確才查）
    if (r.cid && r.birth && isDate(r.birth)) {
      var cu = lookup(r);
      if (!cu) err('查無本行顧客資料', 'cid');
      else {
        if (cu.block && (kind !== 'individual' || r.list === '2')) err('顧客符合白名單阻擋條件:' + cu.block);
        if (cu.openCase) err(r.cid + '尚有其他人工上傳名單或家庭會員案件未結案');
        if (cu.pb && (kind !== 'individual' || 'MNPTU'.indexOf(r.code) !== -1)) err('該顧客已是' + cu.pb + '，請先取消顧客會員資格後，再重新上傳名單');
        if (kind === 'individual' && r.code && RANK[cu.lv] > RANK[codeName(r.code)]) warn('顧客目前會員等級高於上傳會員等級', 'code');
        if (cu.otherWL) warn('顧客存在其他有效白名單');
        if (cu.cip) {
          if (U.picked[r.id]) warn('重號顧客');
          else c.push({ sev: 'pick', msg: '對應多筆 CIP 顧客資料，請選擇本次要修改之顧客', pick: 'cip' });
        }
        if (kind === 'supp') {
          var other = familyOfMember(r.cid);
          if (other && other.headId === r.head) err('補件成員已是該家庭戶成員（訊息待提供）', 'cid');
          else if (other) err('同一顧客不可同時存在於不同家庭', 'cid');
        }
      }
    }
    // 同檔重複（個人）：比照重號顧客，選一筆生效
    if (kind === 'individual' && ctx.dup[r.cid + '|' + r.birth] > 1) {
      var key = 'dup:' + r.cid + '|' + r.birth;
      if (!U.picked[key]) c.push({ sev: 'pick', msg: '同一檔案中顧客重複，請選擇生效資料（訊息待提供）', pick: 'dup' });
      else if (U.picked[key] === r.id) c.push({ sev: 'warn', msg: '重號顧客' });
      else return { checks: [], skip: true };
    }
    return { checks: c };
  }

  function groupKey(r) { return ut() === 'family' ? (r.no || '（未填家庭編號）') : ut() === 'supp' ? (r.head || '（未填主戶ID）') : null; }

  function groupChecks(key, rows) {
    var c = [];
    var err = function (msg, cell) { c.push({ sev: 'err', msg: msg, cell: cell }); };
    if (ut() === 'family') {
      if (rows.length < 2) err('家庭成員人數須至少2人');
      var heads = rows.filter(function (r) { return r.rel === '主戶'; }).length;
      if (heads !== 1) err('同一家庭須有且僅有一位主戶', 'rel');
      var xt = rows.some(function (r) { return r.code === 'V' || r.code === 'W'; });
      var same = function (f) { return rows.every(function (r) { return (r[f] || '') === (rows[0][f] || ''); }); };
      if (!xt && !same('code')) err('同一組家庭會員會員註記須一致', 'code');
      if (!same('grade')) err('同一組家庭會員會員升降等資格須一致', 'grade');
      if (!same('until')) err('同一組家庭會員會員資格保護截止日須一致', 'until');
      if (xt && rows.filter(function (r) { return r.code === 'V'; }).length !== 1) err('極致會員須有一位主戶', 'code');
      var rms = {};
      rows.forEach(function (r) { var cu = lookup(r); if (cu) rms[cu.rm] = 1; });
      if (Object.keys(rms).length > 1) err('同一家庭之家庭成員須歸屬同一理專', 'rm');
      var head = rows.filter(function (r) { return r.rel === '主戶'; })[0];
      if (head && familyByHead(head.cid)) c.push({ sev: 'warn', msg: '提醒：更新既有家庭戶須上傳完整家庭成員資料' });
    } else if (ut() === 'supp') {
      var fam = familyByHead(key);
      if (!fam) err('主戶ID查無已生效之家庭戶（訊息待提供）', 'head');
      else if (rows.some(function (r) { var cu = lookup(r); return cu && cu.rm !== fam.rm; })) err('同一家庭之家庭成員須歸屬同一理專', 'rm');
    }
    return c;
  }

  // 每次畫面更新都重算：items = [{ r, checks, group, skip }]
  function evaluate() {
    var dup = {};
    if (ut() === 'individual') U.rows.forEach(function (r) { var k = r.cid + '|' + r.birth; dup[k] = (dup[k] || 0) + 1; });
    var groups = {}, order = [];
    var items = U.rows.map(function (r) {
      var x = rowChecks(r, { dup: dup });
      var it = { r: r, checks: x.checks, skip: !!x.skip, group: null };
      var gk = groupKey(r);
      if (gk !== null) {
        if (!groups[gk]) { groups[gk] = { key: gk, rows: [], items: [] }; order.push(gk); }
        groups[gk].rows.push(r); groups[gk].items.push(it);
        it.group = groups[gk];
      }
      return it;
    });
    order.forEach(function (k) { groups[k].checks = groupChecks(k, groups[k].rows); });
    if (order.length) {
      // 依家庭排序（新增的列跟著所屬家庭）
      items = [];
      order.forEach(function (k) { items = items.concat(groups[k].items); });
    }
    return { items: items, groups: order.map(function (k) { return groups[k]; }) };
  }

  var SEV_RANK = { ok: 0, warn: 1, pick: 2, err: 3 };
  var SEV_LABEL = { all: '總筆數', ok: '正確', warn: '提醒', err: '錯誤', pick: '待選擇' };
  var ICON = { ok: '✓', warn: '!', err: '✕', pick: '?' };
  function allChecks(it) { return it.checks.concat(it.group ? it.group.checks : []); }
  function sevOf(it) {
    if (it.skip) return 'skip';
    return allChecks(it).reduce(function (s, c) { return SEV_RANK[c.sev] > SEV_RANK[s] ? c.sev : s; }, 'ok');
  }
  function counts(ev) {
    var c = { all: 0, ok: 0, warn: 0, err: 0, pick: 0, skip: 0, edited: 0, added: 0, removed: U.removed.length };
    (ev || evaluate()).items.forEach(function (it) {
      var s = sevOf(it); c[s]++; if (s !== 'skip') c.all++;
      if (it.r.status === 'edited') c.edited++;
      if (it.r.status === 'added') c.added++;
    });
    return c;
  }
  MS.uploadCounts = counts;
  function passFilter(it) {
    var f = U.filter;
    if (f === 'all') return true;
    if (f === 'changed') return it.r.status !== 'file';
    if (f.indexOf('msg:') === 0) {
      var m = f.slice(4);
      if (m === '正確') return allChecks(it).length === 0;
      return allChecks(it).some(function (c) { return c.msg === m; });
    }
    return sevOf(it) === f;
  }

  /* ------------------------------------------------------------ 呈現小工具 */

  function hasData() { return state.docstate === 'ready'; }
  function readonly() { return state.doc === 'review'; }
  function inlineEdit() { return !readonly(); }

  function was(r, f, show) {
    if (!r.orig || r.status !== 'edited' || (r.orig[f] || '') === (r[f] || '')) return '';
    return '<span class="ms-was" title="檔案原值">原 ' + (show ? show(r.orig[f]) : (r.orig[f] || '（空白）')) + '</span>';
  }
  function bad(it, cell) {
    return allChecks(it).some(function (c) { return c.cell === cell && c.sev === 'err'; }) ? ' class="is-bad"' : '';
  }
  function val(v) { return v ? v : '<span class="mr-muted">（空白）</span>'; }
  function mark(r) {
    if (r.status === 'added') return '<span class="ms-mark ms-mark--added">手動新增</span>';
    if (r.status === 'edited') {
      var diff = FIELDS[ut()].filter(function (f) { return (r.orig[f] || '') !== (r[f] || ''); })
        .map(function (f) { return FIELD_LABEL[f] + '：' + (r.orig[f] || '（空白）') + ' → ' + (r[f] || '（空白）'); }).join('\n');
      return '<span class="ms-mark ms-mark--edited" title="' + diff + '">已修改</span>';
    }
    return '';
  }
  function lineNo(r) { return r.line ? '#' + r.line : '新'; }

  function checkCell(it) {
    var own = it.checks;
    if (it.skip) return '<div class="ms-check ms-check--ok"><span class="ms-check__line" style="color:var(--color-text-subtle)">未選取，不匯入</span></div>';
    if (!own.length) return '<div class="ms-check ms-check--ok"><span class="ms-check__line"><span class="ms-check__icon">✓</span>正確</span></div>';
    var sorted = own.slice().sort(function (a, b) { return SEV_RANK[b.sev] - SEV_RANK[a.sev]; });
    var top = sorted[0], rest = sorted.slice(1);
    var more = rest.length ? '<button class="ms-check__more" type="button" data-action="more">+' + rest.length + ' 則</button><div class="ms-check__rest" hidden>' +
      rest.map(function (c) { return '<span class="ms-check__line ms-check--' + c.sev + '"><span class="ms-check__icon">' + ICON[c.sev] + '</span>' + c.msg + '</span>'; }).join('') + '</div>' : '';
    var pick = top.sev === 'pick' && !readonly() ? '<button class="btn btn--secondary btn--sm" type="button" data-action="pick" data-row="' + it.r.id + '" data-kind="' + top.pick + '">' + (top.pick === 'cip' ? '選擇顧客' : '選擇生效資料') + '</button>' : '';
    return '<div class="ms-check ms-check--' + top.sev + '"><span class="ms-check__line"><span class="ms-check__icon">' + ICON[top.sev] + '</span>' + top.msg + '</span>' + more + pick + '</div>';
  }

  function sysName(r) {
    var cu = lookup(r);
    if (!cu) return '<span class="mr-muted">—</span>';
    if (cu.cip && U.picked[r.id]) return cu.cip.filter(function (o) { return o.v === U.picked[r.id]; })[0].label;
    return cu.name;
  }
  function sysLv(r) { var cu = lookup(r); return cu ? cu.lv : ''; }
  function sysRm(r) { var cu = lookup(r); return cu ? cu.rm : '<span class="mr-muted">—</span>'; }

  /* ------------------------------------------------------------ 編輯欄位 */

  function sel(field, list, v) {
    return '<select class="input select ms-edit" data-field="' + field + '"><option value="">請選擇</option>' +
      list.map(function (o) { var k = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + l + '</option>'; }).join('') + '</select>';
  }
  function txt(field, v, ph, w) { return '<input class="input ms-edit" data-field="' + field + '" value="' + (v || '') + '" placeholder="' + (ph || '') + '"' + (w ? ' style="width:' + w + 'px"' : '') + '>'; }
  function control(f, d) {
    switch (f) {
      case 'code': return sel('code', isFam() ? FAM_CODES : IND_CODES, d.code);
      case 'list': return sel('list', LISTS, d.list);
      case 'grade': return sel('grade', GRADES, d.grade);
      case 'rel': return sel('rel', RELS, d.rel);
      case 'birth': return txt('birth', d.birth, 'YYYY/MM/DD', 118);
      case 'until': return txt('until', d.until, 'YYYY/MM/DD（選填）', 140);
      case 'note': return txt('note', d.note, '選填，50 字內', 160);
      case 'no': return txt('no', d.no, '0001', 72);
      default: return txt(f, d[f], f === 'head' ? '主戶ID' : '顧客ID', 124);
    }
  }

  /* ------------------------------------------------------------ 檢核結果表 */

  function selCell(r) {
    if (readonly()) return '';
    return '<td class="ms-selcell"><input class="check" type="checkbox" data-action="select" data-row="' + r.id + '"' + (U.selected[r.id] ? ' checked' : '') + ' aria-label="選取第 ' + (r.line || '新') + ' 筆"></td>';
  }
  function opsCell(r) {
    if (readonly()) return '';
    if (inlineEdit() && U.editing === r.id) {
      return '<td class="ms-opscell"><div class="ms-rowops"><button class="btn btn--primary btn--sm" type="button" data-action="save-row">儲存並檢核</button><button class="btn btn--ghost btn--sm" type="button" data-action="cancel-edit">取消</button></div></td>';
    }
    return '<td class="ms-opscell"><div class="ms-rowops"><button class="btn btn--ghost btn--sm" type="button" data-action="edit" data-row="' + r.id + '" aria-label="修改">修改</button><button class="btn btn--ghost btn--sm" type="button" data-action="remove" data-row="' + r.id + '" aria-label="移除">移除</button></div></td>';
  }

  // 欄位順序：顧客（序號、ID、姓名）→ 檢核結果 → 其他欄位；問題緊貼顧客，表格再寬也看得到
  function custCell(it, editing) {
    var r = it.r;
    var head = '<small class="ms-rowno">' + lineNo(r) + ' ' + mark(r) + '</small>';
    if (editing) return '<td>' + head + control('cid', U.draft) + '<small class="mr-muted" style="display:block;margin-top:2px">姓名、目前等級、理專由系統帶出</small></td>';
    return '<td' + bad(it, 'cid') + '>' + head + '<span class="ms-who"><strong>' + sysName(r) + '</strong><small>' + (r.cid || '（空白）') + '</small></span>' + was(r, 'cid') + '</td>';
  }

  function indRow(it) {
    var r = it.r, s = sevOf(it);
    if (inlineEdit() && U.editing === r.id) {
      var d = U.draft;
      return '<tr class="is-editing" data-edit-row="' + r.id + '"><td></td>' + custCell(it, true) + '<td>' + checkCell(it) + '</td><td>' + control('birth', d) + '</td>' +
        '<td>' + control('code', d) + '</td><td>' + control('list', d) + '</td><td>' + control('grade', d) + '</td><td>' + control('until', d) + '</td><td>' + control('note', d) + '</td>' + opsCell(r) + '</tr>';
    }
    var from = sysLv(r);
    var click = '';
    var cls = 'sev-' + s + (U.editing === r.id ? ' is-active' : '') + (click ? ' is-clickable' : '') + (r.status === 'added' ? ' is-new' : '');
    return '<tr class="' + cls + '"' + (it.skip ? ' style="opacity:.55"' : '') + click + '>' + selCell(r) + custCell(it) + '<td>' + checkCell(it) + '</td>' +
      '<td' + bad(it, 'birth') + '>' + val(r.birth) + was(r, 'birth') + '</td>' +
      '<td' + bad(it, 'code') + '>' + (from ? h.lv(from) : '<span class="mr-muted">—</span>') + '<span class="ms-arrow">→</span>' + (r.code ? h.lv(codeName(r.code)) : val('')) + was(r, 'code', function (v) { return codeName(v); }) + '</td>' +
      '<td' + bad(it, 'list') + '>' + val(optLabel(LISTS, r.list)) + was(r, 'list', function (v) { return optLabel(LISTS, v); }) + '</td>' +
      '<td' + bad(it, 'grade') + '>' + val(optLabel(GRADES, r.grade)) + was(r, 'grade', function (v) { return optLabel(GRADES, v); }) + '</td>' +
      '<td' + bad(it, 'until') + '>' + val(r.until) + was(r, 'until') + '</td><td' + bad(it, 'note') + ' class="ms-notecell">' + (r.note || '<span class="mr-muted">—</span>') + was(r, 'note') + '</td>' +
      opsCell(r) + '</tr>';
  }

  function famRow(it) {
    var r = it.r, s = sevOf(it), supp = ut() === 'supp';
    if (inlineEdit() && U.editing === r.id) {
      var d = U.draft;
      return supp
        ? '<tr class="is-editing" data-edit-row="' + r.id + '"><td></td><td>' + control('head', d) + '</td>' + custCell(it, true) + '<td>' + checkCell(it) + '</td><td>' + control('birth', d) + '</td><td>' + control('rel', d) + '</td><td class="mr-muted">系統帶出</td><td>' + control('note', d) + '</td>' + opsCell(r) + '</tr>'
        : '<tr class="is-editing" data-edit-row="' + r.id + '"><td></td><td>' + control('no', d) + '</td>' + custCell(it, true) + '<td>' + checkCell(it) + '</td><td>' + control('birth', d) + '</td><td>' + control('rel', d) + '</td><td>' + control('code', d) + '</td><td>' + control('grade', d) + '</td><td>' + control('until', d) + '</td><td class="mr-muted">系統帶出</td>' + opsCell(r) + '</tr>';
    }
    var click = '';
    var cls = 'sev-' + s + ' ms-fam-row' + (r.status === 'added' ? ' is-new' : '') + (U.editing === r.id ? ' is-active' : '') + (click ? ' is-clickable' : '');
    if (supp) {
      return '<tr class="' + cls + '"' + click + '>' + selCell(r) + '<td' + bad(it, 'head') + ' style="font-family:var(--font-mono)">' + val(r.head) + was(r, 'head') + '</td>' + custCell(it) + '<td>' + checkCell(it) + '</td><td' + bad(it, 'birth') + '>' + val(r.birth) + was(r, 'birth') + '</td>' +
        '<td' + bad(it, 'rel') + '>' + val(r.rel) + was(r, 'rel') + '</td><td' + bad(it, 'rm') + '>' + sysRm(r) + '</td><td class="ms-notecell">' + (r.note || '<span class="mr-muted">—</span>') + '</td>' + opsCell(r) + '</tr>';
    }
    return '<tr class="' + cls + '"' + click + '>' + selCell(r) + '<td style="font-family:var(--font-mono)">' + val(r.no) + was(r, 'no') + '</td>' + custCell(it) + '<td>' + checkCell(it) + '</td><td' + bad(it, 'birth') + '>' + val(r.birth) + was(r, 'birth') + '</td>' +
      '<td' + bad(it, 'rel') + '>' + val(r.rel) + was(r, 'rel') + '</td><td' + bad(it, 'code') + '>' + (r.code ? h.lv(codeName(r.code, true)) + (r.code === 'V' || r.code === 'W' ? ' <span class="mr-muted">' + r.code + '</span>' : '') : val('')) + was(r, 'code', function (v) { return codeName(v, true); }) + '</td>' +
      '<td' + bad(it, 'grade') + '>' + val(optLabel(GRADES, r.grade)) + was(r, 'grade', function (v) { return optLabel(GRADES, v); }) + '</td><td' + bad(it, 'until') + '>' + val(r.until) + was(r, 'until') + '</td>' +
      '<td' + bad(it, 'rm') + '>' + sysRm(r) + '</td>' + opsCell(r) + '</tr>';
  }

  function groupHead(g, ncol) {
    var errs = g.checks.filter(function (c) { return c.sev === 'err'; });
    var warns = g.checks.filter(function (c) { return c.sev === 'warn'; });
    var fam = ut() === 'supp' ? familyByHead(g.key) : null;
    var title = ut() === 'supp' ? '主戶 ' + g.key + (fam ? '・' + fam.headName + ' 家・' + fam.lv + '・既有 ' + fam.members.length + ' 人＋補件 ' + g.rows.length + ' 人' : '') : '家庭編號 ' + g.key + '・' + g.rows.length + ' 人';
    var msgs = errs.map(function (c) { return '<span class="ms-check__line ms-check--err"><span class="ms-check__icon">✕</span>' + c.msg + '</span>'; })
      .concat(warns.map(function (c) { return '<span class="ms-check__line ms-check--warn"><span class="ms-check__icon">!</span>' + c.msg + '</span>'; })).join('');
    var html = '<tr class="ms-fam-head' + (errs.length ? ' sev-err' : '') + '"><td colspan="' + ncol + '"><div style="display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center"><span>' + title + '</span>' +
      (msgs || '<span class="ms-check__line ms-check--ok"><span class="ms-check__icon">✓</span>家庭結構檢核通過</span>') + '</div></td></tr>';
    // 補件：既有成員逐欄列出（系統帶入、唯讀），與本次補件同一套欄位方便比對
    if (fam) {
      html += fam.members.map(function (m) {
        return '<tr class="is-existing">' + (readonly() ? '' : '<td></td>') + '<td style="font-family:var(--font-mono)">' + g.key + '</td>' +
          '<td><small class="ms-rowno">既有 <span class="ms-mark fa-mark--existing">系統帶入</span></small><span class="ms-who"><strong>' + m.name + '</strong><small>' + m.id + '</small></span></td>' +
          '<td><span class="mr-muted">既有成員・不可修改</span></td><td>' + (m.birth || '—') + '</td><td>' + m.rel + '</td><td>' + fam.rm + '</td><td><span class="mr-muted">—</span></td>' + (readonly() ? '' : '<td></td>') + '</tr>';
      }).join('');
    }
    return html;
  }

  function tableHead() {
    var sel0 = readonly() ? '' : '<th class="ms-selcell"><input class="check" type="checkbox" data-action="select-all" aria-label="全選"' + (U.rows.length && U.rows.every(function (r) { return U.selected[r.id]; }) ? ' checked' : '') + '></th>';
    var ops = readonly() ? '' : '<th class="ms-opscell"></th>';
    if (ut() === 'individual') return '<tr>' + sel0 + '<th>序號／顧客</th><th>檢核結果</th><th>顧客生日</th><th>保障會員等級（目前 → 上傳）</th><th>名單類別</th><th>升降等資格</th><th>保護截止日</th><th>備註</th>' + ops + '</tr>';
    if (ut() === 'supp') return '<tr>' + sel0 + '<th>主戶ID</th><th>序號／顧客</th><th>檢核結果</th><th>顧客生日</th><th>親屬關係</th><th>理專</th><th>備註</th>' + ops + '</tr>';
    return '<tr>' + sel0 + '<th>家庭編號</th><th>序號／顧客</th><th>檢核結果</th><th>顧客生日</th><th>親屬關係</th><th>會員註記</th><th>升降等資格</th><th>保護截止日</th><th>理專</th>' + ops + '</tr>';
  }
  function ncols() { return (ut() === 'individual' ? 8 : ut() === 'supp' ? 7 : 9) + (readonly() ? 0 : 2); }

  MS.R.uploadTable = function () {
    if (!hasData()) return '';
    var ev = evaluate();
    var items = ev.items.filter(passFilter);
    if (inlineEdit() && U.editing && !items.some(function (it) { return it.r.id === U.editing; })) {
      var cur = ev.items.filter(function (it) { return it.r.id === U.editing; })[0];
      if (cur) items.unshift(cur);
    }
    var hint = U.filter !== 'all' ? '<div class="ms-filterhint">篩選中：' + (U.filter === 'changed' ? '本次修改／新增' : U.filter.indexOf('msg:') === 0 ? U.filter.slice(4) : SEV_LABEL[U.filter]) + '（' + items.length + ' 筆）<button class="mr-link" type="button" data-action="filter" data-f="all">清除篩選</button></div>' : '';
    var body = '';
    var last = null;
    items.forEach(function (it) {
      if (it.group && it.group !== last) { last = it.group; body += groupHead(it.group, ncols()); }
      body += ut() === 'individual' ? indRow(it) : famRow(it);
    });
    if (!items.length) body = '<tr><td colspan="' + ncols() + '" class="mr-empty">' + (U.rows.length ? '沒有符合的資料' : '尚無資料，請上傳檔案或「新增一筆」') + '</td></tr>';
    return hint + '<div class="ms-wide"><table class="mr-table ms-sticky ms-edittable"><thead>' + tableHead() + '</thead><tbody>' + body + '</tbody></table></div>';
  };

  MS.R.uploadSummary = function () {
    if (!hasData()) return '';
    var c = counts();
    var keys = ['all', 'ok', 'warn', 'err', 'pick'];
    return keys.map(function (k) {
      return '<button type="button" data-action="filter" data-f="' + k + '" data-sev="' + k + '" aria-pressed="' + (U.filter === k) + '" class="' + (c[k] === 0 ? 'is-zero' : '') + '"><strong>' + c[k] + '</strong><span>' + SEV_LABEL[k] + '</span></button>';
    }).join('') +
      '<button type="button" data-action="filter" data-f="changed" aria-pressed="' + (U.filter === 'changed') + '" class="ms-summary__changed' + (c.edited + c.added === 0 ? ' is-zero' : '') + '"><strong>' + (c.edited + c.added) + '</strong><span>本次修改／新增</span></button>' +
      (c.skip ? '<span class="mr-muted" style="align-self:center;font-size:var(--text-sm)">另 ' + c.skip + ' 筆因重複未選取，不匯入</span>' : '');
  };

  // 勾選後出現的批次操作列
  MS.R.bulkBar = function () {
    var n = U.rows.filter(function (r) { return U.selected[r.id]; }).length;
    if (!n || readonly()) return '';
    return '<div class="ms-bulk" role="region" aria-label="批次操作"><strong>已選 ' + n + ' 筆</strong><button class="btn btn--secondary btn--sm" type="button" data-action="bulk-open">批次設定截止日／升降等資格</button>' +
      '<button class="btn btn--secondary btn--sm" type="button" data-action="bulk-remove">移除所選</button><button class="mr-link" type="button" data-action="select-none">取消選取</button></div>';
  };

  // 已移除清單（送出前可復原；覆核唯讀）
  MS.R.removedList = function () {
    if (!hasData() || !U.removed.length) return '';
    return '<details class="ms-removed"' + (readonly() ? ' open' : '') + '><summary>已移除 ' + U.removed.length + ' 筆（送出後不匯入' + (readonly() ? '' : '，可復原') + '）</summary><table class="mr-table"><tbody>' +
      U.removed.map(function (r) {
        var name = lookup(r) ? lookup(r).name : '—';
        return '<tr><td style="width:90px" class="mr-muted">' + lineNo(r) + '</td><td>' + h.who(name, r.cid || '（空白）') + '</td><td>' + (r.birth || '') + '</td><td>' + (ut() === 'individual' ? codeName(r.code) + '・' + optLabel(LISTS, r.list) : ut() === 'family' ? '家庭編號 ' + r.no + '・' + (r.rel || '') : '主戶 ' + r.head) + '</td>' +
          (readonly() ? '' : '<td class="is-num"><button class="btn btn--ghost btn--sm" type="button" data-action="restore" data-row="' + r.id + '">復原</button></td>') + '</tr>';
      }).join('') + '</tbody></table></details>';
  };

  MS.R.uploadHint = function () {
    if (!hasData()) return '請先上傳檔案，或手動新增資料';
    if (U.editing) return '<span style="color:var(--amber-700);font-weight:600">有一筆正在修改，請先儲存或取消</span>';
    var c = counts();
    if (!c.all) return '尚無資料';
    if (c.err || c.pick) return '<span style="color:var(--red-700);font-weight:600">無法送出：' + [c.err ? '錯誤 ' + c.err + ' 筆' : '', c.pick ? '待選擇 ' + c.pick + ' 筆' : ''].filter(Boolean).join('、') + '</span>';
    return '可送出 ' + c.all + ' 筆' + (c.warn ? '・' + c.warn + ' 筆提醒將於送出時確認' : '');
  };

  MS.R.changeSummary = function () {
    var c = counts();
    if (!c.edited && !c.added && !c.removed) return '本次無線上修改，皆為檔案原值。';
    return '線上修改 <b>' + c.edited + '</b> 筆、手動新增 <b>' + c.added + '</b> 筆、移除 <b>' + c.removed + '</b> 筆。修改過的欄位旁標示「原」值；移除的資料列在名單下方。';
  };

  MS.R.ackList = function () {
    var groups = {};
    evaluate().items.forEach(function (it) {
      if (it.skip) return;
      allChecks(it).forEach(function (c) { if (c.sev === 'warn') groups[c.msg] = (groups[c.msg] || 0) + 1; });
    });
    var c = counts();
    return '<ul class="ms-list">' + Object.keys(groups).map(function (k) {
      var key = k.indexOf('請確認是否設定') !== -1;
      return '<li' + (key ? ' style="font-weight:700;color:var(--amber-700)"' : '') + '>' + k + '：' + groups[k] + ' 筆' + (key ? '（請確認是否遺漏填寫）' : '') + '</li>';
    }).join('') + (c.edited + c.added + c.removed ? '<li>線上修改 ' + c.edited + ' 筆、手動新增 ' + c.added + ' 筆、移除 ' + c.removed + ' 筆（覆核可見）</li>' : '') + '</ul>';
  };

  MS.R.fileCard = function () {
    var name = { individual: '個人會員名單_202612.xlsx', family: '家庭會員名單_202612.xlsx', supp: '家庭補件_202612.xlsx' }[ut()];
    if (U.manual) return '<div class="ms-file"><span class="ms-file__icon">✎</span><div><div class="ms-file__name">手動建立（未上傳檔案）</div><div class="ms-file__meta">逐筆新增資料；也可隨時改為上傳檔案（會覆蓋目前資料）</div></div><div class="ms-file__actions"><button class="btn btn--secondary btn--sm" type="button" data-action="choose-file">上傳檔案</button></div></div>';
    return '<div class="ms-file"><span class="ms-file__icon">XLSX</span><div><div class="ms-file__name">' + name + '</div><div class="ms-file__meta">2026/12/02 10:42 上傳・檔案 ' + (U.rows.filter(function (r) { return r.line; }).length + U.removed.filter(function (r) { return r.line; }).length) + ' 筆</div></div>' +
      '<div class="ms-file__actions"><button class="btn btn--ghost btn--sm" type="button" data-action="toast" data-msg="已下載檢核結果（含目前修改與錯誤訊息）">下載檢核結果</button><button class="btn btn--secondary btn--sm" type="button" data-action="choose-file">重新上傳</button></div></div>';
  };

  /* ------------------------------------------------------------ 名單上傳：案件列表 */

  var CASES = [
    { no: 'APP-202612-004', type: '個人會員', ut: 'individual', date: '2026/12/02', by: '10512 王小明', n: 14, status: '暫存中', rel: '—', ds: 'err' },
    { no: 'APP-202612-003', type: '家庭會員補件', ut: 'supp', date: '2026/12/02', by: '10512 王小明', n: 3, status: '暫存中', rel: '—', ds: 'err' },
    { no: 'APP-202612-002', type: '家庭會員', ut: 'family', date: '2026/12/01', by: '10512 王小明', n: 12, status: '退回經辦', rel: '—', ds: 'fixed' },
    { no: 'APP-202611-010', type: '個人會員', ut: 'individual', date: '2026/11/28', by: '10512 王小明', n: 12, status: '覆核中', rel: '—' },
    { no: 'APP-202611-007', type: '家庭會員', ut: 'family', date: '2026/11/25', by: '10533 林怡君', n: 12, status: '覆核中', rel: '—' },
    { no: 'APP-202611-005', type: '個人會員', ut: 'individual', date: '2026/11/20', by: '10533 林怡君', n: 120, status: '已生效', rel: '2026/11/21' },
    { no: 'APP-202607-009', type: '家庭會員補件', ut: 'supp', date: '2026/07/28', by: '10533 林怡君', n: 1, status: '已生效', rel: '2026/08/01' },
    { no: 'APP-202611-002', type: '個人會員', ut: 'individual', date: '2026/11/05', by: '10512 王小明', n: 2, status: '取消', rel: '—' }
  ];
  var STATUS_BADGE = { '暫存中': 'draft', '覆核中': 'info', '退回經辦': 'error', '已生效': 'published', '取消': 'archived' };
  MS.uploadCases = CASES;

  MS.R.caseTable = function () {
    var sub = state.sub;
    var badge = function (s) { return '<span class="badge badge--' + STATUS_BADGE[s] + '">' + s + '</span>'; };
    if (sub === 'unlock') {
      var rows = [
        { no: 'UNL-202612-001', unit: '個人金融部', by: '10512 王小明', n: 2, time: '2026/12/01 14:20', status: '暫存中' },
        { no: 'UNL-202611-001', unit: '個人金融部', by: '10533 林怡君', n: 1, time: '2026/11/12 09:05', status: '已生效' }
      ];
      return '<table class="mr-table"><thead><tr><th>系統編號</th><th>申請單位</th><th>經辦人</th><th class="is-num">申請筆數</th><th>申請時間</th><th>狀態</th><th class="is-num">操作</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td>' + r.no + '</td><td>' + r.unit + '</td><td>' + r.by + '</td><td class="is-num">' + r.n + '</td><td>' + r.time + '</td><td>' + badge(r.status) + '</td>' +
            '<td class="is-num"><button class="btn btn--secondary btn--sm" type="button" data-set="screen=doc;doc=unlock;found=none" data-noactive>查看明細</button></td></tr>';
        }).join('') + '</tbody></table>';
    }
    var list = CASES.filter(function (c) {
      if (sub === 'review') return c.status === '覆核中' || c.status === '已生效';
      return true;
    });
    if (sub === 'review') {
      return '<table class="mr-table"><thead><tr><th>系統編號</th><th>申請類型</th><th>申請單位</th><th>經辦人</th><th class="is-num">申請筆數</th><th>上傳時間</th><th>狀態</th><th class="is-num">操作</th></tr></thead><tbody>' +
        list.map(function (c) {
          return '<tr><td>' + c.no + '</td><td>' + c.type + '</td><td>個人金融部</td><td>' + c.by + '</td><td class="is-num">' + c.n + '</td><td>' + c.date + ' 10:12</td><td>' + badge(c.status) + '</td>' +
            '<td class="is-num"><button class="btn btn--secondary btn--sm" type="button" data-action="open-case" data-ut="' + c.ut + '" data-doc="review" data-ds="fixed">查看明細</button></td></tr>';
        }).join('') + '</tbody></table>';
    }
    return '<table class="mr-table"><thead><tr><th>申請編號</th><th>上傳類型</th><th>申請日期</th><th>上傳人員</th><th class="is-num">筆數</th><th>狀態</th><th>放行日期</th><th class="is-num">操作</th></tr></thead><tbody>' +
      list.map(function (c) {
        var editable = c.status === '暫存中' || c.status === '退回經辦';
        var ops = editable
          ? '<button class="btn btn--secondary btn--sm" type="button" data-action="open-case" data-ut="' + c.ut + '" data-doc="upload" data-ds="' + c.ds + '" data-returned="' + (c.status === '退回經辦' ? 'y' : 'n') + '">編輯</button>' + (c.status === '暫存中' ? ' <button class="btn btn--ghost btn--sm" type="button" data-action="toast" data-msg="已刪除暫存案件（示意）">刪除</button>' : '')
          : '<button class="btn btn--secondary btn--sm" type="button" data-action="open-case" data-ut="' + c.ut + '" data-doc="review" data-ds="fixed">查看</button>';
        return '<tr' + (c.status === '退回經辦' ? ' class="sev-err"' : '') + '><td>' + c.no + '</td><td>' + c.type + '</td><td>' + c.date + '</td><td>' + c.by + '</td><td class="is-num">' + c.n + '</td><td>' + badge(c.status) + '</td><td>' + c.rel + '</td><td class="is-num">' + ops + '</td></tr>';
      }).join('') + '</tbody></table>';
  };

  /* ------------------------------------------------------------ 卡控解控單據（單一用途，不抽元件） */

  MS.R.unlockDoc = function () {
    var found = state.found;
    var result = '';
    if (found === 'yes') {
      result = '<dl class="ms-found"><div><dt>顧客ID</dt><dd style="font-family:var(--font-mono)">F208***147</dd></div><div><dt>顧客生日</dt><dd>1979/05/21</dd></div><div><dt>目前名單類別</dt><dd>' + h.special({ type: '卡控名單', until: '9999/12/31' }) + '</dd></div><div><dt>會員註記</dt><dd>Z-非大個金會員</dd></div>' +
        '<label class="field"><span class="field__label" style="font-size:var(--text-xs)">解控原因</span><input class="input" type="text" value="顧客 11/28 臨櫃申請恢復會員資格"></label><div><button class="btn btn--primary" type="button" data-action="unlock-add">加入名單</button></div></dl>';
    } else if (found === 'no') {
      result = '<div class="mr-banner mr-banner--error" style="margin:0"><span class="mr-banner__icon">✕</span><div><strong>該顧客無上傳卡控名單</strong>，無法加入解控名單。（訊息待業務提供）</div></div>';
    }
    var list = [{ id: 'B310***864', birth: '1969/04/30', name: '曾國雄', reason: '顧客來電申請恢復' }];
    if (found === 'added') list.push({ id: 'F208***147', birth: '1979/05/21', name: '吳淑芬', reason: '顧客 11/28 臨櫃申請恢復會員資格' });
    return '<div class="ms-toolbar"><button class="mr-link" type="button" data-set="screen=main;sub=unlock" data-noactive>← 返回卡控解控</button></div>' +
      '<div class="mr-head"><div><h1>卡控名單解控 <span class="badge badge--draft">暫存中</span></h1><p>解控後顧客回到會員資格計算範圍，次月初依升降等規則判斷。</p></div></div>' +
      '<section class="card mr-card" style="padding:var(--space-5) var(--space-4)"><ol class="mr-steps" style="grid-template-columns:repeat(3,1fr)"><li class="mr-step is-current"><span class="mr-step__dot"></span><span class="mr-step__label">建立名單</span><span class="mr-step__meta">2026/12/01・王小明</span></li><li class="mr-step"><span class="mr-step__dot"></span><span class="mr-step__label">系統檢核</span></li><li class="mr-step"><span class="mr-step__dot"></span><span class="mr-step__label">送出放行</span></li></ol></section>' +
      '<section class="card mr-card"><div class="mr-card__head"><h2>申請資訊</h2></div><div class="mr-card__body"><dl class="mr-info"><div><dt>申請編號</dt><dd>UNL-202612-001</dd></div><div><dt>申請單位</dt><dd>個人金融部</dd></div><div><dt>經辦人員</dt><dd>10512 王小明</dd></div><div class="is-full"><dt>本案解控原因</dt><dd><textarea class="textarea" rows="2">顧客主動申請恢復大個金會員資格</textarea></dd></div></dl></div></section>' +
      '<section class="card mr-card"><div class="mr-card__head"><h2>查詢顧客</h2><p>以顧客 ID ＋生日單筆查詢；無卡控名單者不可加入</p></div><div class="mr-card__body" style="display:grid;gap:var(--space-4)">' +
      '<div class="mr-filter" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;padding:0"><label class="field"><span class="field__label">顧客ID</span><input class="input" type="text" value="F208***147" data-unlock-id></label><label class="field"><span class="field__label">顧客生日</span><input class="input" type="text" value="1979/05/21"></label><div class="mr-filter__btns"><button class="btn btn--primary" type="button" data-action="unlock-search">查詢</button></div></div>' +
      result + '<p class="mr-foot" style="margin:0">原型：ID 以 F208 開頭會查到卡控名單，其他 ID 顯示阻擋訊息。</p></div></section>' +
      '<section class="card mr-card"><div class="mr-card__head"><h2>本次解控名單（' + list.length + '）</h2></div><table class="mr-table"><thead><tr><th>顧客</th><th>顧客生日</th><th>目前名單類別</th><th>會員註記</th><th>解控原因</th><th class="is-num"></th></tr></thead><tbody>' +
      list.map(function (r) { return '<tr><td>' + h.who(r.name, r.id) + '</td><td>' + r.birth + '</td><td>' + h.special({ type: '卡控名單', until: '9999/12/31' }) + '</td><td>Z-非大個金會員</td><td>' + r.reason + '</td><td class="is-num"><button class="btn btn--ghost btn--sm" type="button" data-action="toast" data-msg="已移除（示意）">移除</button></td></tr>'; }).join('') +
      '</tbody></table></section>' +
      '<div class="mr-actionbar"><span class="mr-actionbar__hint">共 ' + list.length + ' 筆</span><button class="btn btn--ghost" type="button" data-set="screen=main;sub=unlock" data-noactive>取消</button><button class="btn btn--secondary" type="button" data-action="toast" data-msg="已暫存">暫存</button><button class="btn btn--primary" type="button" data-action="toast" data-msg="已送出放行（示意）">送出放行</button></div>';
  };

  /* ------------------------------------------------------------ 動作 */

  var A = MS.actions;
  var toast = h.toast;
  function rowById(id) { return U.rows.filter(function (r) { return r.id === id; })[0]; }

  function startEdit(id) {
    var r = rowById(id);
    if (!r) return;
    U.editing = id;
    U.draft = {};
    FIELDS[ut()].forEach(function (f) { U.draft[f] = r[f] || ''; });
    MS.render();
    var first = document.querySelector('[data-edit-row="' + id + '"] .ms-edit');
    if (first) first.focus();
  }

  function finishEdit(r, apply) {
    var before = Object.assign({}, r);
    Object.assign(r, U.draft);
    if (r.status !== 'added') {
      var changed = FIELDS[ut()].some(function (f) { return (r.orig[f] || '') !== (r[f] || ''); });
      r.status = changed ? 'edited' : 'file';
    }
    delete r.isNew;
    // CIP 重號：ID 或生日改了就要重新選
    if (before.cid !== r.cid || before.birth !== r.birth) delete U.picked[r.id];
    if (apply) {
      U.rows.forEach(function (o) {
        if (o === r || o.no !== r.no) return;
        ['code', 'grade', 'until'].forEach(function (f) {
          if (f === 'code' && (r.code === 'V' || r.code === 'W')) return;
          o[f] = r[f];
        });
        if (o.status !== 'added') o.status = FIELDS.family.some(function (f) { return (o.orig[f] || '') !== (o[f] || ''); }) ? 'edited' : 'file';
      });
    }
    U.editing = null; U.draft = null;
    MS.render();
    var it = evaluate().items.filter(function (x) { return x.r.id === r.id; })[0];
    var s = sevOf(it);
    toast(s === 'err' ? '已儲存，重新檢核仍有錯誤' : s === 'pick' ? '已儲存，請選擇重號資料' : '已儲存並重新檢核：' + (s === 'warn' ? '有提醒' : '正確') + (apply ? '（已套用至同家庭成員）' : ''), s === 'err');
  }

  A['save-row'] = function () {
    var r = rowById(U.editing);
    if (!r) return;
    // 家庭會員：改了整戶須一致的欄位 → 詢問是否套用同家庭其他成員
    if (ut() === 'family') {
      var others = U.rows.filter(function (o) { return o !== r && o.no === U.draft.no; });
      var diff = ['code', 'grade', 'until'].filter(function (f) { return (U.draft[f] || '') !== (r[f] || '') && others.some(function (o) { return (o[f] || '') !== (U.draft[f] || ''); }); });
      if (others.length && diff.length) {
        var d = document.getElementById('dlg-family');
        d.querySelector('[data-family-desc]').innerHTML = '家庭編號 <b>' + U.draft.no + '</b> 的「' + diff.map(function (f) { return FIELD_LABEL[f]; }).join('、') + '」須整戶一致。要把這次的修改一起套用到同家庭其他 <b>' + others.length + '</b> 位成員嗎？';
        d.showModal();
        return;
      }
    }
    finishEdit(r, false);
  };
  A['family-apply'] = function (t) { document.getElementById('dlg-family').close(); finishEdit(rowById(U.editing), t.getAttribute('data-apply') === 'all'); };

  A.edit = function (t) {
    var id = t.getAttribute('data-row');
    if (!id) return;
    if (U.editing && U.editing !== id) { toast('有一筆正在修改，請先儲存或取消', true); return; }
    if (U.editing) { var cur = rowById(U.editing); if (cur && cur.isNew) U.rows.splice(U.rows.indexOf(cur), 1); }
    startEdit(id);
  };
  A['cancel-edit'] = function () {
    var r = rowById(U.editing);
    if (r && r.isNew) U.rows.splice(U.rows.indexOf(r), 1);
    U.editing = null; U.draft = null; MS.render();
  };
  A['add-row'] = function () {
    if (U.editing) { toast('有一筆正在修改，請先儲存或取消', true); return; }
    if (U.editing) { var cur = rowById(U.editing); if (cur && cur.isNew) U.rows.splice(U.rows.indexOf(cur), 1); }
    var r = { id: 'n' + (++U.seq), line: null, status: 'added', orig: null, isNew: true };
    FIELDS[ut()].forEach(function (f) { r[f] = ''; });
    if (ut() === 'individual') { r.list = '2'; r.grade = '2'; }
    if (ut() === 'family') { r.grade = '2'; }
    U.rows.unshift(r);
    U.filter = 'all';
    startEdit(r.id);
  };
  A.remove = function (t) {
    var r = rowById(t.getAttribute('data-row'));
    if (!r) return;
    U.rows.splice(U.rows.indexOf(r), 1);
    if (r.status !== 'added') U.removed.push(r);
    delete U.selected[r.id];
    if (U.editing === r.id) { U.editing = null; U.draft = null; }
    MS.render();
    toast(r.status === 'added' ? '已刪除手動新增的資料' : '已移除第 ' + r.line + ' 筆，可在「已移除」復原');
  };
  A.restore = function (t) {
    var id = t.getAttribute('data-row');
    var r = U.removed.filter(function (x) { return x.id === id; })[0];
    U.removed.splice(U.removed.indexOf(r), 1);
    U.rows.push(r);
    U.rows.sort(function (a, b) { return (a.line || 999) - (b.line || 999); });
    MS.render(); toast('已復原第 ' + r.line + ' 筆');
  };
  A.select = function (t) { U.selected[t.getAttribute('data-row')] = t.checked; MS.render(); };
  A['select-all'] = function (t) { U.selected = {}; if (t.checked) U.rows.forEach(function (r) { U.selected[r.id] = true; }); MS.render(); };
  A['select-none'] = function () { U.selected = {}; MS.render(); };
  A['bulk-remove'] = function () {
    var ids = Object.keys(U.selected).filter(function (k) { return U.selected[k]; });
    U.rows.filter(function (r) { return ids.indexOf(r.id) !== -1; }).forEach(function (r) {
      U.rows.splice(U.rows.indexOf(r), 1);
      if (r.status !== 'added') U.removed.push(r);
    });
    U.selected = {}; MS.render(); toast('已移除 ' + ids.length + ' 筆，可在「已移除」復原');
  };
  A['bulk-open'] = function () { document.getElementById('dlg-bulk').showModal(); };
  A['bulk-apply'] = function () {
    var d = document.getElementById('dlg-bulk');
    var until = d.querySelector('[data-bulk="until"]').value.trim();
    var grade = d.querySelector('[data-bulk="grade"]').value;
    var useUntil = d.querySelector('[data-bulk-on="until"]').checked;
    var useGrade = d.querySelector('[data-bulk-on="grade"]').checked;
    if (!useUntil && !useGrade) { toast('請勾選要設定的欄位', true); return; }
    var n = 0;
    U.rows.forEach(function (r) {
      if (!U.selected[r.id] || !('until' in r)) return;
      if (useUntil) r.until = until;
      if (useGrade) r.grade = grade;
      if (r.status !== 'added') r.status = FIELDS[ut()].some(function (f) { return (r.orig[f] || '') !== (r[f] || ''); }) ? 'edited' : 'file';
      n++;
    });
    d.close(); U.selected = {}; MS.render(); toast('已批次設定 ' + n + ' 筆並重新檢核');
  };
  A.filter = function (t) { U.filter = t.getAttribute('data-f'); MS.render(); };
  A.recheck = function () { MS.render(); toast('已重新檢核全部 ' + counts().all + ' 筆（主機資料為最新）'); };

  A.pick = function (t) {
    var r = rowById(t.getAttribute('data-row'));
    var kind = t.getAttribute('data-kind');
    var d = document.getElementById('dlg-pick');
    var opts, key;
    if (kind === 'cip') {
      opts = lookup(r).cip; key = r.id;
      d.querySelector('[data-pick-title]').textContent = '選擇本次要修改之顧客';
      d.querySelector('[data-pick-desc]').textContent = r.cid + '・' + r.birth + ' 對應多筆 CIP 顧客資料且姓名不一致。選擇的顧客會標示「重號顧客」。';
    } else {
      key = 'dup:' + r.cid + '|' + r.birth;
      opts = U.rows.filter(function (x) { return x.cid === r.cid && x.birth === r.birth; }).map(function (x) {
        return { v: x.id, label: (x.line ? '第 ' + x.line + ' 列' : '手動新增') + '・' + codeName(x.code), sub: '截止日 ' + (x.until || '（空白）') + '・' + optLabel(GRADES, x.grade) + (x.note ? '・備註：' + x.note : '') };
      });
      d.querySelector('[data-pick-title]').textContent = '選擇生效資料';
      d.querySelector('[data-pick-desc]').textContent = r.cid + '・' + r.birth + ' 在名單中出現 ' + opts.length + ' 次。選擇一筆生效，未選取的資料不匯入（比照重號顧客處理）。';
    }
    d.querySelector('[data-pick-body]').innerHTML = opts.map(function (o, i) {
      return '<label><input type="radio" name="pick" value="' + o.v + '"' + (i === 0 ? ' checked' : '') + '><span><b>' + o.label + '</b><br><small>' + o.sub + '</small></span><span></span></label>';
    }).join('');
    d.dataset.key = key;
    d.showModal();
  };
  A['pick-confirm'] = function () {
    var d = document.getElementById('dlg-pick');
    var v = d.querySelector('input[name="pick"]:checked');
    if (v) U.picked[d.dataset.key] = v.value;
    d.close(); MS.render(); toast('已選擇，該筆標示「重號顧客」');
  };

  function simulateUpload(kind) {
    U.manual = false;
    MS.set('docstate=checking');
    var bar = document.querySelector('.ms-progress__bar');
    var txt = document.querySelector('[data-progress-text]');
    var n = 0;
    var timer = setInterval(function () {
      n += 1250;
      if (bar) bar.style.width = Math.min(100, (n / 10000) * 100) + '%';
      if (txt) txt.textContent = '檢核中 ' + Math.min(n, 10000).toLocaleString() + ' / 10,000 筆';
      if (n >= 10000) {
        clearInterval(timer);
        load(kind);
        MS.set('docstate=ready');
        var c = counts();
        toast(c.err ? '檢核完成：' + c.err + ' 筆錯誤，可直接點選修改' : '檢核完成');
      }
    }, 120);
  }
  A['choose-file'] = function () {
    if (!hasData() || (!U.rows.length && !U.removed.length)) { simulateUpload('file'); return; }
    document.getElementById('dlg-overwrite').showModal();
  };
  A.overwrite = function () { document.getElementById('dlg-overwrite').close(); simulateUpload('corrected'); };
  A.badfile = function () { MS.set('docstate=badfile'); };
  A.manual = function () { load('empty'); U.manual = true; MS.set('docstate=ready'); A['add-row'](); };
  A.load = function (t) {
    var kind = t.getAttribute('data-ds');
    U.manual = false;
    if (kind === 'empty') { load('empty'); MS.set('docstate=empty'); return; }
    load(kind === 'fixed' ? 'fixed' : 'file');
    MS.set('docstate=ready');
  };
  A['new-case'] = function () {
    load('empty'); U.manual = false;
    window.scrollTo(0, 0);
    MS.set('screen=doc;doc=upload;docstate=empty;ut=individual;returned=n;relresult=none');
  };
  A['open-case'] = function (t) {
    state.ut = t.getAttribute('data-ut');
    load(t.getAttribute('data-ds') === 'fixed' ? 'fixed' : 'file');
    U.manual = false;
    window.scrollTo(0, 0);
    MS.set('screen=doc;doc=' + t.getAttribute('data-doc') + ';docstate=ready;returned=' + (t.getAttribute('data-returned') || 'n') + ';relresult=none');
  };

  function blockSubmit() {
    if (U.editing) { toast('有一筆正在修改，請先儲存或取消', true); return true; }
    var c = counts();
    if (!c.all) { toast('尚無資料可送出', true); return true; }
    if (c.err || c.pick) { toast(c.err ? '尚有 ' + c.err + ' 筆錯誤，請修改或移除' : '尚有 ' + c.pick + ' 筆待選擇', true); return true; }
    return false;
  }
  function done() { toast('已送出覆核（示意）'); setTimeout(function () { MS.set('screen=main;sub=mine'); }, 600); }
  A.submit = function () { if (blockSubmit()) return; if (counts().warn) { MS.render(); document.getElementById('dlg-ack').showModal(); return; } done(); };
  A['ack-confirm'] = function () { document.getElementById('dlg-ack').close(); done(); };
  A.save = function () {
    var missing = U.rows.some(function (r) { return FIELDS[ut()].some(function (f) { return f !== 'note' && f !== 'until' && !r[f]; }); });
    if (missing) { toast('有必填欄位未填寫，無法暫存', true); return; }
    toast('已暫存（含線上修改；檢核錯誤可暫存）');
  };
  A.reject = function () {
    var op = document.querySelector('[data-opinion]:not([hidden])');
    op = Array.prototype.slice.call(document.querySelectorAll('[data-opinion]')).filter(function (x) { return x.offsetParent; })[0] || op;
    if (!op.value.trim()) { op.classList.add('is-invalid'); op.focus(); toast('退回經辦時須填寫覆核意見', true); return; }
    op.classList.remove('is-invalid'); toast('已退回經辦（示意）'); setTimeout(function () { MS.set('screen=main;sub=review'); }, 600);
  };
  A.approve = function () {
    if (state.rel === 'fail') { MS.set('relresult=fail'); toast('再次檢核未通過，已退回經辦', true); return; }
    toast('覆核通過，會員資格生效（示意）'); setTimeout(function () { MS.set('screen=main;sub=review'); }, 600);
  };
  A['unlock-search'] = function () { MS.set('found=' + (document.querySelector('[data-unlock-id]').value.indexOf('F208') === 0 ? 'yes' : 'no')); };
  A['unlock-add'] = function () { MS.set('found=added'); toast('已加入本次解控名單'); };

  // 編輯中欄位即時寫回草稿（重新繪製時不會遺失輸入）
  document.addEventListener('input', function (e) {
    var f = e.target.getAttribute && e.target.getAttribute('data-field');
    if (f && U.draft && e.target.closest('[data-edit-row]')) U.draft[f] = e.target.value.trim();
  });
  document.addEventListener('change', function (e) {
    var f = e.target.getAttribute && e.target.getAttribute('data-field');
    if (f && U.draft && e.target.closest('[data-edit-row]')) U.draft[f] = e.target.value.trim();
  });
  document.addEventListener('keydown', function (e) {
    if (!U.draft || !e.target.closest || !e.target.closest('[data-edit-row]')) return;
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); A['save-row'](); }
    if (e.key === 'Escape') A['cancel-edit']();
  });

  // 「重新上傳」載入修正後檔案：沿用 fixedData 的值，但全部視為檔案原值（沒有線上修改）
  var baseLoad = load;
  load = function (kind) {
    if (kind !== 'corrected') return baseLoad(kind);
    var d = fixedData();
    var rows = d.rows.map(function (r, i) {
      var x = {}; FIELDS[ut()].forEach(function (f) { x[f] = r[f]; });
      var n = Object.assign({ id: 'c' + (i + 1), line: i + 1, status: 'file' }, x);
      n.orig = Object.assign({}, x);
      return n;
    });
    U.rows = rows; U.removed = []; U.selected = {}; U.editing = null; U.draft = null; U.filter = 'all';
    U.picked = {};
    rows.forEach(function (r) { if (lookup(r) && lookup(r).cip) U.picked[r.id] = lookup(r).cip[0].v; });
    if (ut() === 'individual') {
      var dupRows = rows.filter(function (r) { return r.cid === 'V208***222'; });
      if (dupRows.length > 1) U.picked['dup:V208***222|1995/06/06'] = dupRows[dupRows.length - 1].id;
    }
  };
  MS.loadUpload = load;

  /* ------------------------------------------------------------ 狀態掛勾、對話框 */

  MS.setHooks.push(function (key, value, st) {
    // 原型：已有資料時切換上傳類別 → 換成該類別的範例資料
    if (key === 'ut' && st.docstate === 'ready' && st.screen === 'doc') { load(U.lastKind || 'file'); }
    if (key === 'screen' && value !== 'doc') { U.editing = null; U.draft = null; U.selected = {}; }
    if (key === 'init' && st.screen === 'doc' && st.doc !== 'unlock' && st.docstate === 'ready') load(st.ds === 'fixed' ? 'fixed' : 'file');
  });

  MS.initHooks.push(function () {
    MS.injectHtml(
      '<dialog class="ms-dialog" id="dlg-overwrite"><div class="ms-dialog__head"><h2>重新上傳</h2></div><div class="ms-dialog__body"><p>原上傳/修改資料將被覆蓋，是否要上傳檔案?</p><p class="mr-muted" style="font-size:var(--text-sm)">目前的線上修改、新增與移除都會被新檔案取代。</p></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>否</button><button class="btn btn--primary" type="button" data-action="overwrite">是，選擇新檔案</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-pick"><div class="ms-dialog__head"><h2 data-pick-title>選擇</h2><p data-pick-desc></p></div><div class="ms-dialog__body"><div class="ms-pick" data-pick-body></div></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--primary" type="button" data-action="pick-confirm">確定</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-ack"><div class="ms-dialog__head"><h2>送出前確認</h2><p>以下提醒不阻擋送出；確認後會記錄在案件中，供覆核人員檢視。</p></div><div class="ms-dialog__body"><div data-render="ackList"></div></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>返回檢查</button><button class="btn btn--primary" type="button" data-action="ack-confirm">已確認，送出覆核</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-family"><div class="ms-dialog__head"><h2>套用到同家庭成員？</h2><p data-family-desc></p></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>返回修改</button><button class="btn btn--secondary" type="button" data-action="family-apply" data-apply="one">只改這位</button><button class="btn btn--primary" type="button" data-action="family-apply" data-apply="all">套用整戶</button></div></dialog>' +

      '<dialog class="ms-dialog" id="dlg-bulk"><div class="ms-dialog__head"><h2>批次設定</h2><p>套用到勾選的資料；套用後逐筆重新檢核。</p></div><div class="ms-dialog__body">' +
      '<label class="field"><span class="field__label"><input class="check" type="checkbox" data-bulk-on="until" checked> 會員資格保護截止日</span><input class="input" data-bulk="until" value="2027/12/31" placeholder="YYYY/MM/DD，留空代表不設定"></label>' +
      '<label class="field"><span class="field__label"><input class="check" type="checkbox" data-bulk-on="grade"> 會員升降等資格</span><select class="input select" data-bulk="grade"><option value="1">1-維持原等級</option><option value="2" selected>2-僅可升等</option></select></label>' +
      '<p class="mr-muted" style="font-size:var(--text-xs)">家庭會員須整戶一致；只勾部分成員可能造成「須一致」錯誤。補件不適用（沿用家庭戶設定）。</p></div>' +
      '<div class="ms-dialog__foot"><button class="btn btn--ghost" type="button" data-close>取消</button><button class="btn btn--primary" type="button" data-action="bulk-apply">套用</button></div></dialog>');
  });
})();
