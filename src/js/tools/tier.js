/* T5 硬件天梯（精简版） */
(function () {
  'use strict';
  var HW = window.HW_DATA || {};
  var out = document.getElementById('tier-out');
  if (!out) return;
  var TIERS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];
  var LABEL = { T1: 'T1 · 入门', T2: 'T2 · 主流入门', T3: 'T3 · 主流', T4: 'T4 · 中端',
    T5: 'T5 · 中高', T6: 'T6 · 高', T7: 'T7 · 旗舰', T8: 'T8 · 顶配' };

  function verifiedAt(arr) {
    var ds = arr.map(function (x) { return x.verified; }).filter(Boolean).sort();
    return ds.length ? ds[0] : '';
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
      '<span>型号</span><span>' + (isCpu ? '接口' : '电源建议') + '</span><span>功耗</span>' +
      (anyPrice ? '<span>价格</span>' : '') + '<span>来源</span></div>';
    h += '<div class="tier-grid">';
    TIERS.forEach(function (t) {
      var list = arr.filter(function (x) { return x.tier === t; });
      if (!list.length) return;
      h += '<section class="tier-row px-frame"><h3 class="tier-row__title ui">' + LABEL[t] + '</h3>' +
        '<ul class="tier-row__list' + (anyPrice ? '' : ' no-price') + '">';
      list.forEach(function (x) {
        var extra = isCpu ? (x.socket || '—') : (x.psuRec ? '≥' + x.psuRec + 'W' : '—');
        h += '<li><span class="tier-row__name">' + x.name + '</span>' +
          '<span class="tier-row__meta">' + extra + '</span>' +
          '<span class="tier-row__meta">' + (x.tdp ? x.tdp + 'W' : '—') + '</span>' +
          (anyPrice ? '<span class="tier-row__meta">' + (x.price ? '¥' + x.price : '—') + '</span>' : '') +
          '<a class="tier-row__src" href="' + x.source + '" target="_blank" rel="noopener">来源</a></li>';
      });
      h += '</ul></section>';
    });
    h += '</div>';
    h += '<p class="tool-note-inline">' + (isCpu
      ? '「接口」决定能装哪种主板，选配置单时对不上会直接提示。'
      : '「建议」是显卡厂商给出的整机电源建议，没给过官方数字的型号留「—」，由本站公式估算。') +
      '档位是本站人工划分，只用来快速定位大致性能段，不是跑分排名。' +
      (anyPrice ? '' : '价格一栏默认不显示——站内不存价格，你在后台填了才会出现。') + '</p>';
    out.innerHTML = h;
    syncHash();
    var v = verifiedAt(arr);
    var vEl = document.getElementById('tier-verified');
    if (vEl) vEl.textContent = v ? '数据核验：' + v : '数据核验：尚未人工核对（来源链接已附，逐条核对后填 verified 即可）';
  }

  /* 页签和搜索词写进地址栏：#t=gpu&q=4070，发给别人直接落在同一屏。 */
  function syncHash() {
    if (!window.history || !history.replaceState) return;
    var p = '#t=' + cur + (Q ? '&q=' + encodeURIComponent(Q) : '');
    history.replaceState(null, '', location.pathname + p);
  }
  function applyHash() {
    var m = String(location.hash || '').match(/[#&]t=(cpu|gpu)/);
    var qm = String(location.hash || '').match(/[#&]q=([^&]*)/);
    if (!m && !qm) return false;
    if (qm) {
      Q = decodeURIComponent(qm[1]).trim();
      if (qEl) qEl.value = Q;
    }
    if (m) cur = m[1];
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
