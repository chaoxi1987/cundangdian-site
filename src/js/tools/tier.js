/* 装机向导 · 第 3 步：硬件天梯（精简版）
   2026-11-09：档位名称与地址栏读写改走 hw-common.js。 */
(function () {
  'use strict';
  var C = window.HWCommon;
  var HW = window.HW_DATA || {};
  var out = document.getElementById('tier-out');
  if (!out) return;
  var TIERS = (C && C.TIERS) || ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];
  var LABEL = (C && C.TIER_LABEL) || {};

  function verifiedOf(x) {
    var v = String((x && x.verified) || '').trim();
    return /^\d{4}-\d{2}(?:-\d{2})?$/.test(v) ? v : '';
  }

  function verifiedAt(arr) {
    var ds = arr.map(verifiedOf).filter(Boolean).sort();
    return ds.length ? ds[ds.length - 1] : '';
  }

  function render(kind) {
    var all = kind === 'cpu' ? (HW.cpus || []) : (HW.gpus || []);
    if (!all.length) { out.innerHTML = '<p class="spec-note">还没有数据，先到后台的「硬件数据」页签里加。</p>'; return; }
    var arr = all;
    if (Q) {
      var q = Q.toLowerCase();
      arr = all.filter(function (x) {
        return (x.name || '').toLowerCase().indexOf(q) > -1 ||
          (x.socket || '').toLowerCase().indexOf(q) > -1;
      });
    }
    if (!arr.length) {
      /* 在 CPU 页签里搜「4070」时，别只回一句「没有匹配」——另一个页签有就直接切过去。 */
      var other = kind === 'cpu' ? (HW.gpus || []) : (HW.cpus || []);
      var qq = Q.toLowerCase();
      var otherHit = other.some(function (x) {
        return (x.name || '').toLowerCase().indexOf(qq) > -1 ||
          (x.socket || '').toLowerCase().indexOf(qq) > -1;
      });
      if (otherHit) { switchTo(kind === 'cpu' ? 'gpu' : 'cpu'); return; }
      out.innerHTML = '<p class="spec-note">没有匹配「' + Q + '」的型号。换个写法试试，比如只打数字段（12400 / 4070）。</p>';
      return;
    }
    var isCpu = kind === 'cpu';
    var anyPrice = arr.some(function (x) { return x.price; });
    /* 表头：四列靠对齐读，没有列名的话第一次看的人不知道 84px 那列是接口还是功耗 */
    var h = '<div class="tier-head' + (anyPrice ? '' : ' no-price') + '" aria-hidden="true">' +
      '<span>型号</span><span>' + (isCpu ? '接口' : '电源要求') + '</span><span>功耗</span>' +
      (anyPrice ? '<span>价格</span>' : '') + '<span>来源</span></div>';
    h += '<div class="tier-grid">';
    TIERS.forEach(function (t) {
      var list = arr.filter(function (x) { return x.tier === t; });
      if (!list.length) return;
      h += '<section class="tier-row px-frame"><h3 class="tier-row__title ui">' + LABEL[t] + '</h3>' +
        '<ul class="tier-row__list' + (anyPrice ? '' : ' no-price') + '">';
      list.forEach(function (x) {
        var extra = isCpu ? (x.socket || '—') : (x.psuRec ? '≥' + x.psuRec + 'W' : '—');
        var v = verifiedOf(x);
        var tip = v ? '最近核对 ' + v : '有厂商来源链接，未逐条复核';
        h += '<li><span class="tier-row__main"><span class="tier-row__name">' + x.name + (!isCpu && x.vram ? ' · ' + x.vram + 'GB' : '') + '</span>' +
          '<span class="tier-row__verify' + (v ? ' is-ok' : '') + '">' + (v ? '已核对 ' + v : '未逐条核对') + '</span></span>' +
          '<span class="tier-row__meta">' + extra + '</span>' +
          '<span class="tier-row__meta">' + (x.tdp ? x.tdp + 'W' : '—') + '</span>' +
          (anyPrice ? '<span class="tier-row__meta">' + (x.price ? '¥' + x.price : '—') + '</span>' : '') +
          '<a class="tier-row__src" href="' + x.source + '" target="_blank" rel="noopener noreferrer" title="' + tip + '">来源</a></li>';
      });
      h += '</ul></section>';
    });
    h += '</div>';
    h += '<p class="tool-note-inline">' + (isCpu
      ? '「接口」决定能装哪种主板，选配置单时对不上会直接提示。'
      : '「电源要求」是显卡厂商公开的整机建议功率或最低要求，没给过官方数字的型号留「—」，由本站公式估算。') +
      '档位是本站人工划分，只用来快速定位大致性能段，不是跑分排名。' +
      (anyPrice ? '' : '价格一栏默认不显示——站内不存价格，你在后台填了才会出现。') + '</p>';
    out.innerHTML = h;
    syncHash();
    var v = verifiedAt(arr);
    var okN = arr.filter(function (x) { return !!verifiedOf(x); }).length;
    var srcN = arr.filter(function (x) { return /^https?:\/\//i.test(String(x.source || '')); }).length;
    var noDate = arr.length - okN;
    var vEl = document.getElementById('tier-verified');
    if (vEl) {
      var head = '当前列表 ' + arr.length + ' 项：';
      if (okN === arr.length) {
        head += '这 ' + arr.length + ' 项都已对照厂商来源页核对' + (v ? '（最新 ' + v + '）' : '');
      } else if (okN) {
        head += okN + ' 项已对照厂商来源页核对' + (v ? '（最新 ' + v + '）' : '') + '，' + noDate + ' 项有来源但未逐条复核';
      } else {
        head += '这 ' + arr.length + ' 项都有来源链接，但都没有标注最近核对日期';
      }
      head += srcN === arr.length ? '；每行「来源」可打开厂商页面。' : '；其中 ' + srcN + ' 项附厂商来源链接。';
      vEl.textContent = head;
    }
  }

  /* 页签和搜索词写进地址栏：t=gpu&q=4070，发给别人直接落在同一屏。只改 t / q 两段。 */
  function syncHash() { if (C) C.hashSet({ t: cur, q: Q }); }
  function applyHash() {
    if (!C) return false;
    var t = C.hashGet('t'), q = C.hashGet('q');
    if (!t && !q) return false;
    if (q) {
      Q = q.trim();
      if (qEl) qEl.value = Q;
    }
    if (t === 'cpu' || t === 'gpu') cur = t;
    return true;
  }

  var tabs = document.querySelectorAll('[data-tier]');
  var cur = 'cpu';
  var Q = '';
  function switchTo(kind) {
    cur = kind;
    Array.prototype.forEach.call(tabs, function (x) {
      var on = x.getAttribute('data-tier') === kind;
      x.setAttribute('aria-selected', String(on));
      x.classList.toggle('is-on', on);
    });
    render(kind);
  }
  var qEl = document.getElementById('tier-q');
  if (qEl) {
    var t = null;
    qEl.addEventListener('input', function () {
      clearTimeout(t);
      var v = this.value.trim();
      t = setTimeout(function () { Q = v; render(cur); }, 140);
    });
  }
  Array.prototype.forEach.call(tabs, function (b) {
    b.addEventListener('click', function () { switchTo(b.getAttribute('data-tier')); });
  });
  if (applyHash()) switchTo(cur); else render('cpu');
})();
