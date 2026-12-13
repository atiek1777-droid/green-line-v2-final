(function () {
'use strict';
var $ = GL.$, sb = GL.client(); if (!sb) return;
var id = $('#acc'), pw = $('#pw'), msg = $('#msg'), btn = $('#go');
var toEmail = function (v) { v = v.trim().toLowerCase(); if (/^\d{1,3}$/.test(v)) return v + '@greenline.com'; return v; };
GL.$$('[data-acc]').forEach(function (b) { b.onclick = function () { id.value = b.dataset.acc; GL.$$('[data-acc]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); pw.focus(); }; });
$('#eye').onclick = function () { pw.type = pw.type === 'password' ? 'text' : 'password'; };
if (/e=noaccess/.test(location.search)) msg.textContent = 'هذا الحساب غير مفعّل أو لا يملك صلاحية.';
sb.auth.getSession().then(function (r) { if (r.data.session) location.replace('cashier.html'); });
$('#lf').onsubmit = async function (e) {
  e.preventDefault(); msg.textContent = '';
  var email = toEmail(id.value), pass = pw.value;
  if (!email || !pass) { msg.textContent = 'اكتب رقم الحساب وكلمة المرور.'; return; }
  if (email.indexOf('@') < 0) { msg.textContent = 'رقم الحساب غير صحيح.'; return; }
  btn.disabled = true; btn.textContent = 'جارٍ الدخول…';
  try {
    var r = await sb.auth.signInWithPassword({ email: email, password: pass });
    if (r.error) throw r.error;
    location.replace('cashier.html');
  } catch (err) {
    var m = err.message || '';
    msg.textContent = /invalid login/i.test(m) ? 'رقم الحساب أو كلمة المرور غير صحيحة.' : /not confirmed/i.test(m) ? 'الحساب غير مؤكد. فعّل Auto Confirm في Supabase.' : /fetch|network/i.test(m) ? 'تعذر الاتصال بالخادم.' : 'تعذر تسجيل الدخول: ' + m;
    btn.disabled = false; btn.textContent = 'تسجيل الدخول';
  }
};
})();
