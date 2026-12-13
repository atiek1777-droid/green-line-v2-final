(async function () {
'use strict';
var $ = GL.$, esc = GL.esc;
var boot = await GL.boot(); var sb = boot.sb, me = boot.profile; if (!sb) return;
var isMgr = me.role === 'manager';
var S = { svcs: [], prices: {}, emps: [], cfg: {}, plate: '', type: '', size: '', phone: '', emp: '', pay: 'cash', status: 'paid', discount: 0, dreason: '', reward: false, notes: '', cart: [], custom: [], veh: null, rid: GL.uuid(), sending: false };

/* ---------- تحميل البيانات من Supabase ---------- */
async function load() {
  try {
    var r = await Promise.all([
      GL.run(sb.from('services').select('*').eq('active', true).order('sort_order')),
      GL.run(sb.from('service_prices').select('*')),
      GL.run(sb.from('employees').select('id,full_name').eq('active', true).order('full_name')),
      GL.run(sb.from('settings').select('*'))
    ]);
    S.svcs = r[0]; S.emps = r[2];
    r[1].forEach(function (p) { (S.prices[p.service_id] = S.prices[p.service_id] || {})[p.size_class] = Number(p.price); });
    r[3].forEach(function (x) { S.cfg[x.key] = x.value; });
  } catch (e) { GL.fail(e); $('#grid').innerHTML = '<div class="empty"><b>تعذر تحميل الخدمات</b><br>تأكد من تشغيل sql/schema.sql وصحة المفاتيح.</div>'; return false; }
  return true;
}
var every = function () { return Number(S.cfg.loyalty_every) || 4; };
var policy = function () { return S.cfg.allow_custom_services || 'cashier_with_reason'; };
var priceOf = function (sv, size) { var p = S.prices[sv.id] || {}; return sv.kind === 'flat' ? p.flat : p[size]; };

/* ---------- الحسابات ---------- */
function calc() {
  var items = S.cart.map(function (id) {
    var sv = S.svcs.find(function (x) { return x.id === id; }); if (!sv) return null;
    return { name: sv.name, price: Number(priceOf(sv, S.size)) || 0, sv: sv, free: false };
  }).filter(Boolean);
  S.custom.forEach(function (c, i) { items.push({ name: c.name, price: c.price, custom: true, idx: i, free: false }); });
  if (S.reward) { var f = items.find(function (i) { return i.sv && i.sv.loyalty_eligible; }); if (f) { f.free = true; f.orig = f.price; f.price = 0; } }
  var sub = items.reduce(function (a, i) { return a + i.price; }, 0);
  var disc = Math.min(Number(S.discount) || 0, sub);
  return { items: items, sub: sub, disc: disc, total: sub - disc };
}
function refresh() { $('#total').textContent = GL.fmt2(calc().total); renderGrid(); }

/* ---------- الشبكة ---------- */
function renderGrid() {
  var g = $('#grid'); g.classList.toggle('l5', S.svcs.length === 5);
  if (!S.svcs.length) { g.innerHTML = '<div class="empty">لا توجد خدمات. أضفها من الإعدادات.</div>'; return; }
  g.innerHTML = S.svcs.map(function (sv, i) {
    var sel = S.cart.indexOf(sv.id) >= 0, p = S.prices[sv.id] || {}, img = sv.image ? 'assets/img/' + sv.image + '.jpg' : 'assets/img/header-car.jpg', cells;
    if (sv.kind === 'flat') cells = '<div class="flat"><b>' + GL.fmt(p.flat) + ' ريال</b><span>حسب حالة السيارة</span></div>';
    else cells = '<div class="pr">' + ['large', 'medium', 'small'].map(function (k) { return '<button class="pc" data-sv="' + sv.id + '" data-size="' + k + '" aria-pressed="' + (S.size === k) + '"><small>' + GL.SIZE[k] + '</small><b>' + GL.fmt(p[k]) + '</b><small>ريال</small></button>'; }).join('') + '</div>';
    return '<article class="svc ' + (i % 2 ? 'or' : '') + (sel ? ' sel' : '') + '" data-sv="' + sv.id + '"><div class="ok"><svg class="ic"><use href="#i-check"/></svg></div><div class="tt" data-tog="' + sv.id + '">' + esc(sv.name) + '</div><div class="ph" data-tog="' + sv.id + '" style="background-image:url(' + img + ')"></div>' + cells + '</article>';
  }).join('');
}
function setSize(s) { S.size = s; GL.$$('#sizes .sz').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.s === s); }); }
function toggle(id, size) {
  var sv = S.svcs.find(function (x) { return x.id === id; }); if (!sv) return;
  if (sv.kind === 'sized') {
    if (size) setSize(size);
    if (!S.size) { GL.toast('اختر فئة السيارة أولاً (صغيرة / وسط / كبيرة)'); return; }
  }
  var i = S.cart.indexOf(id);
  if (i >= 0 && !size) S.cart.splice(i, 1); else if (i < 0) S.cart.push(id);
  refresh();
}
$('#grid').addEventListener('click', function (e) {
  var c = e.target.closest('.pc'); if (c) return toggle(c.dataset.sv, c.dataset.size);
  var t = e.target.closest('[data-tog]'); if (t) toggle(t.dataset.tog);
});
$('#sizes').addEventListener('click', function (e) { var b = e.target.closest('.sz'); if (b) { setSize(b.dataset.s); refresh(); } });

