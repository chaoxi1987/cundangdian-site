/* 装机向导 · 公共层
 * 2026-11-09：budget / build / psu / tier 四个工具合并进 tools/build/ 一页三步。
 * 这一层只放「不碰 DOM 的东西」——档位文案、功耗公式、地址栏读写。
 * 原来 wattDetail() 在 build.js、calc() 在 psu.js 各写了一遍功耗，
 * GPU 档位提示在 budget.js 和 build.js 各抄了一遍，全部收到这里，改一处就够了。 */
(function (global) {
  'use strict';
  var HW = global.HW_DATA || {};
  var R = HW.psuRule || {};

  /* ---------- 档位口径 ---------- */
  var CPU_HINT = {
    T1: '入门四核，办公和网游够用', T2: '六核主流，3A 能跑', T3: '六核新一代，甜点区',
    T4: '六核高频或老平台高配', T5: '中高，不吃亏', T6: '八核，剪辑也够',
    T7: '高端，4K 不拖后腿', T8: '旗舰，堆料用'
  };
  var GPU_HINT = {
    T1: '1080p 低画质', T2: '1080p 中画质', T3: '1080p 高画质', T4: '1080p 拉满 / 2K 中',
    T5: '2K 高画质', T6: '2K 拉满', T7: '4K 中高', T8: '4K 拉满'
  };
  var TIER_HINT = { cpu: CPU_HINT, gpu: GPU_HINT };
  var TIER_LABEL = {
    T1: 'T1 · 入门', T2: 'T2 · 主流入门', T3: 'T3 · 主流', T4: 'T4 · 中端',
    T5: 'T5 · 中高', T6: 'T6 · 高', T7: 'T7 · 旗舰', T8: 'T8 · 顶配'
  };
  var TIERS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];

  function tierNum(t) { return t ? Number(String(t).replace('T', '')) || 0 : 0; }
  function fmt(n) { return Math.round(n).toLocaleString('zh-CN'); }
  /* 金额取到 10 元：比例是经验值，精确到个位会给人不该有的准头 */
  function fmt10(n) { return (Math.round(n / 10) * 10).toLocaleString('zh-CN'); }

  /* ---------- 功耗：唯一一份公式 ----------
   * opt = { cpuTdp, gpuTdp, mb, ramSticks, ssd, hdd, fans, aio, oc, psuRec }
   * mb 显式给布尔（配置单里「只选了主板」也算 40W）；不传就按有没有 CPU / 显卡推。
   * 返回值同时满足配置单（total / rec / vendor）和电源页（d.* / boost / factor）两种用法。 */
  function watt(opt) {
    opt = opt || {};
    var boost = (R.cpuBoost || 1.25) * (opt.oc ? 1.15 : 1);
    var factor = (R.factor || 1.5) + (opt.oc ? 0.1 : 0);
    var hasMb = (opt.mb === undefined) ? !!(opt.cpuTdp || opt.gpuTdp) : !!opt.mb;
    var d = {
      cpu: Math.round((Number(opt.cpuTdp) || 0) * boost),
      gpu: Math.round((Number(opt.gpuTdp) || 0) * (R.gpuBoost || 1)),
      mb: hasMb ? (R.mbW || 40) : 0,
      ram: (Number(opt.ramSticks) || 0) * (R.ramW || 3),
      ssd: (Number(opt.ssd) || 0) * (R.ssdW || 5),
      hdd: (Number(opt.hdd) || 0) * (R.hddW || 9),
      fan: (Number(opt.fans) || 0) * (R.fanW || 5),
      aio: opt.aio ? (R.aioW || 15) : 0
    };
    var total = d.cpu + d.gpu + d.mb + d.ram + d.ssd + d.hdd + d.fan + d.aio;
    var step = R.step || 50;
    var formula = Math.max(Math.ceil(total * factor / step) * step, R.minW || 400);
    var vendor = Number(opt.psuRec) || 0;
    return {
      d: d, total: total, formula: formula, vendor: vendor,
      rec: Math.max(formula, vendor), factor: factor, step: step, boost: boost
    };
  }

  /* ---------- 地址栏：四个引擎共用一条多段 hash ----------
   * #s=2&b=6000-aaa-0&c=...&p=...&t=cpu&q=...
   * 旧版每个脚本都整条覆盖 location.hash，合到一页就会互相抹掉；
   * 现在各改各的段（hashSet 只打补丁），旧的单段链接也照样读得出来。 */
  function parse() {
    var h = String(global.location && global.location.hash ? global.location.hash : '').replace(/^#/, '');
    var o = {};
    h.split('&').forEach(function (seg) {
      if (!seg) return;
      var i = seg.indexOf('=');
      var k = i < 0 ? seg : seg.slice(0, i);
      var v = i < 0 ? '' : seg.slice(i + 1);
      try { o[k] = decodeURIComponent(v); } catch (e) { o[k] = v; }
    });
    return o;
  }
  /* 段顺序固定，否则几个脚本依次打补丁时地址栏会来回抖。
     s = 当前步，w = 第 3 步的子面板，b/c/p/t/q = 四个引擎各自的参数 */
  var KEYS = ['s', 'w', 'b', 'c', 'p', 't', 'q'];
  function stringify(o) {
    var seg = [];
    KEYS.forEach(function (k) {
      var v = o[k];
      if (v !== undefined && v !== null && v !== '') seg.push(k + '=' + encodeURIComponent(v));
    });
    Object.keys(o).forEach(function (k) {
      if (KEYS.indexOf(k) < 0 && o[k]) seg.push(k + '=' + encodeURIComponent(o[k]));
    });
    return seg.length ? '#' + seg.join('&') : '';
  }
  /* 2026-11-12（P2-3）：地址栏「静默锁」。
     没有参数直接进 /tools/build/ 时，四个引擎的初始化会立刻把 #s=1&w=psu&c=… 写上去，
     用户看到一串参数只会以为这是分享链接，其实是被默认值填出来的。
     锁住之后初始化不写地址栏，等用户真的动一下（点/按键）再解锁照常同步。
     地址栏本来就有参数（从分享链接进来）时永远不加锁——那条链接得能继续可用。 */
  var LOCK = false;
  function hashLock(on) { LOCK = !!on; }
  function hashSet(patch) {
    var o = parse();
    Object.keys(patch).forEach(function (k) { o[k] = patch[k]; });
    var h = stringify(o);
    if (LOCK) return h;
    if (global.history && global.history.replaceState && global.location) {
      var cur = String(global.location.hash || '');
      if (cur !== h) global.history.replaceState(null, '', global.location.pathname + global.location.search + h);
    }
    return h;
  }
  function hashGet(k) { var o = parse(); return o[k] === undefined ? '' : o[k]; }

  global.HWCommon = {
    HW: HW, R: R,
    CPU_HINT: CPU_HINT, GPU_HINT: GPU_HINT, TIER_HINT: TIER_HINT,
    TIER_LABEL: TIER_LABEL, TIERS: TIERS,
    tierNum: tierNum,
    fmt: fmt, fmt10: fmt10, watt: watt,
    parse: parse, hashGet: hashGet, hashSet: hashSet, hashLock: hashLock
  };
})(window);
