/* T1 装机预算分配器 */
(function () {
  'use strict';
  var HW = window.HW_DATA || {};
  var rules = HW.budgetRules || {};
  var tierByAmount = HW.tierByAmount || {};
  var specByAmount = HW.specByAmount || {};
  var META = HW.budgetMeta || {};
  var MIN = META.minTotal || 1500;
  var MAX = META.maxTotal || 50000;
  var RESERVE = typeof META.monitorShare === 'number' ? META.monitorShare : 0.18;

  var LABEL = { cpu: 'CPU', gpu: '显卡', mb: '主板', ram: '内存', ssd: '硬盘', psu: '电源', 'case': '机箱与散热' };
  var ORDER = ['cpu', 'gpu', 'mb', 'ram', 'ssd', 'psu', 'case'];

  var form = document.getElementById('budget-form');
  if (!form) return;
  var useSel = document.getElementById('b-use');
  var budgetEl = document.getElementById('b-budget');
  var monitorEl = document.getElementById('b-monitor');
  var outEl = document.getElementById('b-out');
  var hintEl = document.getElementById('b-hint');
  var copyBtn = document.getElementById('b-copy');
  var copyHint = document.getElementById('b-copy-hint');

  Object.keys(rules).filter(function (k) { return k.charAt(0) !== '_'; }).forEach(function (k) {
    var o = document.createElement('option');
    o.value = k; o.textContent = rules[k].label || k;
    useSel.appendChild(o);
  });
  if (useSel.options.length > 1) useSel.value = 'aaa';

  if (hintEl) hintEl.textContent = '预算范围 ' + MIN + '–' + MAX + ' 元。分配比例来自公开装机指南的常见区间，仅供参考。';
  budgetEl.setAttribute('min', String(MIN));
  budgetEl.setAttribute('max', String(MAX));

  /* 参数写进地址栏：同一组数发出去，对方打开看到的就是这一组 */
  function hashSpec() {
    return Math.round(Number(budgetEl.value) || 0) + '-' + useSel.value + '-' +
      (monitorEl.value === 'yes' ? 1 : 0);
  }
  function syncHash() {
    var h = '#b=' + hashSpec();
    if (location.hash !== h) history.replaceState(null, '', h);
  }
  function applyHash() {
    var m = String(location.hash || '').match(/^#b=(\d+)-([a-z0-9_]+)-([01])$/i);
    if (!m) return;
    var t = Number(m[1]);
    if (t >= MIN && t <= MAX) budgetEl.value = String(Math.round(t));
    if (rules[m[2]]) useSel.value = m[2];
    monitorEl.value = m[3] === '1' ? 'yes' : 'no';
  }
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      syncHash();
      var url = location.href;
      var done = function () {
        if (copyHint) { copyHint.hidden = false; setTimeout(function () { copyHint.hidden = true; }, 2600); }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { window.prompt('复制这个链接：', url); });
      } else {
        window.prompt('复制这个链接：', url);
      }
    });
  }

  function tierFor(kind, amount) {
    var t = tierByAmount[kind];
    if (!t) return '';
    for (var i = 0; i < t.length; i++) if (amount <= t[i][0]) return t[i][1];
    return '';
  }
  function specFor(kind, amount) {
    var t = specByAmount[kind];
    if (!t) return '';
    for (var i = 0; i < t.length; i++) if (amount <= t[i][0]) return t[i][1];
    return '';
  }
  function fmt(n) { return Math.round(n).toLocaleString('zh-CN'); }
  /* 金额取到 10 元：这套比例是经验值，精确到个位（1,082 元）会给人不该有的准头。 */
  function fmt10(n) { return (Math.round(n / 10) * 10).toLocaleString('zh-CN'); }

  function render() {
    var raw = Number(budgetEl.value) || 0;
    var total = Math.max(MIN, Math.min(MAX, raw));
    if (raw !== total) budgetEl.value = String(total);
    var key = useSel.value;
    var r = rules[key] || rules.aaa;
    if (!r) { outEl.innerHTML = '<p class="spec-note">hardware.json 里没有分配比例。</p>'; return; }

    var reserve = monitorEl.value === 'no' ? total * RESERVE : 0;
    var pool = total - reserve;
    var rows = ORDER.filter(function (k) { return r[k]; }).map(function (k) {
      return { k: k, amount: pool * r[k], pct: r[k] };
    });
    var max = Math.max.apply(null, rows.map(function (x) { return x.amount; }));

    /* 先给一句人话结论：大多数人来只是想问「这个预算能玩到什么程度」。 */
    var gpuRow = rows.filter(function (x) { return x.k === 'gpu'; })[0];
    var gpuTier = gpuRow ? tierFor('gpu', gpuRow.amount) : '';
    var gpuHint = gpuTier && TIER_HINT.gpu ? (TIER_HINT.gpu[gpuTier] || '') : '';
    var useName = (r && r.label) || '';
    var h = '<p class="budget-verdict">' + fmt(total) + ' 元 · ' + (useName || '综合用途') +
      (gpuHint
        ? ' → 显卡落在 <b>' + gpuTier + '</b> 档，大致是 <b>' + gpuHint + '</b>'
        : '') +
      (reserve ? '（另留 ' + fmt10(reserve) + ' 元给显示器与外设）' : '') + '</p>';

    h += '<table class="tool-table budget-table"><thead><tr>' +
      '<th>配件</th><th>占比</th><th>金额</th><th>按这个金额大概能买到</th></tr></thead><tbody>';

    rows.forEach(function (x) {
      var cell = '';
      if (x.k === 'cpu' || x.k === 'gpu') {
        var tier = tierFor(x.k, x.amount);
        if (tier) {
          cell = '<a href="../tier/">' + tier + ' 档</a>' +
            '<span class="budget-spec">' + specHint(x.k, tier) + '</span>';
        }
      } else {
        var sp = specFor(x.k, x.amount);
        if (sp) cell = sp;
      }
      h += '<tr><th scope="row">' + LABEL[x.k] + '</th>' +
        '<td><span class="bar"><i style="width:' + Math.round(x.amount / max * 100) + '%"></i></span>' +
        Math.round(x.pct * 100) + '%</td>' +
        '<td class="num">约 ' + fmt10(x.amount) + ' 元</td>' +
        '<td>' + (cell || '—') + '</td></tr>';
    });

    if (reserve) {
      h += '<tr class="is-reserved"><th scope="row">显示器与外设</th>' +
        '<td>' + Math.round(RESERVE * 100) + '%</td>' +
        '<td class="num">约 ' + fmt10(reserve) + ' 元</td>' +
        '<td>一台 1080p 显示器 + 键鼠，占了就不够配主机</td></tr>';
    }
    h += '</tbody></table>';

    h += '<p class="tool-note-inline">主机部分合计约 ' + fmt10(pool) + ' 元' +
      (reserve ? '，另外留了约 ' + fmt10(reserve) + ' 元给显示器与外设' : '，显示器外设已另算') +
      '。比例是经验值不是标准答案；档位是本站按单项预算反推的区间，不是跑分结论。</p>';

    h += '<div class="tool-actions">' +
      '<a class="px-btn px-frame px-btn--primary" id="b-carry" href="../build/">' +
      '按这个预算配一套 ›</a>' +
      '<a class="px-btn px-frame" href="../psu/">算电源瓦数</a></div>';
    h += '<p class="tool-hint">带过去会按预算自动挑一版，配件能自己改，价格要自己填——站内不存价格。</p>';

    outEl.innerHTML = h;

    var carry = document.getElementById('b-carry');
    if (carry) {
      carry.href = '../build/#b=' + encodeURIComponent(total + '-' + key + '-' + (monitorEl.value === 'yes' ? 1 : 0));
    }
    syncHash();
  }

  /* 给 CPU / 显卡补一句「这个档位大概是什么」，省得只看到一个 T3 不知道深浅 */
  var TIER_HINT = {
    cpu: { T1: '入门四核，办公和网游够用', T2: '六核主流，3A 能跑', T3: '六核新一代，甜点区',
      T4: '六核高频或老平台高配', T5: '中高，不吃亏', T6: '八核，剪辑也够', T7: '高端，4K 不拖后腿', T8: '旗舰，堆料用' },
    gpu: { T1: '1080p 低画质', T2: '1080p 中画质', T3: '1080p 高画质', T4: '1080p 拉满 / 2K 中',
      T5: '2K 高画质', T6: '2K 拉满', T7: '4K 中高', T8: '4K 拉满' }
  };
  function specHint(kind, tier) {
    var m = TIER_HINT[kind] || {};
    return m[tier] ? '· ' + m[tier] : '';
  }

  form.addEventListener('submit', function (ev) { ev.preventDefault(); render(); });
  budgetEl.addEventListener('change', render);
  budgetEl.addEventListener('input', render);
  useSel.addEventListener('change', render);
  monitorEl.addEventListener('change', render);
  applyHash();
  render();
})();
