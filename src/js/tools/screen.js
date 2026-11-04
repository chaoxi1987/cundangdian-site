/* T6 屏幕与分辨率计算 */
(function () {
  'use strict';
  var form = document.getElementById('sc-form');
  if (!form) return;
  var el = function (id) { return document.getElementById(id); };
  var compares = [];

  function dims() {
    var v = el('s-res').value, w, h;
    if (v === 'custom') {
      var m = String(el('s-custom').value).match(/(\d+)\s*[×xX*]\s*(\d+)/);
      if (!m) return null;
      w = Number(m[1]); h = Number(m[2]);
    } else {
      var p = v.split('x'); w = Number(p[0]); h = Number(p[1]);
    }
    var size = Number(el('s-size').value);
    if (!w || !h || !size) return null;
    return { w: w, h: h, size: size };
  }

  function calc(d) {
    var diagPx = Math.sqrt(d.w * d.w + d.h * d.h);
    var ppi = diagPx / d.size;
    var cmW = d.w / ppi * 2.54, cmH = d.h / ppi * 2.54;
    var pitch = 25.4 / ppi;
    return { ppi: ppi, cmW: cmW, cmH: cmH, pitch: pitch, ratio: d.w / d.h };
  }

  function fmt(n, d) { return n.toFixed(d == null ? 1 : d); }

  function rowHtml(title, r) {
    return '<div class="sc-card px-frame">' +
      '<p class="sc-card__title ui">' + title + '</p>' +
      '<p class="sc-card__big">' + fmt(r.ppi, 1) + '<span class="ui"> PPI</span></p>' +
      '<ul class="sc-list">' +
      '<li><span>屏幕宽高</span><b>' + fmt(r.cmW) + ' × ' + fmt(r.cmH) + ' 厘米</b></li>' +
      '<li><span>点距</span><b>' + fmt(r.pitch, 3) + ' 毫米</b></li>' +
      '<li><span>宽高比</span><b>' + fmt(r.ratio, 2) + ' : 1</b></li>' +
      '</ul></div>';
  }

  /* 参数写进地址栏：#s=27-2560x1440 或 #s=27-c2880x1800
     多块屏用 ; 连起来，第一块是主计算，其余是对比。 */
  function specOne(d) {
    var v = el('s-res').value;
    return d.size + '-' + (v === 'custom' ? 'c' + d.w + 'x' + d.h : d.w + 'x' + d.h);
  }
  function syncHash() {
    if (!window.history || !history.replaceState) return;
    var d = dims();
    var parts = [];
    if (d) parts.push(specOne(d));
    compares.forEach(function (c) { parts.push(c.size + '-' + c.w + 'x' + c.h); });
    var hash = parts.length ? '#s=' + parts.join(';') : '';
    history.replaceState(null, '', location.pathname + location.search + hash);
  }
  function readSpec(str) {
    var m = String(str).match(/^(\d+(?:\.\d+)?)-c?(\d+)x(\d+)$/);
    if (!m) return null;
    var size = Number(m[1]), w = Number(m[2]), h = Number(m[3]);
    if (!size || !w || !h) return null;
    return { size: size, w: w, h: h };
  }
  function applyHash() {
    var m = String(location.hash || '').match(/^#s=(.+)$/);
    if (!m) return;
    var specs = m[1].split(';').map(readSpec).filter(Boolean);
    if (!specs.length) return;
    var main = specs[0];
    el('s-size').value = String(main.size);
    var preset = el('s-res');
    var hit = [].slice.call(preset.options).filter(function (o) {
      return o.value === main.w + 'x' + main.h;
    })[0];
    if (hit) {
      preset.value = hit.value;
      el('s-custom-wrap').hidden = true;
    } else {
      preset.value = 'custom';
      el('s-custom-wrap').hidden = false;
      el('s-custom').value = main.w + 'x' + main.h;
    }
    compares = specs.slice(1);
  }

  function render() {
    var d = dims();
    if (!d) { el('s-out').innerHTML = '<p class="spec-note">尺寸或分辨率填得不对，检查一下。</p>'; return; }
    var r = calc(d);
    var h = '<div class="sc-grid">' + rowHtml(d.w + '×' + d.h + ' · ' + d.size + ' 英寸', r) + '</div>';
    if (compares.length) {
      h += '<h3 class="label-tab">对比（最多 3 块）</h3><div class="sc-grid">';
      compares.forEach(function (c) { h += rowHtml(c.w + '×' + c.h + ' · ' + c.size + ' 英寸', calc(c)); });
      h += '</div>';
    }
    h += '<p class="tool-note-inline">纯数学计算。PPI 越高越细腻，点距越小；同一尺寸下分辨率越高，对显卡要求越高。</p>';
    el('s-out').innerHTML = h;
    syncHash();
  }

  el('s-res').addEventListener('change', function () {
    el('s-custom-wrap').hidden = el('s-res').value !== 'custom';
    render();
  });
  ['s-size', 's-custom'].forEach(function (id) { el(id).addEventListener('input', render); });
  form.addEventListener('submit', function (ev) { ev.preventDefault(); render(); });

  el('s-add').addEventListener('click', function () {
    var d = dims();
    if (!d) return;
    if (compares.length >= 3) compares.shift();
    if (!compares.some(function (c) { return c.w === d.w && c.h === d.h && c.size === d.size; })) compares.push(d);
    render();
  });
  el('s-clear').addEventListener('click', function () { compares = []; render(); });

  el('s-copy').addEventListener('click', function () {
    var url = location.href;
    var hint = el('s-copy-hint');
    function done() { if (hint) { hint.hidden = false; setTimeout(function () { hint.hidden = true; }, 2600); } }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { window.prompt('复制这个链接：', url); });
    } else {
      window.prompt('复制这个链接：', url);
    }
  });

  applyHash();
  render();
})();