/* ---------- شريط السيارة + الولاء ---------- */
var lookT;
$('#plate').addEventListener('input', function (e) { S.plate = e.target.value; clearTimeout(lookT); lookT = setTimeout(lookup, 400); });
$('#ctype').addEventListener('input', function (e) { S.type = e.target.value; });
async function lookup() {
  var p = GL.normPlate(S.plate); S.veh = null; S.reward = false;
  if (p.length < 2) return showLoy();
  try {
    var r = await sb.from('vehicles').select('*').eq('plate', p).maybeSingle();
    if (!r.error && r.data) { S.veh = r.data; if (!S.size && r.data.size_class) { setSize(r.data.size_class); refresh(); } if (!S.type && r.data.car_type) { S.type = r.data.car_type; $('#ctype').value = S.type; } if (!S.phone && r.data.phone) S.phone = r.data.phone; }
  } catch (e) { /* البحث اختياري */ }
  showLoy();
}
function showLoy() {
  var el = $('#loy'), v = S.veh; if (!v) { el.hidden = true; return; }
  var ok = v.loyalty_progress >= every(); el.hidden = false; el.className = 'loy' + (ok ? ' win' : '');
  el.textContent = ok ? '🎁 الغسلة القادمة مجانية لهذه السيارة (فعّل المكافأة عند الفاتورة)' : 'غسلات مدفوعة: ' + v.loyalty_progress + ' من ' + every() + ' — الغسلة الخامسة مجانية';
}
function resetAll() {
  S.plate = S.type = S.size = S.phone = S.emp = S.dreason = S.notes = ''; S.pay = 'cash'; S.status = 'paid'; S.discount = 0; S.reward = false; S.cart = []; S.custom = []; S.veh = null; S.rid = GL.uuid();
  $('#plate').value = ''; $('#ctype').value = ''; setSize(''); showLoy(); refresh();
}

