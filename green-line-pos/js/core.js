(function () {
'use strict';
var GL = window.GL = {};
var $ = GL.$ = function (s, r) { return (r || document).querySelector(s); };
GL.$$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
GL.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); };
GL.fmt = function (n) { return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n) || 0); };
GL.uuid = function () { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; var h = [].map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); return h.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5'); };
GL.fmt2 = function (n) { return (Number(n) || 0).toFixed(2); };
GL.SIZE = { small: 'صغيرة', medium: 'وسط', large: 'كبيرة' };
GL.PAY = { cash: 'نقداً', card: 'شبكة', transfer: 'تحويل' };
GL.ROLE = { manager: 'مدير', cashier: 'كاشير' };
var pad = function (n) { return String(n).padStart(2, '0'); };
GL.ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
GL.today = function () { return GL.ymd(new Date()); };
GL.monthRange = function (m) { var p = m.split('-').map(Number); return [m + '-01', m + '-' + pad(new Date(p[0], p[1], 0).getDate())]; };
GL.toNum = function (v) {
  var s = String(v == null ? '' : v).trim().replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[٫،,]/g, '.');
  var n = parseFloat(s); return isFinite(n) ? n : NaN;
};
GL.normPlate = function (p) { return String(p || '').replace(/\s+/g, '').toUpperCase(); };
GL.dt = function (iso) {
  try { return new Date(iso).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return String(iso || ''); }
};
GL.toast = function (m) {
  var t = $('#toast'); if (!t) return; t.textContent = m; t.classList.add('on');
  clearTimeout(GL.toast.t); GL.toast.t = setTimeout(function () { t.classList.remove('on'); }, 3200);
};
GL.csv = function (name, rows) {
  var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
  var blob = new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
};
/* ---------- نوافذ ---------- */
var locks = 0;
GL.sheet = function (title, html, bind) {
  var m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + GL.esc(title) + '"><header><h2>' + GL.esc(title) + '</h2><button class="xbtn" data-x aria-label="إغلاق"><svg class="ic"><use href="#i-x"/></svg></button></header><div class="body">' + html + '</div></div>';
  document.body.appendChild(m); if (!locks++) document.body.classList.add('lock');
  var api = { el: m.querySelector('.body'), closed: false, onclose: null };
  api.close = function () { if (api.closed) return; api.closed = true; m.remove(); if (!--locks) document.body.classList.remove('lock'); document.removeEventListener('keydown', esc); if (api.onclose) api.onclose(); };
  function esc(e) { if (e.key === 'Escape' && m === document.body.lastElementChild) api.close(); }
  document.addEventListener('keydown', esc);
  m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-x]')) api.close(); });
  if (bind) bind(api.el, api);
  return api;
};
GL.confirm = function (msg, okLabel) {
  return new Promise(function (res) {
    var done = false, s = GL.sheet('تأكيد', '<p style="font-weight:700;margin:8px 0 16px">' + GL.esc(msg) + '</p><div class="two"><button class="btn r" id="cy">' + GL.esc(okLabel || 'نعم') + '</button><button class="btn ghost" id="cn">رجوع</button></div>', function (b, a) {
      b.querySelector('#cy').onclick = function () { done = true; res(true); a.close(); };
      b.querySelector('#cn').onclick = function () { a.close(); };
    });
    s.onclose = function () { if (!done) res(false); };
  });
};
GL.ask = function (title, label) {
  return new Promise(function (res) {
    var done = false, s = GL.sheet(title, '<label>' + GL.esc(label) + '</label><input id="av" autocomplete="off"><p class="msg" id="am"></p><button class="btn block" id="ay">تأكيد</button>', function (b, a) {
      b.querySelector('#ay').onclick = function () { var v = b.querySelector('#av').value.trim(); if (v.length < 3) { b.querySelector('#am').textContent = 'اكتب 3 أحرف على الأقل.'; return; } done = true; res(v); a.close(); };
    });
    s.onclose = function () { if (!done) res(null); };
  });
};
GL.fail = function (e) {
  console.error(e); var m = (e && (e.message || e.msg)) || '';
  if (/jwt|token.*expired/i.test(m) || (e && e.status === 401)) { GL.toast('انتهت الجلسة، سجّل الدخول من جديد.'); setTimeout(function () { GL.logout(); }, 1200); return; }
  if (e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST202' || /schema cache/i.test(m))) return GL.toast('العنصر غير موجود في قاعدة البيانات: نفّذ sql/schema.sql ثم أعد المحاولة.');
  if (/row-level security|permission denied/i.test(m)) return GL.toast('ليست لديك صلاحية لهذه العملية.');
  if (/fetch|network|load failed/i.test(m)) return GL.toast('تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.');
  GL.toast(m || 'حدث خطأ غير متوقع');
};
GL.run = function (p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }); };
/* ---------- Supabase + الجلسة ---------- */
function notice(html) {
  document.body.innerHTML = '<div style="max-width:560px;margin:12vh auto;padding:20px;text-align:center;line-height:1.9"><img src="assets/logo.png" alt="" width="96" height="96" style="border-radius:20px"><h2 style="margin:12px 0">GREEN LINE</h2><div style="background:#fff0d6;border:1px solid #f0c987;border-radius:14px;padding:14px;text-align:start">' + html + '</div></div>';
}
GL.client = function () {
  var url = (window.SUPABASE_URL || '').trim(), key = (window.SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) { notice('لم تُضبط مفاتيح Supabase بعد.<br>افتح <b>js/supabase-config.js</b> وضع <b>SUPABASE_URL</b> و <b>SUPABASE_ANON_KEY</b> ثم ارفع التعديل.'); return null; }
  if (!window.supabase || !window.supabase.createClient) { notice('تعذر تحميل مكتبة Supabase. تحقق من الإنترنت ثم أعد فتح الصفحة.'); return null; }
  if (!GL.sb) GL.sb = window.supabase.createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  return GL.sb;
};
GL.boot = async function (opts) {
  opts = opts || {}; var sb = GL.client(); if (!sb) return {};
  try {
    var s = (await sb.auth.getSession()).data.session;
    if (!s) { location.replace('index.html'); return {}; }
    var r = await sb.from('profiles').select('id,email,full_name,role,active').eq('id', s.user.id).maybeSingle();
    if (r.error) throw r.error;
    if (!r.data || !r.data.active) { await sb.auth.signOut(); location.replace('index.html?e=noaccess'); return {}; }
    if (opts.manager && r.data.role !== 'manager') { location.replace('cashier.html'); return {}; }
    GL.profile = r.data; return { sb: sb, profile: r.data };
  } catch (e) { GL.fail(e); notice('تعذر التحقق من الحساب. تأكد من تشغيل <b>sql/schema.sql</b> وصحة المفاتيح، ثم <a href="index.html">سجّل الدخول</a> من جديد.'); return {}; }
};
GL.logout = async function () { try { if (GL.sb) await GL.sb.auth.signOut(); } catch (e) {} location.replace('index.html'); };
GL.registerSW = function () {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) window.addEventListener('load', function () { navigator.serviceWorker.register('service-worker.js').catch(function () {}); });
};
GL.registerSW();
})();
