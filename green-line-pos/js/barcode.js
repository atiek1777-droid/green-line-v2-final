/* باركود الفاتورة: يستخدم JsBarcode إن توفّر (CDN)، وإلا مولّد Code128 داخلي مطابق (يعمل بدون إنترنت) */
(function () {
  var P = ["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112"];
  function code128B(text) {
    var codes = [104], sum = 104, i, c;
    for (i = 0; i < text.length; i++) {
      c = text.charCodeAt(i) - 32;
      if (c < 0 || c > 94) c = 0;
      codes.push(c); sum += c * (i + 1);
    }
    codes.push(sum % 103, 106);
    return codes.map(function (k) { return P[k]; }).join('');
  }
  function fallback(svg, text, o) {
    var pat = code128B(text), x = o.margin, bar = true, h = o.height, out = '', i, w;
    for (i = 0; i < pat.length; i++) {
      w = +pat[i] * o.width;
      if (bar) out += '<rect x="' + x + '" y="0" width="' + w + '" height="' + h + '" fill="#000"/>';
      x += w; bar = !bar;
    }
    var total = x + o.margin;
    svg.setAttribute('viewBox', '0 0 ' + total + ' ' + (h + 18));
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.innerHTML = out + '<text x="' + total / 2 + '" y="' + (h + 14) + '" font-size="13" text-anchor="middle" font-family="monospace">' + text + '</text>';
  }
  window.renderBarcode = function (svg, text) {
    text = String(text);
    var o = { width: 2, height: 56, margin: 10 };
    try {
      if (window.JsBarcode) {
        window.JsBarcode(svg, text, { format: 'CODE128', width: o.width, height: o.height, margin: o.margin, displayValue: true, fontSize: 14 });
        return;
      }
    } catch (e) { /* ننتقل للمولّد الداخلي */ }
    fallback(svg, text, o);
  };
})();