/* ---------- الفاتورة (Checkout) ---------- */
function openCheckout() {
  if (!S.cart.length && !S.custom.length) { GL.toast('اختر خدمة واحدة على الأقل'); return; }
  GL.sheet('مراجعة الفاتورة', '', function (b, api) { S.ck = api; drawCk(b); });
}
function drawCk(b) {
  var c = calc(), canReward = S.veh && S.veh.loyalty_progress >= every();
  var customOk = policy() === 'cashier_with_reason' || (policy() === 'manager_only' && isMgr);
  b.innerHTML =
    '<div class="two"><div><label>رقم اللوحة *</label><input id="k-plate" value="' + esc(S.plate) + '" maxlength="20" autocomplete="off"></div><div><label>نوع السيارة</label><input id="k-type" value="' + esc(S.type) + '" maxlength="40"></div></div>' +
    '<label>فئة السيارة *</label><div class="chips" id="k-size">' + ['small', 'medium', 'large'].map(function (k) { return '<button class="chip" data-v="' + k + '" aria-pressed="' + (S.size === k) + '">' + GL.SIZE[k] + '</button>'; }).join('') + '</div>' +
    '<div class="two"><div><label>الجوال (اختياري)</label><input id="k-phone" type="tel" dir="ltr" inputmode="tel" value="' + esc(S.phone) + '" maxlength="20"></div><div><label>الموظف المنفّذ</label><select id="k-emp"><option value="">— بدون —</option>' + S.emps.map(function (e) { return '<option value="' + e.id + '"' + (S.emp === e.id ? ' selected' : '') + '>' + esc(e.full_name) + '</option>'; }).join('') + '</select></div></div>' +
    (canReward ? '<label style="display:flex;gap:10px;align-items:center;background:#fff0d6;padding:10px;border-radius:12px"><input type="checkbox" id="k-rw" style="width:26px;min-height:26px" ' + (S.reward ? 'checked' : '') + '> استخدام الغسلة المجانية (الخامسة)</label>' : '') +
    '<label>الخدمات</label><div class="cart">' + c.items.map(function (i, n) { return '<div class="li"><div><b>' + esc(i.name) + (i.custom ? ' <span class="tag warn">مخصصة</span>' : '') + (i.free ? ' <span class="tag">مجانية</span>' : '') + '</b></div><span class="pr">' + GL.fmt2(i.price) + '</span><button class="rm" data-rm="' + n + '" aria-label="حذف"><svg class="ic"><use href="#i-x"/></svg></button></div>'; }).join('') + '</div>' +
    (customOk ? '<button class="btn ghost sm" id="k-cust" style="margin-top:8px">+ خدمة مخصصة</button>' : '') +
    (isMgr ? '<div class="two"><div><label>خصم (مدير فقط)</label><input id="k-disc" inputmode="decimal" dir="ltr" value="' + (S.discount || '') + '"></div><div><label>سبب الخصم</label><input id="k-dr" value="' + esc(S.dreason) + '"></div></div>' : '') +
    '<label>طريقة الدفع</label><div class="chips" id="k-pay">' + Object.keys(GL.PAY).map(function (k) { return '<button class="chip" data-v="' + k + '" aria-pressed="' + (S.pay === k) + '">' + GL.PAY[k] + '</button>'; }).join('') + '</div>' +
    '<label>حالة الدفع</label><div class="chips" id="k-st"><button class="chip" data-v="paid" aria-pressed="' + (S.status === 'paid') + '">مدفوعة</button><button class="chip" data-v="unpaid" aria-pressed="' + (S.status === 'unpaid') + '">غير مدفوعة</button></div>' +
    '<label>ملاحظات</label><input id="k-notes" value="' + esc(S.notes) + '" maxlength="300">' +
    '<div class="sum" id="k-sum"></div><p class="msg" id="k-msg" role="alert"></p><button class="btn block" id="k-go"><svg class="ic"><use href="#i-print"/></svg>إصدار الفاتورة وطباعتها</button>';
  sum(b);
  var bindIn = function (id, key, fn) { var el = $(id, b); if (el) el.addEventListener('input', function () { S[key] = el.value; if (fn) fn(); }); };
  bindIn('#k-plate', 'plate', function () { $('#plate').value = S.plate; clearTimeout(lookT); lookT = setTimeout(lookup, 400); });
  bindIn('#k-type', 'type', function () { $('#ctype').value = S.type; });
  bindIn('#k-phone', 'phone'); bindIn('#k-notes', 'notes'); bindIn('#k-dr', 'dreason');
  var emp = $('#k-emp', b); emp.onchange = function () { S.emp = emp.value; };
  var d = $('#k-disc', b); if (d) d.addEventListener('input', function () { var n = GL.toNum(d.value); S.discount = isNaN(n) ? 0 : n; sum(b); refresh(); });
  var rw = $('#k-rw', b); if (rw) rw.onchange = function () { S.reward = rw.checked; refresh(); drawCk(b); };
  GL.$$('#k-size .chip', b).forEach(function (x) { x.onclick = function () { setSize(x.dataset.v); refresh(); drawCk(b); }; });
  GL.$$('#k-pay .chip', b).forEach(function (x) { x.onclick = function () { S.pay = x.dataset.v; GL.$$('#k-pay .chip', b).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); }; });
  GL.$$('#k-st .chip', b).forEach(function (x) { x.onclick = function () { S.status = x.dataset.v; GL.$$('#k-st .chip', b).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); }; });
  GL.$$('[data-rm]', b).forEach(function (x) { x.onclick = function () { var it = calc().items[+x.dataset.rm]; if (it.custom) S.custom.splice(it.idx, 1); else S.cart.splice(S.cart.indexOf(it.sv.id), 1); refresh(); if (!S.cart.length && !S.custom.length) S.ck.close(); else drawCk(b); }; });
  var cu = $('#k-cust', b); if (cu) cu.onclick = function () { customSheet(function () { refresh(); drawCk(b); }); };
  $('#k-go', b).onclick = function () { issue(b); };
}
function sum(b) {
  var c = calc();
  $('#k-sum', b).innerHTML = '<div><span>المجموع</span><span>' + GL.fmt2(c.sub) + ' ريال</span></div>' + (c.disc ? '<div><span>الخصم</span><span>- ' + GL.fmt2(c.disc) + ' ريال</span></div>' : '') + '<div class="t"><span>الإجمالي</span><span>' + GL.fmt2(c.total) + ' ريال</span></div>';
}
function customSheet(done) {
  GL.sheet('خدمة مخصصة', '<label>اسم الخدمة</label><input id="c-n" maxlength="80"><label>السعر</label><input id="c-p" inputmode="decimal" dir="ltr"><label>سبب الإضافة (مطلوب)</label><input id="c-r" maxlength="200"><p class="msg" id="c-m"></p><button class="btn block" id="c-ok">إضافة</button>', function (b, a) {
    $('#c-ok', b).onclick = function () {
      var n = $('#c-n', b).value.trim(), p = GL.toNum($('#c-p', b).value), r = $('#c-r', b).value.trim();
      if (!n) return $('#c-m', b).textContent = 'اكتب اسم الخدمة.';
      if (!(p > 0)) return $('#c-m', b).textContent = 'اكتب سعراً صحيحاً.';
      if (r.length < 3) return $('#c-m', b).textContent = 'اكتب سبب الإضافة.';
      S.custom.push({ name: n, price: p, reason: r }); a.close(); done();
    };
  });
}
async function issue(b) {
  var msg = $('#k-msg', b), btn = $('#k-go', b); msg.textContent = '';
  if (S.sending) return;
  if (!GL.normPlate(S.plate)) return msg.textContent = 'اكتب رقم اللوحة.';
  if (!S.size) return msg.textContent = 'اختر فئة السيارة.';
  if (S.discount > 0 && String(S.dreason).trim().length < 3) return msg.textContent = 'اكتب سبب الخصم.';
  var items = S.cart.map(function (id) { return { service_id: id }; }).concat(S.custom.map(function (c) { return { custom_name: c.name, custom_price: c.price, custom_reason: c.reason }; }));
  S.sending = true; btn.disabled = true; btn.textContent = 'جارٍ إصدار الفاتورة…';
  try {
    var data = await GL.run(sb.rpc('issue_invoice', {
      p_request_id: S.rid, p_plate: S.plate, p_car_type: S.type || null, p_size_class: S.size, p_phone: S.phone || null,
      p_employee_id: S.emp || null, p_payment_method: S.pay, p_payment_status: S.status, p_items: items,
      p_discount_amount: S.discount || 0, p_discount_reason: S.dreason || null, p_use_reward: !!S.reward, p_notes: S.notes || null
    }));
    S.ck.close(); resetAll(); showReceipt(data, true);
    GL.toast(data.duplicate ? 'الفاتورة صادرة مسبقاً (لم تتكرر)' : 'تم إصدار الفاتورة');
  } catch (e) { msg.textContent = (e && e.message) || 'تعذر إصدار الفاتورة'; GL.fail(e); btn.disabled = false; btn.innerHTML = '<svg class="ic"><use href="#i-print"/></svg>إعادة المحاولة'; }
  finally { S.sending = false; }
}

