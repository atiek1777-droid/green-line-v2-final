(async function () {
'use strict';
var $ = GL.$, esc = GL.esc;
var boot = await GL.boot({ manager: true }); var sb = boot.sb, me = boot.profile; if (!sb) return;
$('#who').textContent = (me.full_name || me.email) + ' — ' + GL.ROLE[me.role];
$('#out').onclick = GL.logout;
var app = $('#app'), tab = 'services', exMonth = GL.today().slice(0, 7);
var TABS = [['services', 'الخدمات والأسعار'], ['employees', 'الموظفون'], ['expenses', 'المصروفات'], ['users', 'المستخدمون'], ['settings', 'الإعدادات'], ['audit', 'سجل التدقيق']];
var IMGS = [['svc-regular', 'غسيل عادي'], ['svc-wax', 'واكس'], ['svc-nano', 'نانو'], ['svc-shampoo', 'شامبو'], ['svc-interior', 'تلميع داخلي'], ['header-car', 'عام']];
var CATS = ['مواد تنظيف', 'كهرباء', 'مياه', 'صيانة', 'إيجار', 'مشتريات', 'أخرى'];
var opts = function (l, sel) { return l.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(sel) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); };
var val = function (b, id) { return $(id, b).value.trim(); };
var num = function (b, id) { var v = val(b, id); return v === '' ? 0 : GL.toNum(v); };
var ymd = GL.ymd;

$('#tabs').innerHTML = TABS.map(function (t) { return '<button class="chip" data-t="' + t[0] + '" aria-pressed="' + (t[0] === tab) + '">' + t[1] + '</button>'; }).join('');
$('#tabs').onclick = function (e) { var b = e.target.closest('[data-t]'); if (!b) return; tab = b.dataset.t; GL.$$('#tabs .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); go(); };
async function go() { app.innerHTML = '<div class="boot"><div class="spin"></div></div>'; try { await V[tab](); } catch (e) { GL.fail(e); app.innerHTML = '<div class="empty"><b>تعذر تحميل البيانات</b></div>'; } }
async function save(fn, api, okMsg) { try { await fn(); if (api) api.close(); GL.toast(okMsg || 'تم الحفظ'); go(); } catch (e) { GL.fail(e); var m = $('.msg', api && api.el); if (m) m.textContent = e.message || ''; } }

/* ---------- الخدمات والأسعار ---------- */
async function vServices() {
  var r = await Promise.all([GL.run(sb.from('services').select('*').order('sort_order')), GL.run(sb.from('service_prices').select('*'))]);
  var sv = r[0], pr = r[1];
  app.innerHTML = '<div class="row sb"><h2 class="h1">الخدمات والأسعار</h2><button class="btn sm" id="add">+ خدمة</button></div><p class="sub">تُحمَّل هذه الخدمات والأسعار في شاشة الكاشير مباشرة. كل تغيير سعر يُسجَّل في سجل التدقيق.</p><div class="alist">' +
    sv.map(function (s) {
      var p = {}; pr.filter(function (x) { return x.service_id === s.id; }).forEach(function (x) { p[x.size_class] = x.price; });
      var line = s.kind === 'flat' ? 'سعر ثابت: ' + GL.fmt(p.flat) : 'صغيرة ' + GL.fmt(p.small) + ' · وسط ' + GL.fmt(p.medium) + ' · كبيرة ' + GL.fmt(p.large);
      return '<button class="arow" data-id="' + s.id + '"><div class="tx"><b>' + esc(s.name) + ' <span class="tag ' + (s.active ? '' : 'off') + '">' + (s.active ? 'نشطة' : 'متوقفة') + '</span></b><small>' + line + (s.loyalty_eligible ? ' · تدخل في الولاء' : '') + '</small></div></button>';
    }).join('') + '</div>';
  $('#add').onclick = function () { svcSheet(null, {}); };
  GL.$$('.arow').forEach(function (a) { a.onclick = function () { var s = sv.find(function (x) { return x.id === a.dataset.id; }), p = {}; pr.filter(function (x) { return x.service_id === s.id; }).forEach(function (x) { p[x.size_class] = x.price; }); svcSheet(s, p); }; });
}
function svcSheet(s, p) {
  var x = s || { name: '', kind: 'sized', image: 'header-car', loyalty_eligible: true, active: true, sort_order: 10 };
  GL.sheet(s ? 'تعديل خدمة' : 'خدمة جديدة', '<label>اسم الخدمة</label><input id="s-n" value="' + esc(x.name) + '" maxlength="60">' +
    '<div class="two"><div><label>نوع التسعير</label><select id="s-k"' + (s ? ' disabled' : '') + '>' + opts([['sized', 'حسب فئة السيارة'], ['flat', 'سعر ثابت']], x.kind) + '</select></div><div><label>الصورة</label><select id="s-i">' + opts(IMGS, x.image) + '</select></div></div>' +
    '<div id="s-pr"></div><div class="two"><div><label>الترتيب</label><input id="s-o" inputmode="numeric" dir="ltr" value="' + x.sort_order + '"></div><div><label>الحالة</label><select id="s-a">' + opts([['1', 'نشطة'], ['0', 'متوقفة']], x.active ? '1' : '0') + '</select></div></div>' +
    '<label class="chk"><input type="checkbox" id="s-l" ' + (x.loyalty_eligible ? 'checked' : '') + '> تُحتسب ضمن غسلات الولاء</label><p class="msg"></p><button class="btn block" id="s-ok">حفظ</button>', function (b, api) {
    function pricesUI() { var k = $('#s-k', b).value; $('#s-pr', b).innerHTML = k === 'flat' ? '<label>السعر (ريال)</label><input id="p-flat" inputmode="decimal" dir="ltr" value="' + (p.flat == null ? '' : p.flat) + '">' : '<div class="two" style="grid-template-columns:repeat(3,1fr)"><div><label>صغيرة</label><input id="p-small" inputmode="decimal" dir="ltr" value="' + (p.small == null ? '' : p.small) + '"></div><div><label>وسط</label><input id="p-medium" inputmode="decimal" dir="ltr" value="' + (p.medium == null ? '' : p.medium) + '"></div><div><label>كبيرة</label><input id="p-large" inputmode="decimal" dir="ltr" value="' + (p.large == null ? '' : p.large) + '"></div></div>'; }
    pricesUI(); $('#s-k', b).onchange = pricesUI;
    $('#s-ok', b).onclick = function () {
      var kind = $('#s-k', b).value, name = val(b, '#s-n'), keys = kind === 'flat' ? ['flat'] : ['small', 'medium', 'large'], rows = [], msg = $('.msg', b);
      if (name.length < 2) return msg.textContent = 'اكتب اسم الخدمة.';
      for (var i = 0; i < keys.length; i++) { var n = GL.toNum($('#p-' + keys[i], b).value); if (!(n >= 0)) return msg.textContent = 'أدخل كل الأسعار بشكل صحيح.'; rows.push({ size_class: keys[i], price: n }); }
      save(async function () {
        var rec = { name: name, kind: kind, image: $('#s-i', b).value, loyalty_eligible: $('#s-l', b).checked, active: $('#s-a', b).value === '1', sort_order: parseInt($('#s-o', b).value, 10) || 0 }, id = s && s.id;
        if (id) await GL.run(sb.from('services').update(rec).eq('id', id)); else id = (await GL.run(sb.from('services').insert(rec).select('id').single())).id;
        await GL.run(sb.from('service_prices').upsert(rows.map(function (r) { return { service_id: id, size_class: r.size_class, price: r.price }; }), { onConflict: 'service_id,size_class' }));
      }, api);
    };
  });
}

/* ---------- الموظفون ---------- */
async function vEmployees() {
  var r = await Promise.all([GL.run(sb.from('employees').select('*').order('created_at')), GL.run(sb.from('employee_compensation').select('*'))]);
  var em = r[0], comp = {}; r[1].forEach(function (c) { comp[c.employee_id] = c; });
  app.innerHTML = '<div class="row sb"><h2 class="h1">الموظفون</h2><button class="btn sm" id="add">+ موظف</button></div><p class="sub">بيانات الرواتب تظهر للمدير فقط ولا يقرؤها الكاشير في قاعدة البيانات.</p><div class="alist">' +
    (em.length ? em.map(function (e) { var c = comp[e.id] || {}; return '<button class="arow" data-id="' + e.id + '"><div class="tx"><b>' + esc(e.full_name) + ' <span class="tag ' + (e.active ? '' : 'off') + '">' + (e.active ? 'نشط' : 'متوقف') + '</span></b><small>' + esc([e.job_title, e.phone].filter(Boolean).join(' · ')) + '</small></div><span class="amt">' + (c.base_salary ? GL.fmt(c.base_salary) + ' ريال' : '') + '</span></button>'; }).join('') : '<div class="empty">لا يوجد موظفون بعد.</div>') + '</div>';
  $('#add').onclick = function () { empSheet(null, {}); };
  GL.$$('.arow').forEach(function (a) { a.onclick = function () { empSheet(em.find(function (x) { return x.id === a.dataset.id; }), comp[a.dataset.id] || {}); }; });
}
function empSheet(e, c) {
  var x = e || { full_name: '', phone: '', job_title: '', hired_at: '', active: true, notes: '' };
  GL.sheet(e ? 'تعديل موظف' : 'موظف جديد', '<label>الاسم الكامل</label><input id="e-n" value="' + esc(x.full_name) + '" maxlength="80">' +
    '<div class="two"><div><label>الجوال</label><input id="e-p" type="tel" dir="ltr" value="' + esc(x.phone || '') + '"></div><div><label>المسمى الوظيفي</label><input id="e-t" value="' + esc(x.job_title || '') + '"></div></div>' +
    '<div class="two"><div><label>الراتب الأساسي الشهري</label><input id="e-s" inputmode="decimal" dir="ltr" value="' + (c.base_salary || '') + '"></div><div><label>عمولة % من مبيعات الموظف</label><input id="e-c" inputmode="decimal" dir="ltr" value="' + (c.commission_rate || '') + '"></div></div>' +
    '<div class="two"><div><label>تاريخ التعيين</label><input id="e-h" type="date" value="' + esc(x.hired_at || '') + '"></div><div><label>الحالة</label><select id="e-a">' + opts([['1', 'نشط'], ['0', 'متوقف']], x.active ? '1' : '0') + '</select></div></div>' +
    '<label>ملاحظات</label><input id="e-no" value="' + esc(x.notes || '') + '"><p class="msg"></p><button class="btn block" id="e-ok">حفظ</button>' +
    (e ? '<div class="two" style="margin-top:10px"><button class="btn b" id="e-fin">الراتب والحركات المالية</button><button class="btn r" id="e-del">حذف</button></div>' : ''), function (b, api) {
    $('#e-ok', b).onclick = function () {
      var name = val(b, '#e-n'), sal = num(b, '#e-s'), cm = num(b, '#e-c'), msg = $('.msg', b);
      if (name.length < 2) return msg.textContent = 'اكتب اسم الموظف.';
      if (!(sal >= 0)) return msg.textContent = 'الراتب غير صحيح.';
      if (!(cm >= 0 && cm <= 100)) return msg.textContent = 'العمولة بين 0 و100.';
      save(async function () {
        var rec = { full_name: name, phone: val(b, '#e-p') || null, job_title: val(b, '#e-t') || null, hired_at: $('#e-h', b).value || null, active: $('#e-a', b).value === '1', notes: val(b, '#e-no') || null }, id = e && e.id;
        if (id) await GL.run(sb.from('employees').update(rec).eq('id', id)); else id = (await GL.run(sb.from('employees').insert(rec).select('id').single())).id;
        await GL.run(sb.from('employee_compensation').upsert({ employee_id: id, base_salary: sal, commission_rate: cm, updated_at: new Date().toISOString() }, { onConflict: 'employee_id' }));
      }, api);
    };
    if (e) {
      $('#e-del', b).onclick = async function () { if (await GL.confirm('حذف الموظف نهائياً مع سلفه وخصوماته؟ تبقى فواتيره السابقة بدون ربط.', 'حذف')) save(function () { return GL.run(sb.from('employees').delete().eq('id', e.id)); }, api, 'تم الحذف'); };
      $('#e-fin', b).onclick = function () { finSheet(e); };
    }
  });
}
function finSheet(e) {
  var month = GL.today().slice(0, 7);
  GL.sheet('الراتب — ' + e.full_name, '<div class="ctrl"><div><label>الشهر</label><input type="month" id="f-m" value="' + month + '"></div></div><div id="f-pay"></div>' +
    '<div class="panel noprint"><h3>إضافة حركة</h3><div class="two"><div><label>النوع</label><select id="f-k">' + opts([['advance', 'سلفة'], ['deduction', 'خصم'], ['commission', 'عمولة يدوية']], 'advance') + '</select></div><div><label>المبلغ</label><input id="f-a" inputmode="decimal" dir="ltr"></div></div><div class="two"><div><label>التاريخ</label><input id="f-d" type="date" value="' + GL.today() + '"></div><div><label>ملاحظة / سبب</label><input id="f-no"></div></div><p class="msg" id="f-msg"></p><button class="btn block" id="f-add">إضافة</button></div><div id="f-list"></div>', function (b) {
    var T = { advance: ['employee_advances', 'advance_date', 'note'], deduction: ['employee_deductions', 'deduction_date', 'reason'], commission: ['employee_commissions', 'commission_date', 'note'] }, NM = { advance: 'سلفة', deduction: 'خصم', commission: 'عمولة' };
    async function draw() {
      var rg = GL.monthRange($('#f-m', b).value);
      try {
        var p = await GL.run(sb.rpc('payroll_report', { p_from: rg[0], p_to: rg[1] })), row = p.rows.find(function (r) { return r.employee_id === e.id; }) || {};
        $('#f-pay', b).innerHTML = '<div class="panel"><h3>صافي الراتب (' + esc($('#f-m', b).value) + ')</h3><div class="tw"><table class="tbl"><tbody><tr><td>الراتب الأساسي (بالتناسب)</td><td class="n">' + GL.fmt(row.base_prorated) + '</td></tr><tr><td>عمولة تلقائية (' + GL.fmt(row.commission_rate) + '% من ' + GL.fmt(row.sales) + ' — ' + GL.fmt(row.cars) + ' سيارة)</td><td class="n">+ ' + GL.fmt(row.commission_auto) + '</td></tr><tr><td>عمولات يدوية</td><td class="n">+ ' + GL.fmt(row.commission_manual) + '</td></tr><tr><td>السلف</td><td class="n">- ' + GL.fmt(row.advances) + '</td></tr><tr><td>الخصومات</td><td class="n">- ' + GL.fmt(row.deductions) + '</td></tr></tbody><tfoot><tr><td>الصافي المستحق</td><td class="n">' + GL.fmt(row.net) + ' ريال</td></tr></tfoot></table></div></div>';
        var all = await Promise.all(Object.keys(T).map(function (k) { return GL.run(sb.from(T[k][0]).select('*').eq('employee_id', e.id).gte(T[k][1], rg[0]).lte(T[k][1], rg[1])); })), list = [];
        Object.keys(T).forEach(function (k, i) { all[i].forEach(function (r) { list.push({ k: k, r: r, d: r[T[k][1]] }); }); });
        list.sort(function (a, c) { return a.d < c.d ? 1 : -1; });
        $('#f-list', b).innerHTML = list.length ? '<div class="alist">' + list.map(function (i, n) { return '<div class="arow"><div class="tx"><b>' + NM[i.k] + ' — ' + GL.fmt(i.r.amount) + '</b><small>' + esc(i.d) + ' ' + esc(i.r[T[i.k][2]] || '') + '</small></div><button class="btn r sm" data-del="' + n + '">حذف</button></div>'; }).join('') + '</div>' : '<div class="empty">لا توجد حركات في هذا الشهر.</div>';
        GL.$$('[data-del]', b).forEach(function (x) { x.onclick = async function () { var i = list[+x.dataset.del]; try { await GL.run(sb.from(T[i.k][0]).delete().eq('id', i.r.id)); draw(); } catch (er) { GL.fail(er); } }; });
      } catch (er) { GL.fail(er); }
    }
    $('#f-m', b).onchange = draw;
    $('#f-add', b).onclick = async function () {
      var k = $('#f-k', b).value, a = GL.toNum($('#f-a', b).value), m = $('#f-msg', b), rec = { employee_id: e.id, amount: a };
      if (!(a > 0)) return m.textContent = 'اكتب مبلغاً صحيحاً.'; m.textContent = '';
      rec[T[k][1]] = $('#f-d', b).value || GL.today(); rec[T[k][2]] = val(b, '#f-no') || null;
      try { await GL.run(sb.from(T[k][0]).insert(rec)); $('#f-a', b).value = ''; $('#f-no', b).value = ''; draw(); GL.toast('تمت الإضافة'); } catch (er) { GL.fail(er); }
    };
    draw();
  });
}

/* ---------- المصروفات ---------- */
async function vExpenses() {
  var rg = GL.monthRange(exMonth), L = await GL.run(sb.from('expenses').select('*').gte('expense_date', rg[0]).lte('expense_date', rg[1]).order('expense_date', { ascending: false })), tot = L.reduce(function (a, x) { return a + Number(x.amount); }, 0);
  app.innerHTML = '<div class="row sb"><h2 class="h1">المصروفات</h2><button class="btn sm" id="add">+ مصروف</button></div><div class="ctrl"><div><label>الشهر</label><input type="month" id="m" value="' + exMonth + '"></div></div><div class="kpis"><div class="kpi"><small>عدد المصروفات</small><b>' + L.length + '</b></div><div class="kpi"><small>الإجمالي</small><b>' + GL.fmt(tot) + ' ريال</b></div></div><p class="note">لا تسجّل الرواتب هنا؛ تُحتسب تلقائياً من بيانات الموظفين في التقارير.</p><div class="alist">' +
    L.map(function (x) { return '<button class="arow" data-id="' + x.id + '"><div class="tx"><b>' + esc(x.category) + '</b><small>' + esc(x.expense_date) + (x.description ? ' · ' + esc(x.description) : '') + '</small></div><span class="amt">' + GL.fmt(x.amount) + '</span></button>'; }).join('') + '</div>' + (L.length ? '' : '<div class="empty">لا توجد مصروفات في هذا الشهر.</div>');
  $('#m').onchange = function (ev) { if (ev.target.value) { exMonth = ev.target.value; go(); } };
  $('#add').onclick = function () { expSheet(null); };
  GL.$$('.arow').forEach(function (a) { a.onclick = function () { expSheet(L.find(function (x) { return x.id === a.dataset.id; })); }; });
}
function expSheet(x) {
  var e = x || { expense_date: GL.today(), category: CATS[0], description: '', amount: '' };
  GL.sheet(x ? 'تعديل مصروف' : 'مصروف جديد', '<div class="two"><div><label>التاريخ</label><input type="date" id="x-d" value="' + esc(e.expense_date) + '"></div><div><label>التصنيف</label><select id="x-c">' + opts(CATS.map(function (c) { return [c, c]; }), e.category) + '</select></div></div><label>المبلغ</label><input id="x-a" inputmode="decimal" dir="ltr" value="' + esc(e.amount) + '"><label>الوصف</label><input id="x-ds" value="' + esc(e.description || '') + '"><p class="msg"></p><button class="btn block" id="x-ok">حفظ</button>' + (x ? '<button class="btn r block" id="x-del" style="margin-top:10px">حذف</button>' : ''), function (b, api) {
    $('#x-ok', b).onclick = function () {
      var a = GL.toNum($('#x-a', b).value), msg = $('.msg', b); if (!(a > 0)) return msg.textContent = 'اكتب مبلغاً صحيحاً.'; if (!$('#x-d', b).value) return msg.textContent = 'اختر التاريخ.';
      var rec = { expense_date: $('#x-d', b).value, category: $('#x-c', b).value, amount: a, description: val(b, '#x-ds') || null };
      save(function () { return GL.run(x ? sb.from('expenses').update(rec).eq('id', x.id) : sb.from('expenses').insert(rec)); }, api);
    };
    if (x) $('#x-del', b).onclick = async function () { if (await GL.confirm('حذف هذا المصروف؟', 'حذف')) save(function () { return GL.run(sb.from('expenses').delete().eq('id', x.id)); }, api, 'تم الحذف'); };
  });
}

/* ---------- المستخدمون ---------- */
async function vUsers() {
  var L = await GL.run(sb.from('profiles').select('*').order('created_at'));
  app.innerHTML = '<h2 class="h1">المستخدمون</h2><p class="sub">إنشاء حساب جديد يتم من Supabase ▸ Authentication ▸ Users (بريد + كلمة مرور). يظهر هنا تلقائياً بدور «كاشير» ويمكنك ترقيته. لا يمكنك تغيير دورك أو تعطيل حسابك بنفسك.</p><div class="alist">' +
    L.map(function (u) { var self = u.id === me.id; return '<button class="arow" data-id="' + u.id + '"><div class="tx"><b>' + esc(u.full_name || u.email) + (self ? ' (أنت)' : '') + ' <span class="tag ' + (u.active ? '' : 'off') + '">' + (u.active ? 'مفعّل' : 'معطّل') + '</span></b><small dir="ltr" style="text-align:start">' + esc(u.email) + ' · ' + GL.ROLE[u.role] + '</small></div></button>'; }).join('') + '</div>';
  GL.$$('.arow').forEach(function (a) { a.onclick = function () {
    var u = L.find(function (x) { return x.id === a.dataset.id; }), self = u.id === me.id;
    GL.sheet('المستخدم', '<label>الاسم</label><input id="u-n" value="' + esc(u.full_name || '') + '"><div class="two"><div><label>الدور</label><select id="u-r"' + (self ? ' disabled' : '') + '>' + opts([['cashier', 'كاشير'], ['manager', 'مدير']], u.role) + '</select></div><div><label>الحالة</label><select id="u-a"' + (self ? ' disabled' : '') + '>' + opts([['1', 'مفعّل'], ['0', 'معطّل']], u.active ? '1' : '0') + '</select></div></div><p class="msg"></p><button class="btn block" id="u-ok">حفظ</button>', function (b, api) {
      $('#u-ok', b).onclick = function () { var rec = { full_name: val(b, '#u-n') || null }; if (!self) { rec.role = $('#u-r', b).value; rec.active = $('#u-a', b).value === '1'; } save(function () { return GL.run(sb.from('profiles').update(rec).eq('id', u.id)); }, api); };
    });
  }; });
}

/* ---------- الإعدادات ---------- */
async function vSettings() {
  var cfg = {}; (await GL.run(sb.from('settings').select('*'))).forEach(function (x) { cfg[x.key] = x.value; });
  app.innerHTML = '<h2 class="h1">الإعدادات</h2><div class="panel"><label>اسم المغسلة</label><input id="c-n" value="' + esc(cfg.shop_name || '') + '"><label>رقم الهاتف (يظهر على الفاتورة)</label><input id="c-p" type="tel" dir="ltr" value="' + esc(cfg.shop_phone || '') + '"><div class="two"><div><label>عدد الغسلات المدفوعة قبل المجانية</label><input id="c-l" inputmode="numeric" dir="ltr" value="' + esc(cfg.loyalty_every || 4) + '"></div><div><label>الخدمات المخصصة</label><select id="c-c">' + opts([['cashier_with_reason', 'مسموحة للكاشير مع ذكر السبب'], ['manager_only', 'للمدير فقط'], ['disabled', 'معطّلة']], cfg.allow_custom_services || 'cashier_with_reason') + '</select></div></div><p class="note">الخصومات على الفاتورة للمدير فقط دائماً. الكاشير لا يستطيع تغيير أي سعر.</p><p class="msg" id="c-m"></p><button class="btn block" id="c-ok">حفظ الإعدادات</button></div>';
  $('#c-ok').onclick = function () {
    var l = parseInt($('#c-l').value, 10); if (!(l >= 1 && l <= 50)) return $('#c-m').textContent = 'عدد الغسلات بين 1 و50.';
    var rows = [['shop_name', val(document, '#c-n')], ['shop_phone', val(document, '#c-p')], ['loyalty_every', l], ['allow_custom_services', $('#c-c').value], ['currency', cfg.currency || 'ريال']].map(function (r) { return { key: r[0], value: r[1], updated_by: me.id, updated_at: new Date().toISOString() }; });
    save(function () { return GL.run(sb.from('settings').upsert(rows, { onConflict: 'key' })); }, null);
  };
}

/* ---------- سجل التدقيق ---------- */
var AUD = { price_change: 'تغيير سعر', discount: 'خصم', custom_service: 'خدمة مخصصة', invoice_cancel: 'إلغاء فاتورة', loyalty_reward: 'غسلة مجانية', setting_change: 'تغيير إعداد', profile_change: 'تغيير مستخدم' };
async function vAudit() {
  var L = await GL.run(sb.from('audit_log').select('*').order('at', { ascending: false }).limit(150));
  app.innerHTML = '<h2 class="h1">سجل التدقيق</h2><p class="sub">آخر 150 عملية مالية وتغيير أسعار/إعدادات.</p><div class="panel"><div class="tw"><table class="tbl"><thead><tr><th>الوقت</th><th>العملية</th><th>المنفّذ</th><th>التفاصيل</th></tr></thead><tbody>' +
    L.map(function (a) { return '<tr><td>' + esc(GL.dt(a.at)) + '</td><td>' + esc(AUD[a.action] || a.action) + '</td><td dir="ltr">' + esc(a.actor_email || '') + '</td><td dir="ltr" style="font-size:12px;max-width:260px;overflow-wrap:anywhere">' + esc(JSON.stringify(a.details || {})) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
}
var V = { services: vServices, employees: vEmployees, expenses: vExpenses, users: vUsers, settings: vSettings, audit: vAudit };
go();
})();
