(async function () {
'use strict';
var $ = GL.$, esc = GL.esc;
var boot = await GL.boot({ manager: true }); var sb = boot.sb, me = boot.profile; if (!sb) return;
$('#who').textContent = (me.full_name || me.email) + ' — ' + GL.ROLE[me.role];
$('#out').onclick = GL.logout;
var app = $('#app'), t = GL.today(), st = { mode: 'daily', day: t, month: t.slice(0, 7), from: t.slice(0, 8) + '01', to: t }, last = null;
function range() { if (st.mode === 'daily') return [st.day, st.day]; if (st.mode === 'monthly') return GL.monthRange(st.month); return [st.from, st.to]; }
var kpi = function (l, v, c) { return '<div class="kpi ' + (c || '') + '"><small>' + l + '</small><b>' + v + '</b></div>'; };
var money = function (n) { return GL.fmt(n) + ' ريال'; };
function shell() {
  app.innerHTML = '<h2 class="h1">التقارير</h2><div class="chips noprint" id="modes">' + [['daily', 'يومي'], ['monthly', 'شهري'], ['custom', 'فترة مخصصة']].map(function (m) { return '<button class="chip" data-m="' + m[0] + '" aria-pressed="' + (st.mode === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>' +
    '<div class="ctrl noprint" id="ctrl" style="margin-top:8px">' + (st.mode === 'daily' ? '<div><label>اليوم</label><input type="date" id="d" value="' + st.day + '"></div>' : st.mode === 'monthly' ? '<div><label>الشهر</label><input type="month" id="mo" value="' + st.month + '"></div>' : '<div><label>من</label><input type="date" id="f" value="' + st.from + '"></div><div><label>إلى</label><input type="date" id="to" value="' + st.to + '"></div>') + '<div style="flex:0 0 auto"><button class="btn" id="go">عرض</button></div></div><div id="out2"></div>';
  $('#modes').onclick = function (e) { var b = e.target.closest('[data-m]'); if (b) { st.mode = b.dataset.m; shell(); load(); } };
  $('#go').onclick = function () { var d = $('#d'), m = $('#mo'), f = $('#f'), x = $('#to'); if (d) st.day = d.value; if (m) st.month = m.value; if (f) { st.from = f.value; st.to = x.value; } load(); };
}
async function load() {
  var r = range(), box = $('#out2'); if (!r[0] || !r[1] || r[1] < r[0]) { box.innerHTML = '<div class="empty">اختر فترة صحيحة.</div>'; return; }
  box.innerHTML = '<div class="boot"><div class="spin"></div></div>';
  try { last = await GL.run(sb.rpc('report_summary', { p_from: r[0], p_to: r[1] })); draw(last); } catch (e) { GL.fail(e); box.innerHTML = '<div class="empty"><b>تعذر تحميل التقرير</b></div>'; }
}
function table(head, rows, foot) { return rows.length ? '<div class="tw"><table class="tbl"><thead><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="n"' : '') + '>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i ? ' class="n"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>' + (foot ? '<tfoot><tr>' + foot.map(function (c, i) { return '<td' + (i ? ' class="n"' : '') + '>' + c + '</td>'; }).join('') + '</tr></tfoot>' : '') + '</table></div>' : '<p class="sub">لا توجد بيانات.</p>'; }
function draw(d) {
  var T = d.totals, p = d.payroll, max = Math.max.apply(null, [1].concat(d.by_day.map(function (x) { return Number(x.sales) || 0; })));
  $('#out2').innerHTML =
    '<p class="sub">الفترة: ' + esc(d.from) + ' إلى ' + esc(d.to) + '</p><div class="kpis">' + kpi('المبيعات المدفوعة', money(T.sales_paid)) + kpi('عدد السيارات', GL.fmt(T.cars) + ' (مدفوعة ' + GL.fmt(T.cars_paid) + ')') + kpi('غير مدفوعة', money(T.unpaid)) + kpi('المصروفات', money(T.expenses)) + kpi('تكلفة الموظفين', money(T.staff_cost)) + kpi('صافي الربح', money(T.net_profit), Number(T.net_profit) < 0 ? 'neg' : 'g') + '</div>' +
    '<p class="note">صافي الربح = المبيعات المدفوعة − المصروفات − تكلفة الموظفين (الأساسي بالتناسب + العمولات − الخصومات). السلف لا تُحتسب تكلفة إضافية. يعتمد الرقم على المصروفات والرواتب المسجّلة في النظام فقط. المبيعات ليست أرباحاً. غسلات مجانية: ' + GL.fmt(T.free_washes) + ' · خصومات: ' + money(T.discounts) + ' · فواتير ملغاة: ' + GL.fmt(T.cancelled) + '</p>' +
    (d.by_day.length > 1 ? '<div class="panel"><h3>المبيعات اليومية</h3><div class="bars">' + d.by_day.map(function (x) { return '<div class="b" title="' + esc(x.date) + '"><em>' + GL.fmt(x.sales) + '</em><i style="height:' + Math.max(2, (Number(x.sales) || 0) / max * 100) + '%"></i><span>' + esc(String(x.date).slice(8)) + '</span></div>'; }).join('') + '</div></div>' : '') +
    '<div class="panel"><h3>الإيرادات حسب الخدمة</h3>' + table(['الخدمة', 'العدد', 'المبلغ'], d.by_service.map(function (x) { return [esc(x.name), GL.fmt(x.qty), GL.fmt(x.amount)]; })) + '<p class="note">المبالغ قبل الخصم على مستوى الفاتورة.</p></div>' +
    '<div class="panel"><h3>الدفع</h3>' + table(['الطريقة', 'المبلغ'], d.by_payment.map(function (x) { return [GL.PAY[x.method] || x.method, GL.fmt(x.amount)]; })) + '</div>' +
    '<div class="panel"><h3>إنتاجية الموظفين</h3>' + table(['الموظف', 'السيارات', 'المبيعات'], d.by_employee.map(function (x) { return [esc(x.name), GL.fmt(x.cars), GL.fmt(x.sales)]; })) + '</div>' +
    '<div class="panel"><h3>الرواتب (' + GL.fmt(p.fraction) + ' شهر)</h3>' + table(['الموظف', 'أساسي', 'عمولة', 'سلف', 'خصم', 'الصافي'], p.rows.map(function (x) { return [esc(x.employee_name), GL.fmt(x.base_prorated), GL.fmt(Number(x.commission_auto) + Number(x.commission_manual)), GL.fmt(x.advances), GL.fmt(x.deductions), '<b>' + GL.fmt(x.net) + '</b>']; })) + '</div>' +
    '<div class="panel"><h3>المصروفات حسب التصنيف</h3>' + table(['التصنيف', 'المبلغ'], d.expenses_by_category.map(function (x) { return [esc(x.category), GL.fmt(x.amount)]; })) + '</div>' +
    '<div class="row noprint"><button class="btn b" id="csv">تصدير CSV</button><button class="btn ghost" id="prn">طباعة</button></div>';
  $('#csv').onclick = exportCsv; $('#prn').onclick = function () { window.print(); };
}
function exportCsv() {
  var d = last, T = d.totals, rows = [['تقرير مغسلة الخط الأخضر', d.from, d.to], [], ['المؤشر', 'القيمة'], ['المبيعات المدفوعة', T.sales_paid], ['غير مدفوعة', T.unpaid], ['عدد السيارات', T.cars], ['المصروفات', T.expenses], ['تكلفة الموظفين', T.staff_cost], ['صافي الربح (المبيعات − المصروفات − تكلفة الموظفين)', T.net_profit], [], ['اليوم', 'السيارات', 'المبيعات']];
  d.by_day.forEach(function (x) { rows.push([x.date, x.cars, x.sales]); });
  rows.push([], ['الخدمة', 'العدد', 'المبلغ']); d.by_service.forEach(function (x) { rows.push([x.name, x.qty, x.amount]); });
  rows.push([], ['الموظف', 'السيارات', 'المبيعات']); d.by_employee.forEach(function (x) { rows.push([x.name, x.cars, x.sales]); });
  rows.push([], ['الموظف', 'أساسي', 'عمولة تلقائية', 'عمولة يدوية', 'سلف', 'خصومات', 'الصافي']); d.payroll.rows.forEach(function (x) { rows.push([x.employee_name, x.base_prorated, x.commission_auto, x.commission_manual, x.advances, x.deductions, x.net]); });
  rows.push([], ['التصنيف', 'المصروف']); d.expenses_by_category.forEach(function (x) { rows.push([x.category, x.amount]); });
  GL.csv('تقرير-' + d.from + '-' + d.to + '.csv', rows);
}
shell(); load();
})();