/* ---------- الإيصال والباركود ---------- */
function receiptHTML(d) {
  var i = d.invoice, items = d.items || [], shop = S.cfg.shop_name || 'مغسلة الخط الأخضر', ph = S.cfg.shop_phone || '0558544362';
  var st = i.payment_status === 'paid' ? 'مدفوعة' : i.payment_status === 'unpaid' ? 'غير مدفوعة' : 'ملغاة';
  return '<div class="rc"><h1>' + esc(shop) + '</h1><div>هاتف: <bdi dir="ltr">' + esc(ph) + '</bdi></div><hr>' +
    '<div class="row"><span>فاتورة رقم</span><b>' + i.invoice_no + '</b></div><div class="row"><span>التاريخ</span><span>' + esc(GL.dt(i.created_at)) + '</span></div>' +
    '<div class="row"><span>اللوحة</span><b dir="ltr">' + esc(i.plate) + '</b></div>' + (i.car_type ? '<div class="row"><span>السيارة</span><span>' + esc(i.car_type) + '</span></div>' : '') +
    '<div class="row"><span>الفئة</span><span>' + GL.SIZE[i.size_class] + '</span></div>' + (i.employee_name ? '<div class="row"><span>الموظف</span><span>' + esc(i.employee_name) + '</span></div>' : '') +
    (i.created_by_name ? '<div class="row"><span>الكاشير</span><span>' + esc(i.created_by_name) + '</span></div>' : '') + '<hr><table>' +
    items.map(function (t) { return '<tr><td>' + esc(t.service_name) + (t.is_free_reward ? ' (مجانية)' : '') + '</td><td>' + GL.fmt2(t.unit_price) + '</td></tr>'; }).join('') + '</table><hr>' +
    (Number(i.discount_amount) ? '<div class="row"><span>الخصم</span><span dir="ltr">- ' + GL.fmt2(i.discount_amount) + '</span></div>' : '') +
    '<div class="row big"><span>الإجمالي</span><span dir="ltr">' + GL.fmt2(i.total) + ' ريال</span></div>' +
    '<div class="row"><span>الدفع</span><span>' + GL.PAY[i.payment_method] + ' — ' + st + '</span></div>' +
    (d.loyalty ? '<div class="row"><span>غسلاتك المدفوعة</span><span>' + d.loyalty.progress + ' / ' + d.loyalty.every + '</span></div>' : '') +
    '<svg class="bc" data-no="' + i.invoice_no + '"></svg><div>شكراً لزيارتكم</div></div>';
}
function drawBarcodes(root) { GL.$$('svg.bc', root).forEach(function (s) { window.renderBarcode(s, s.dataset.no); }); }
function showReceipt(d, autoPrint) {
  var i = d.invoice, html = receiptHTML(d);
  var rc = $('#receipt'); rc.innerHTML = html; drawBarcodes(rc);
  var actions = '<div class="two" style="margin-top:12px"><button class="btn" id="r-print"><svg class="ic"><use href="#i-print"/></svg>طباعة</button><button class="btn ghost" id="r-close">إغلاق</button></div>';
  if (i.payment_status === 'unpaid') actions += '<div class="panel"><h3>تسجيل الدفع</h3><div class="chips" id="r-pay">' + Object.keys(GL.PAY).map(function (k, n) { return '<button class="chip" data-v="' + k + '" aria-pressed="' + (n === 0) + '">' + GL.PAY[k] + '</button>'; }).join('') + '</div><button class="btn block" id="r-paid" style="margin-top:10px">تم الدفع</button></div>';
  if (isMgr && i.payment_status !== 'cancelled') actions += '<button class="btn r block" id="r-cancel" style="margin-top:8px">إلغاء الفاتورة</button>';
  GL.sheet('فاتورة #' + i.invoice_no, '<div style="border:1px dashed #bbb;border-radius:12px;padding:10px;max-width:340px;margin:auto">' + html + '</div>' + actions, function (b, api) {
    drawBarcodes(b);
    $('#r-print', b).onclick = function () { rc.innerHTML = html; drawBarcodes(rc); window.print(); };
    $('#r-close', b).onclick = api.close;
    var pm = 'cash'; GL.$$('#r-pay .chip', b).forEach(function (x) { x.onclick = function () { pm = x.dataset.v; GL.$$('#r-pay .chip', b).forEach(function (y) { y.setAttribute('aria-pressed', y === x); }); }; });
    var pb = $('#r-paid', b); if (pb) pb.onclick = async function () { pb.disabled = true; try { var n = await GL.run(sb.rpc('mark_invoice_paid', { p_invoice_id: i.id, p_payment_method: pm })); api.close(); showReceipt(n); GL.toast('تم تسجيل الدفع'); } catch (e) { GL.fail(e); pb.disabled = false; } };
    var cb = $('#r-cancel', b); if (cb) cb.onclick = async function () { var why = await GL.ask('إلغاء الفاتورة #' + i.invoice_no, 'سبب الإلغاء'); if (!why) return; try { var n = await GL.run(sb.rpc('cancel_invoice', { p_invoice_id: i.id, p_reason: why })); api.close(); showReceipt(n); GL.toast('تم إلغاء الفاتورة'); } catch (e) { GL.fail(e); } };
  });
  if (autoPrint) setTimeout(function () { try { window.print(); } catch (e) {} }, 350);
}

