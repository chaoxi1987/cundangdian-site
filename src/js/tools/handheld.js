/* T4 开源掌机参数对比 —— 对比表 + 屏幕密度排行 */
(function () {
  'use strict';
  var HH = window.HH_DATA || {};
  var list = HH.handhelds || [];
  var form = document.getElementById('hh-form');
  if (!form) return;
  var el = function (id) { return document.getElementById(id); };
  var F_ASPECT = '', F_OS = '', F_SORT = 'ppi';

  function osOf(h) {
    var s = String(h.os || '');
    if (/Android/i.test(s)) return 'Android';
    if (/Linux/i.test(s)) return 'Linux';
    return '';
  }

  ['h-1', 'h-2', 'h-3'].forEach(function (id, i) {
    var sel = el(id);
    sel.innerHTML = i === 2 ? '<option value="">（不选）</option>' : '';
    list.forEach(function (h) {
      var o = document.createElement('option');
      o.value = h.id; o.textContent = h.name + ' · ' + h.vendor;
      sel.appendChild(o);
    });
  });
  /* 默认两台挑「不一样」的：先取第一台，再找第一台芯片不同的那台。
     以前默认是同一家同一颗芯片的两个型号，一进来满屏「一样」，看着像坏了。 */
  if (list[0]) el('h-1').value = list[0].id;
  if (list.length > 1) {
    var alt = list.filter(function (h) { return h.id !== list[0].id && h.soc !== list[0].soc; })[0] ||
      list.filter(function (h) { return h.id !== list[0].id; })[0];
    if (alt) el('h-2').value = alt.id;
  }

  /* ---------------- 派生指标：全部由已有字段算出来，不新造事实 ---------------- */
  function parseNum(s) {
    var m = String(s || '').match(/([\d.]+)/);
    return m ? Number(m[1]) : null;
  }
  function resOf(s) {
    var m = String(s || '').match(/(\d+)\s*[×x]\s*(\d+)/);
    return m ? [Number(m[1]), Number(m[2])] : null;
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  /* 常见比例优先：750×1334 约分是 375:667，没人这么念，它就是 16:9 的屏 */
  var STD = [[4, 3], [16, 9], [1, 1], [3, 2], [5, 4], [21, 9]];
  function aspectOf(h) {
    var r = resOf(h.resolution);
    if (!r) return '';
    var v = Math.max(r[0], r[1]) / Math.min(r[0], r[1]);
    for (var i = 0; i < STD.length; i++) {
      var sw = Math.max(STD[i][0], STD[i][1]), sh = Math.min(STD[i][0], STD[i][1]);
      if (Math.abs(v - sw / sh) <= 0.04) return STD[i][0] + ':' + STD[i][1];
    }
    var g = gcd(r[0], r[1]);
    return (r[0] / g) + ':' + (r[1] / g);
  }
  function ppiOf(h) {
    var r = resOf(h.resolution), d = parseNum(h.screen);
    if (!r || !d) return null;
    return Math.round(Math.sqrt(r[0] * r[0] + r[1] * r[1]) / d * 10) / 10;
  }

  var ROWS = [
    { g: '屏幕' },
    { k: 'screen', label: '屏幕尺寸', get: function (h) { return h.screen; }, best: 'num' },
    { k: 'resolution', label: '分辨率', get: function (h) { return h.resolution; }, best: 'px' },
    { k: 'aspect', label: '屏幕比例', get: aspectOf },
    { k: 'ppi', label: '像素密度', get: function (h) { var v = ppiOf(h); return v ? v + ' PPI' : ''; }, best: 'ppi' },
    { g: '性能' },
    { k: 'soc', label: '芯片', get: function (h) { return h.soc; } },
    { k: 'ram', label: '内存', get: function (h) { return h.ram; } },
    { k: 'os', label: '系统', get: function (h) { return h.os; } },
    { g: '机身与时间' },
    { k: 'battery', label: '电池', get: function (h) { return h.battery; }, best: 'num' },
    { k: 'released', label: '发布', get: function (h) { return h.released; } },
    { k: 'vendor', label: '厂商', get: function (h) { return h.vendor; } }
  ];

  function bestValue(row, picked) {
    if (!row.best) return null;
    var vals = picked.map(function (h) {
      if (row.best === 'num') return parseNum(row.get(h));
      if (row.best === 'px') { var r = resOf(row.get(h)); return r ? r[0] * r[1] : null; }
      if (row.best === 'ppi') return ppiOf(h);
      return null;
    });
    var max = null;
    vals.forEach(function (v) { if (v != null && (max == null || v > max)) max = v; });
    return { vals: vals, max: max };
  }

  /* ---------------- 机身示意图（矢量，按屏幕比例画，不是厂商照片） ---------------- */
  function artSVG(h) {
    var r = resOf(h.resolution) || [4, 3];
    var aspect = Math.max(r[0], r[1]) / Math.min(r[0], r[1]);
    var s = '';
    if ((h.form || 'h') === 'v') {
      var bw = 46, bh = 74, bx = 37, by = 5;
      var sw = bw - 12, sh = Math.round(sw / aspect), sx = bx + 6, sy = by + 7;
      s += '<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" fill="var(--panel)" stroke="var(--line)" stroke-width="3"/>';
      s += '<rect x="' + sx + '" y="' + sy + '" width="' + sw + '" height="' + sh + '" fill="var(--c-sky)" stroke="var(--line)" stroke-width="2"/>';
      var dy = sy + sh + 10;
      s += '<rect x="' + (sx + 2) + '" y="' + (dy + 3) + '" width="15" height="5" fill="var(--line)"/>';
      s += '<rect x="' + (sx + 7) + '" y="' + (dy - 2) + '" width="5" height="15" fill="var(--line)"/>';
      s += '<circle cx="' + (sx + sw - 6) + '" cy="' + (dy + 4) + '" r="4" fill="var(--c-coral)" stroke="var(--line)" stroke-width="1.5"/>';
      s += '<circle cx="' + (sx + sw - 15) + '" cy="' + (dy + 8) + '" r="4" fill="var(--c-yellow)" stroke="var(--line)" stroke-width="1.5"/>';
    } else {
      var bw2 = 108, bh2 = 48, bx2 = 6, by2 = 18;
      var sh2 = bh2 - 16, sw2 = Math.round(sh2 * aspect), sx2 = bx2 + 9, sy2 = by2 + 8;
      s += '<rect x="' + bx2 + '" y="' + by2 + '" width="' + bw2 + '" height="' + bh2 + '" fill="var(--panel)" stroke="var(--line)" stroke-width="3"/>';
      s += '<rect x="' + sx2 + '" y="' + sy2 + '" width="' + sw2 + '" height="' + sh2 + '" fill="var(--c-sky)" stroke="var(--line)" stroke-width="2"/>';
      var lx = sx2 + sw2 + 10, cy = by2 + bh2 / 2;
      s += '<rect x="' + lx + '" y="' + (cy - 2.5) + '" width="15" height="5" fill="var(--line)"/>';
      s += '<rect x="' + (lx + 5) + '" y="' + (cy - 7.5) + '" width="5" height="15" fill="var(--line)"/>';
      s += '<circle cx="' + (bx2 + bw2 - 14) + '" cy="' + (cy - 5) + '" r="4" fill="var(--c-coral)" stroke="var(--line)" stroke-width="1.5"/>';
      s += '<circle cx="' + (bx2 + bw2 - 26) + '" cy="' + (cy + 5) + '" r="4" fill="var(--c-yellow)" stroke="var(--line)" stroke-width="1.5"/>';
    }
    return '<svg class="hh-art" viewBox="0 0 120 84" role="img" aria-label="' + h.name +
      ' 机身与屏幕比例示意（示意图，非实物照片）">' + s + '</svg>';
  }

  function render() {
    var picked = ['h-1', 'h-2', 'h-3'].map(function (id) { return el(id).value; })
      .filter(Boolean).map(function (id) { return list.filter(function (h) { return h.id === id; })[0]; });
    if (picked.length < 1) { el('h-out').innerHTML = '<p class="spec-note">至少选一台。</p>'; return; }

    var h = '<div class="table-wrap"><table class="tool-table cmp-table"><thead><tr><th></th>';
    picked.forEach(function (p) { h += '<th scope="col">' + p.name + '</th>'; });
    h += '</tr></thead><tbody>';

    ROWS.forEach(function (row) {
      if (row.g) {
        h += '<tr class="cmp-group"><th scope="colgroup" colspan="' + (picked.length + 1) + '">' + row.g + '</th></tr>';
        return;
      }
      var raw = picked.map(function (p) { return row.get(p) || '—'; });
      var same = raw.every(function (v) { return v === raw[0]; });
      var b = bestValue(row, picked);
      h += '<tr' + (same && picked.length > 1 ? ' class="is-same"' : '') + '><th scope="row">' + row.label + '</th>';
      picked.forEach(function (p, i) {
        var isBest = b && b.max != null && b.vals[i] === b.max &&
          b.vals.filter(function (x) { return x === b.max; }).length === 1;
        h += '<td' + (isBest ? ' class="is-best"' : '') + '>' + raw[i] + '</td>';
      });
      h += '</tr>';
    });

    h += '<tr><th scope="row">官方页面</th>';
    picked.forEach(function (p) {
      h += '<td><a href="' + p.url + '" target="_blank" rel="noopener">打开</a></td>';
    });
    h += '</tr></tbody></table></div>';
    h += '<p class="tool-note-inline">只比较高亮那一项的数值大小，不代表哪个更好。空着的是还没从官网确认，不是没有。' +
      '像素密度 = 对角线像素数 ÷ 屏幕英寸数，由分辨率与尺寸算出来，不是厂商给的数。</p>';
    var none = picked.filter(function (p) { return !p.verified; });
    if (none.length) h += '<p class="spec-note">参数取自厂商页面与公开资料，还没有逐条人工复核；标注「—」的项以官网为准。</p>';

    /* 机身与屏幕：有实拍图就用实拍图，没有才回到示意图 */
    h += '<h3 class="hh-rank__title">机身与屏幕</h3>' +
      '<p class="spec-note">有图的用实拍图，没有的按厂商公布的尺寸与分辨率画示意图；屏幕比例就是表里那一栏。</p>' +
      '<div class="hh-cards">' + picked.map(function (p) {
        var shot = p.img
          ? '<img class="hh-shot" src="../../assets/img/handhelds/' + p.img + '" alt="' + p.name + ' 实拍图" loading="lazy">'
          : artSVG(p);
        return '<figure class="hh-card">' + shot +
          '<figcaption><b>' + p.name + '</b>' +
          '<em>' + (p.screen || '—') + ' · ' + (p.resolution || '—') +
          (ppiOf(p) ? ' · ' + ppiOf(p) + ' PPI' : '') + '</em>' +
          '<em>' + (p.soc || '—') + ' · ' + (p.ram || '—') + '</em>' +
          '</figcaption></figure>';
      }).join('') + '</div>';

    /* ---------------- 全库排行 + 筛选 ---------------- */
    var all = list.map(function (h2) { return { h: h2, ppi: ppiOf(h2) }; });
    var asp = {}, osq = {};
    all.forEach(function (r) { if (aspectOf(r.h)) asp[aspectOf(r.h)] = 1; if (r.h.os) osq[osOf(r.h)] = 1; });
    var aspKeys = Object.keys(asp).sort(function (a, b2) {
      var order = ['4:3', '16:9', '1:1', '3:2', '5:4', '21:9'];
      return order.indexOf(a) - order.indexOf(b2);
    });
    var osKeys = Object.keys(osq).filter(Boolean);

    var view = all.filter(function (r) {
      if (F_ASPECT && aspectOf(r.h) !== F_ASPECT) return false;
      if (F_OS && osOf(r.h) !== F_OS) return false;
      return true;
    });
    if (F_SORT === 'ppi') view.sort(function (a, b2) { return (b2.ppi || 0) - (a.ppi || 0); });
    else if (F_SORT === 'screen') view.sort(function (a, b2) { return (parseNum(b2.h.screen) || 0) - (parseNum(a.h.screen) || 0); });
    else view.sort(function (a, b2) { return String(b2.h.released || '').localeCompare(String(a.h.released || '')); });

    function chip(val, label, cur, attr) {
      return '<button type="button" class="seg seg--btn' + (val === cur ? ' is-on' : '') +
        '" ' + attr + '="' + val + '" aria-pressed="' + (val === cur) + '">' + label + '</button>';
    }

    h += '<h3 class="hh-rank__title">全库 ' + list.length + ' 台 · 按' +
      (F_SORT === 'ppi' ? '像素密度' : F_SORT === 'screen' ? '屏幕大小' : '上市时间') + '排</h3>';
    h += '<div class="hh-filters">' +
      '<span class="hh-filters__label">比例</span>' + chip('', '全部', F_ASPECT, 'data-fa') +
      aspKeys.map(function (k2) { return chip(k2, k2, F_ASPECT, 'data-fa'); }).join('') +
      (osKeys.length > 1 ? '<span class="hh-filters__label">平台</span>' + chip('', '全部', F_OS, 'data-fo') +
        osKeys.map(function (k2) { return chip(k2, k2, F_OS, 'data-fo'); }).join('') : '') +
      '<span class="hh-filters__label">排序</span>' + chip('ppi', '密度', F_SORT, 'data-fs') +
      chip('screen', '屏幕', F_SORT, 'data-fs') + chip('released', '新旧', F_SORT, 'data-fs') +
      '</div>';

    h += '<p class="spec-note">同一个游戏，PPI 越高字越细；但 PPI 高不等于一定更好——4:3 的屏跑老游戏不用加黑边。</p>';

    if (!view.length) {
      h += '<p class="spec-note">这个组合下没有机型，换个条件试试。</p>';
    } else {
      h += '<div class="table-wrap"><table class="tool-table hh-rank"><thead><tr>' +
        '<th scope="col">#</th><th scope="col">机型</th><th scope="col">屏幕</th>' +
        '<th scope="col">分辨率</th><th scope="col">比例</th><th scope="col">平台</th>' +
        '<th scope="col" class="num">PPI</th><th scope="col">上市</th>' +
        '</tr></thead><tbody>';
      view.forEach(function (r, i) {
        h += '<tr><td class="num">' + (i + 1) + '</td>' +
          '<td class="hh-rank__name">' + (r.h.img ? '<img class="hh-mini" src="../../assets/img/handhelds/' + r.h.img + '" alt="" loading="lazy">' : '') +
          '<span>' + r.h.name + '<span class="hh-rank__vendor"> · ' + r.h.vendor + '</span></span></td>' +
          '<td>' + (r.h.screen || '—') + '</td><td>' + (r.h.resolution || '—') + '</td>' +
          '<td>' + (aspectOf(r.h) || '—') + '</td><td>' + (osOf(r.h) || '—') + '</td>' +
          '<td class="num">' + (r.ppi ? r.ppi : '—') + '</td>' +
          '<td>' + (r.h.released || '—') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }

    el('h-out').innerHTML = h;
  }

  form.addEventListener('submit', function (ev) { ev.preventDefault(); render(); });
  ['h-1', 'h-2', 'h-3'].forEach(function (id) { el(id).addEventListener('change', render); });
  /* 筛选按钮用事件委托：表格每次重绘，绑在按钮上会丢 */
  var outEl = el('h-out');
  if (outEl) {
    outEl.addEventListener('click', function (ev) {
      var t = ev.target;
      while (t && t !== outEl && t.tagName !== 'BUTTON') t = t.parentNode;
      if (!t || t === outEl) return;
      if (t.hasAttribute('data-fa')) F_ASPECT = t.getAttribute('data-fa');
      else if (t.hasAttribute('data-fo')) F_OS = t.getAttribute('data-fo');
      else if (t.hasAttribute('data-fs')) F_SORT = t.getAttribute('data-fs');
      else return;
      render();
    });
  }
  render();
})();
