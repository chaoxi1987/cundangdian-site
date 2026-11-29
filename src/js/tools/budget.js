/* 装机向导 · 第 1 步：预算怎么分
   2026-11-09：四个工具合并进 tools/build/，档位口径与地址栏读写改走 hw-common.js。 */
(function () {
  'use strict';
  var C = window.HWCommon;
  var HW = window.HW_DATA || {};
  var rules = HW.budgetRules || {};
  var META = HW.budgetMeta || {};
  var MIN = META.minTotal || 800;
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

  /* 2026-11-13（P2-3）：进来就有一组 6000 元的结果，评审说「没说明这是示例」。
     地址栏已在 11-12 改成首次不写 hash，这里把话补上，免得被当成本站推荐配置。
     文案要等 applyHash() 跑完再定，否则带 #b=8000 进来的链接会被说成 6000。 */
  function syncHint() {
    if (!hintEl) return;
    hintEl.textContent = '下面是 ' + (budgetEl.value || MIN) + ' 元的预算分配示例（预算范围 ' + MIN + '–' + MAX +
      ' 元），只分金额，不自动选型号或容量。CPU、显卡、内存行情变化快，请按当前实际成交价自行选型。';
  }
  budgetEl.setAttribute('min', String(MIN));
  budgetEl.setAttribute('max', String(MAX));

  /* 配置摘要只读取「主机实际可分配」的钱，不把显示器与外设预留算进主机差额。
     输入清空或尚未夹回有效区间时移除旧值，避免摘要拿上一次的预算继续比较。 */
  function syncBudgetData(total, pool, reserved) {
    if (!outEl) return;
    if (isFinite(total) && isFinite(pool)) {
      outEl.setAttribute('data-total', String(total));
      outEl.setAttribute('data-host-pool', String(pool));
      outEl.setAttribute('data-monitor-reserved', reserved ? '1' : '0');
    } else {
      outEl.removeAttribute('data-total');
      outEl.removeAttribute('data-host-pool');
      outEl.removeAttribute('data-monitor-reserved');
    }
    outEl.dispatchEvent(new CustomEvent('wz:budgetchange', { bubbles: true }));
  }

  /* 参数写进地址栏：同一组数发出去，对方打开看到的就是这一组。
     只改 b 段，别把清单页的 c 段、电源页的 p 段一起抹掉。 */
  function hashSpec() {
    return Math.round(Number(budgetEl.value) || 0) + '-' + useSel.value + '-' +
      (monitorEl.value === 'yes' ? 1 : 0);
  }
  function syncHash() { if (C) C.hashSet({ b: hashSpec() }); }
  function applyHash() {
    if (!C) return;
    var m = String(C.hashGet('b') || '').match(/^(\d+)-([a-z0-9_]+)-([01])$/i);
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

  /* 金额格式统一走公共层，和清单页、天梯页同一套口径 */
  function fmt(n) { return C ? C.fmt(n) : String(Math.round(n)); }
  function fmt10(n) { return C ? C.fmt10(n) : String(Math.round(n / 10) * 10); }

  /* 读输入框：空串或非数字返回 NaN，由 render 决定怎么收场 */
  function readTotal() {
    var v = String(budgetEl.value).trim();
    if (v === '') return NaN;
    var n = Number(v);
    return isFinite(n) ? n : NaN;
  }

  /* commit = 失焦 / 回车 / 提交时才会把越界值夹回区间并写回输入框。
     2026-11-09 修：原来 input 事件里也写回 value，用户清空或刚敲下首位「6」
     （<1500）就被立刻改成 1500，手输完全进不去，只能点上下箭头。 */
  function render(commit) {
    var raw = readTotal();
    if (commit && !isFinite(raw)) {
      raw = MIN;
      budgetEl.value = String(MIN);
    }
    if (!isFinite(raw)) {
      syncBudgetData(NaN, NaN, false);         /* 正在清空：先不重算，也别回写 */
      return;
    }
    var total = Math.max(MIN, Math.min(MAX, raw));
    if (commit && total !== raw) budgetEl.value = String(total);
    if (commit) syncHint();                   /* 夹回区间后，示例那句里的数字要跟着改 */
    var key = useSel.value;
    var r = rules[key] || rules.aaa;
    if (!r) { outEl.innerHTML = '<p class="spec-note">hardware.json 里没有分配比例。</p>'; return; }

    var reserve = monitorEl.value === 'no' ? total * RESERVE : 0;
    var pool = total - reserve;
    /* 手输越界但尚未失焦时，输入框里的数还不是可用预算，摘要先不比较。 */
    if (raw === total || commit) syncBudgetData(total, pool, reserve > 0);
    else syncBudgetData(NaN, NaN, false);
    /* 2026-11-12（P0-5）：占比口径统一到「总预算」。
       原来主机 7 项按主机小计（pool）算满 100%，显示器一行按总预算算 18%，
       照列出来的百分比加起来是 118%，怎么看都对不上。
       现在每行都 = 金额 / 总预算，8 行加起来正好 100%。 */
    var rows = ORDER.filter(function (k) { return r[k]; }).map(function (k) {
      var amount = pool * r[k];
      return { k: k, amount: amount, pct: amount / total };
    });
    var max = Math.max.apply(null, rows.map(function (x) { return x.amount; }));

    var useName = (r && r.label) || '';
    var h = '<p class="budget-verdict">' + fmt(total) + ' 元 · ' + (useName || '综合用途') +
      (reserve ? '（另留 ' + fmt10(reserve) + ' 元给显示器与外设）' : '') +
      '。这里只分预算，不预设型号或容量。</p>';

    h += '<table class="tool-table budget-table"><thead><tr>' +
      '<th>配件</th><th>占比</th><th>金额</th></tr></thead><tbody>';

    rows.forEach(function (x) {
      h += '<tr><th scope="row">' + LABEL[x.k] + '</th>' +
        '<td><span class="bar"><i style="width:' + Math.round(x.amount / max * 100) + '%"></i></span>' +
        Math.round(x.pct * 100) + '%</td>' +
        '<td class="num">约 ' + fmt10(x.amount) + ' 元</td></tr>';
    });

    if (reserve) {
      h += '<tr class="is-reserved"><th scope="row">显示器与外设</th>' +
        '<td>' + Math.round(reserve / total * 100) + '%</td>' +
        '<td class="num">约 ' + fmt10(reserve) + ' 元</td></tr>';
    }
    h += '</tbody></table>';

    h += '<p class="tool-note-inline">主机部分合计约 ' + fmt10(pool) + ' 元' +
      (reserve ? '，另外留了约 ' + fmt10(reserve) + ' 元给显示器与外设' : '，显示器外设已单独留出') +
      '。上面每一行的占比都是按总预算 ' + fmt(total) + ' 元算的，合计为 100%，单行占比经过四舍五入。' +
      '比例只用于安排预算，不代表当前能买到对应型号或容量；CPU、显卡、内存价格变化快，请按实际成交价自行选型。</p>';

    h += '<div class="tool-actions">' +
      '<button type="button" class="px-btn px-frame px-btn--primary" data-wz-go="2">自己去配 ›</button>' +
      '<button type="button" class="px-btn px-frame" data-wz-go="3" data-wz-sub="psu">算电源瓦数</button></div>' +
      '<p class="tool-hint">不自动挑件。型号、容量和价格都由你选，填好实际报价后再看合计与兼容性。</p>';

    var bag = {};
    rows.forEach(function (x) { bag[x.k] = fmt10(x.amount); });
    window.__WZ_BUDGET__ = bag;
    if (window.__WZ_BUILD__ && window.__WZ_BUILD__.showBudgetHints) window.__WZ_BUILD__.showBudgetHints();

    outEl.innerHTML = h;
    syncHash();
  }

  form.addEventListener('submit', function (ev) { ev.preventDefault(); render(true); });
  budgetEl.addEventListener('change', function () { render(true); });
  /* 打字过程中只重算表格，不动输入框里的字符 */
  budgetEl.addEventListener('input', function () { render(false); });
  useSel.addEventListener('change', function () { render(false); });
  monitorEl.addEventListener('change', function () { render(false); });
  applyHash();
  syncHint();
  render(false);
})();
