/* 装机向导 · 第 3 步：电源功耗估算
   2026-11-09：功耗公式改走 hw-common.js 的 watt()，和配置单页共用一份，
   两边不会再算出两个瓦数；地址栏只改 p 段。 */
(function () {
  'use strict';
  var C = window.HWCommon;
  var HW = window.HW_DATA || {};
  var cpus = HW.cpus || [], gpus = HW.gpus || [], psus = HW.psu || [];
  var form = document.getElementById('psu-form');
  if (!form) return;
  var el = function (id) { return document.getElementById(id); };

  function fill(sel, arr, label, meta) {
    if (!sel) return;
    sel.innerHTML = '<option value="">' + label + '</option>';
    arr.forEach(function (x) {
      var o = document.createElement('option');
      o.value = x.id;
      o.textContent = x.name + (meta ? ' · ' + meta(x) : '');
      sel.appendChild(o);
    });
  }
  fill(el('p-cpu'), cpus, '不选 CPU（按 0W）', function (x) { return x.tdp + 'W · ' + x.socket; });
  fill(el('p-gpu'), gpus, '不选显卡（按 0W）', function (x) { return x.tdp + 'W' + (x.vram ? ' · ' + x.vram + 'GB' : ''); });

  function intval(id, max) {
    var n = Number(el(id) && el(id).value);
    if (!isFinite(n) || n < 0) n = 0;
    return Math.min(max, Math.round(n));
  }

  function calc() {
    var cpu = cpus.filter(function (x) { return x.id === el('p-cpu').value; })[0];
    var gpu = gpus.filter(function (x) { return x.id === el('p-gpu').value; })[0];
    var oc = !!(el('p-oc') && el('p-oc').checked);
    var aio = !!(el('p-aio') && el('p-aio').checked);
    var ram = intval('p-ram', 8), ssd = intval('p-ssd', 8), hdd = intval('p-hdd', 8), fan = intval('p-fan', 12);

    var w = C ? C.watt({
      cpuTdp: cpu ? cpu.tdp : 0,
      gpuTdp: gpu ? gpu.tdp : 0,
      ramSticks: ram, ssd: ssd, hdd: hdd, fans: fan, aio: aio, oc: oc,
      psuRec: (gpu && gpu.psuRec) || 0
    }) : { d: {}, total: 0, rec: 0, formula: 0, vendor: 0, factor: 1.5, step: 50, boost: 1.25 };
    return {
      d: w.d, total: w.total, rec: w.rec, formula: w.formula,
      vendor: w.vendor, cpu: cpu, gpu: gpu, factor: w.factor, step: w.step, oc: oc,
      boost: w.boost, sticks: ram
    };
  }

  function rows(r) {
    var d = r.d;
    var out = [
      ['CPU（标称 × ' + r.boost.toFixed(2) + ' 动态余量）', d.cpu],
      ['显卡标称（TGP）', d.gpu],
      ['主板与 USB 设备', d.mb],
      ['内存 ' + (d.ram ? r.sticks + ' 条' : ''), d.ram],
      ['固态硬盘', d.ssd],
      ['机械硬盘', d.hdd],
      ['机箱风扇', d.fan],
      ['水冷泵', d.aio]
    ];
    return out.filter(function (x) { return x[1] > 0; });
  }

  function ladder(r) {
    /* 2026-11-05（MUSE 执行文件 3.1）：结论只给三档，不铺一整列瓦数。
       真正决定买哪个的是「够不够 + 余量」，三档足够判断。 */
    /* 2026-11-22：三档改成围着建议值取——比建议值小一档、刚好够、大一档。
       以前写死 550 / 650 / 750，配 4090、5090 时三档全是「不够」，看不出该买多大。 */
    var ws = [];
    psus.forEach(function (x) { if (x.watt && ws.indexOf(x.watt) < 0) ws.push(x.watt); });
    ws.sort(function (x, y) { return x - y; });
    if (!ws.length) ws = [550, 650, 750];
    var at = 0;
    while (at < ws.length - 1 && ws[at] < r.rec) at++;
    var from = Math.max(0, Math.min(at - 1, ws.length - 3));
    var list = ws.slice(from, from + 3).map(function (w) { return { watt: w, name: w + 'W' }; });
    var h = '<table class="tool-table psu-ladder"><thead><tr><th>电源</th><th>余量</th><th>判断</th></tr></thead><tbody>';
    list.forEach(function (p) {
      var head = p.watt - r.total;
      var ratio = r.total ? head / r.total : 0;
      /* 低于估算总功耗 = 真的不够；够跑但没到建议值 = 偏紧；否则看余量 */
      var cls = p.watt < r.total ? 'bad' : (p.watt < r.rec ? 'warn' : (ratio < 0.25 ? 'warn' : 'ok'));
      var text = p.watt < r.total ? '不够' : (p.watt < r.rec ? '偏紧' : (ratio < 0.25 ? '刚好够' : '宽裕'));
      h += '<tr class="is-' + cls + '"><th scope="row">' + p.name + '</th>' +
        '<td class="num">' + (head >= 0 ? '+' : '') + head + ' W</td>' +
        '<td>' + text + '</td></tr>';
    });
    h += '</tbody></table>';
    return h;
  }

  function render() {
    var r = calc();
    var empty = !r.cpu && !r.gpu;
    if (empty) {
      /* 空态别放一个 48px 的「—」：看着像计算失败。改成一句「选完这里出什么」。 */
      el('p-out').innerHTML = '<div class="psu-out psu-out--empty">' +
        '<p class="psu-empty">先在上面选 <b>CPU</b> 和 <b>显卡</b>——这两项占了整机功耗的八成。' +
        '选完这里会给出建议额定功率、各件功耗明细，以及「换多大够用」的阶梯表。</p>' +
        '</div>';
      return;
    }
    var h = '<div class="psu-out">' +
      '<div class="psu-num"><span class="psu-num__label ui">建议额定功率</span>' +
      '<span class="psu-num__val">' + r.rec + 'W</span></div>' +
      '<ul class="psu-list">' +
      '<li><span>估算总功耗</span><b>' + r.total + ' W</b></li>';

    rows(r).forEach(function (x) {
      h += '<li><span>' + x[0] + '</span><b>' + x[1] + ' W</b></li>';
    });

    h += '<li><span>算法</span><b>合计 × ' + r.factor.toFixed(2) + '，向上取 ' + r.step + ' 的整数倍</b></li>';
    if (r.vendor) {
      h += '<li><span>显卡厂商公开的整机电源要求</span><b>' + r.vendor + ' W</b></li>';
    }
    h += '</ul>';
    h += '<h3 class="psu-sub ui">换多大够用</h3>' + ladder(r);
    h += '<p class="tool-note-inline">' + (r.vendor
      ? '建议值是「本站估算」和「显卡厂商建议」里较大的那个。'
      : '建议值是估算结果。') +
      '标称功耗不等于瞬时峰值：高端卡会有毫秒级尖峰，ATX 3.1 电源能扛住 200% 的短时冲击，老电源建议多留一档。' +
      '超频、多显卡、外接一堆 USB 设备时还要往上加。</p>' +
      '</div>';
    el('p-out').innerHTML = h;
    syncHash();
  }

  /* 选中的东西写进地址栏：p=cpu,gpu,内存,固态,机械,风扇,水冷0/1,超频0/1
     空值用 - 占位，这样分享出去对方打开就是同一套。只改 p 段。 */
  function syncHash() {
    if (!C) return;
    var ids = ['p-cpu', 'p-gpu', 'p-ram', 'p-ssd', 'p-hdd', 'p-fan'];
    var parts = ids.map(function (id) {
      var n = el(id);
      if (!n) return '-';
      var v = String(n.value || '').trim();
      return v === '' ? '-' : v;
    });
    parts.push(el('p-aio') && el('p-aio').checked ? '1' : '0');
    parts.push(el('p-oc') && el('p-oc').checked ? '1' : '0');
    C.hashSet({ p: parts.join(',') });
  }
  function applyHash() {
    if (!C) return;
    var raw = C.hashGet('p');
    if (!raw) return;
    var p = raw.split(',');
    function setVal(id, v) {
      var n = el(id);
      if (n && v != null && v !== '-') n.value = v;
    }
    setVal('p-cpu', p[0]);
    setVal('p-gpu', p[1]);
    ['p-ram', 'p-ssd', 'p-hdd', 'p-fan'].forEach(function (id, i) { setVal(id, p[i + 2]); });
    if (el('p-aio')) el('p-aio').checked = p[6] === '1';
    if (el('p-oc')) el('p-oc').checked = p[7] === '1';
  }

  form.addEventListener('submit', function (ev) { ev.preventDefault(); render(); });
  ['p-cpu', 'p-gpu', 'p-ram', 'p-ssd', 'p-hdd', 'p-fan', 'p-aio', 'p-oc'].forEach(function (id) {
    var n = el(id);
    if (n) { n.addEventListener('change', render); n.addEventListener('input', render); }
  });

  var copyBtn = el('p-copy');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var url = location.href, hint = el('p-copy-hint');
      function done() { if (hint) { hint.hidden = false; setTimeout(function () { hint.hidden = true; }, 2600); } }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { window.prompt('复制这个链接：', url); });
      } else {
        window.prompt('复制这个链接：', url);
      }
    });
  }

  applyHash();
  render();
})();