/* ---------- البحث وسجل العمليات ---------- */
var STT = { paid: '<span class="tag">مدفوعة</span>', unpaid: '<span class="tag warn">غير مدفوعة</span>', cancelled: '<span class="tag bad">ملغاة</span>' };
function invRow(r) { return '<button class="resrow" data-inv="' + r.id + '"><div><b>#' + r.invoice_no + ' — <bdi dir="ltr">' + esc(r.plate) + '</bdi></b><small>' + esc(GL.dt(r.created_at)) + (r.employee_name ? ' · ' + esc(r.employee_name) : '') + '</small></div><b dir="ltr">' + GL.fmt2(r.total) + '</b>' + STT[r.payment_status] + '</button>'; }
function bindInv(b, rows) { GL.$$('[data-inv]', b).forEach(function (x) { x.onclick = function () { var r = rows.find(function (y) { return y.id === x.dataset.inv; }); var items = (r.invoice_items || []).slice().sort(function (a, c) { return a.sort - c.sort; }); showReceipt({ invoice: r, items: items }); }; }); }
function searchSheet() {
  GL.sheet('بحث', '<input id="q" placeholder="رقم اللوحة أو الجوال أو رقم الفاتورة" autocomplete="off"><div id="res"></div>', function (b, api) {
    var t, inp = $('#q', b); inp.focus();
    inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(go, 350); });
    async function go() {
      var raw = inp.value.trim().replace(/[,()%*]/g, ''), res = $('#res', b); if (raw.length < 2) { res.innerHTML = ''; return; }
      var plate = GL.normPlate(raw); res.innerHTML = '<div class="boot" style="min-height:90px"><div class="spin"></div></div>';
      try {
        var v = await GL.run(sb.from('vehicles').select('*').or('plate.ilike.%' + plate + '%,phone.ilike.%' + raw + '%').limit(15));
        var iq = sb.from('invoices').select('*, invoice_items(*)').order('created_at', { ascending: false }).limit(20);
        iq = /^\d+$/.test(raw) ? iq.or('invoice_no.eq.' + raw + ',plate.ilike.%' + plate + '%,phone.ilike.%' + raw + '%') : iq.or('plate.ilike.%' + plate + '%,phone.ilike.%' + raw + '%');
        var inv = await GL.run(iq);
        res.innerHTML = (v.length ? '<h3 style="margin:12px 0 0">السيارات</h3>' + v.map(function (x) { return '<button class="resrow" data-veh="' + x.id + '"><div><b dir="ltr">' + esc(x.plate) + '</b><small>' + esc(x.car_type || '') + ' ' + esc(x.phone || '') + '</small></div><span class="tag ' + (x.loyalty_progress >= every() ? 'warn' : '') + '">' + (x.loyalty_progress >= every() ? 'غسلة مجانية' : x.loyalty_progress + '/' + every()) + '</span></button>'; }).join('') : '') +
          (inv.length ? '<h3 style="margin:12px 0 0">الفواتير</h3>' + inv.map(invRow).join('') : '') + (!v.length && !inv.length ? '<div class="empty">لا نتائج</div>' : '');
        GL.$$('[data-veh]', res).forEach(function (x) { x.onclick = function () { var r = v.find(function (y) { return y.id === x.dataset.veh; }); S.plate = r.plate; S.type = r.car_type || ''; S.phone = r.phone || ''; $('#plate').value = S.plate; $('#ctype').value = S.type; if (r.size_class) setSize(r.size_class); S.veh = r; showLoy(); refresh(); api.close(); }; });
        bindInv(res, inv);
      } catch (e) { GL.fail(e); res.innerHTML = ''; }
    }
  });
}
function historySheet() {
  GL.sheet('سجل العمليات', '<input type="date" id="hd" value="' + GL.today() + '"><div id="hl"></div>', function (b) {
    var d = $('#hd', b);
    async function go() {
      var l = $('#hl', b); l.innerHTML = '<div class="boot" style="min-height:90px"><div class="spin"></div></div>';
      try {
        var rows = await GL.run(sb.from('invoices').select('*, invoice_items(*)').eq('invoice_date', d.value).order('created_at', { ascending: false }).limit(300));
        l.innerHTML = rows.length ? '<p style="margin:10px 0;font-weight:800">' + rows.length + ' فاتورة</p>' + rows.map(invRow).join('') : '<div class="empty">لا توجد عمليات في هذا اليوم</div>'; bindInv(l, rows);
      } catch (e) { GL.fail(e); l.innerHTML = ''; }
    }
    d.onchange = go; go();
  });
}

/* ---------- تشغيل ---------- */
$('#uname').textContent = me.full_name || me.email; $('#urole').textContent = GL.ROLE[me.role]; $('#user').hidden = false;
$('#logout').onclick = GL.logout;
if (isMgr) { $('#b-rep').hidden = false; $('#b-set').hidden = false; $('#b-rep').onclick = function () { location.href = 'reports.html'; }; $('#b-set').onclick = function () { location.href = 'admin.html'; }; }
$('#b-new').onclick = async function () { if ((S.cart.length || S.custom.length) && !(await GL.confirm('سيتم تفريغ الفاتورة الحالية وبدء سيارة جديدة. متابعة؟'))) return; resetAll(); $('#plate').focus(); };
$('#b-clear').onclick = async function () { if (!S.cart.length && !S.custom.length && !S.plate) return; if (await GL.confirm('تفريغ السلة وإلغاء هذه الفاتورة؟', 'تفريغ')) resetAll(); };
$('#b-search').onclick = searchSheet; $('#b-hist').onclick = historySheet; $('#b-print').onclick = openCheckout;
$('#totalBox').onclick = openCheckout; $('#totalBox').onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') openCheckout(); };
function tick() { var n = new Date(); $('#ctime').textContent = n.toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' }); $('#cdate').textContent = n.getDate() + ' / ' + (n.getMonth() + 1) + ' / ' + n.getFullYear(); }
tick(); setInterval(tick, 15000);
window.addEventListener('beforeunload', function (e) { if (S.cart.length && !S.sending) { e.preventDefault(); e.returnValue = ''; } });
if (await load()) renderGrid();
})();
