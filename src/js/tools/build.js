/* 装机向导 · 第 2 步：配置单生成器（含分享图）
   2026-11-09：功耗公式与档位文案改走 hw-common.js，地址栏只改 c 段。
   2026-11-25：配件硬冲突联动置灰，当前已选冲突保留并标记。 */
(function () {
  'use strict';
  var C = window.HWCommon;
  var HW = window.HW_DATA || {};
  var R = HW.psuRule || {};
  var form = document.getElementById('build-form');
  if (!form) return;
  var el = function (id) { return document.getElementById(id); };
  var canvas = el('k-canvas'), preview = el('k-preview');

  /* 显卡档位 → 大概能玩到什么程度。和预算分配、天梯页用同一套口径。 */
  var GPU_HINT = (C && C.GPU_HINT) || {};

  var PARTS = [
    { k: 'cpu', label: 'CPU', arr: HW.cpus || [], sel: 'k-cpu', price: 'k-price-cpu',
      meta: function (x) { return x.tdp + 'W'; } },
    { k: 'gpu', label: '显卡', arr: HW.gpus || [], sel: 'k-gpu', price: 'k-price-gpu',
      meta: function (x) { return x.tdp + 'W' + (x.vram ? ' · ' + x.vram + 'GB' : ''); } },
    { k: 'mb', label: '主板', arr: HW.mbs || [], sel: 'k-mb', price: 'k-price-mb',
      meta: function (x) { return x.socket + '·' + x.mem; } },
    { k: 'mem', label: '内存', arr: HW.mem || [], sel: 'k-mem', price: 'k-price-mem' },
    { k: 'ssd', label: '硬盘', arr: HW.ssd || [], sel: 'k-ssd', price: 'k-price-ssd' },
    { k: 'psu', label: '电源', arr: HW.psu || [], sel: 'k-psu', price: 'k-price-psu',
      meta: function (x) { return x.watt + 'W'; } },
    { k: 'cooler', label: '散热', arr: HW.coolers || [], sel: 'k-cooler', price: 'k-price-cooler',
      meta: function (x) { return '约 ' + x.cap + 'W'; } },
    { k: 'case', label: '机箱', arr: HW.cases || [], sel: 'k-case', price: 'k-price-case' }
  ];

  /* ---------------- 硬件来源与核对状态 ----------------
     2026-12-19：把「有没有来源、有没有核对过」摆到选件和配置单上：
       - CPU / 显卡：每条都有官方来源链接，标出「已核对 YYYY-MM」或「未逐条核对」；
       - 电源 / 散热 / 机箱的具体 SKU：标出厂商官方规格核对日期；
       - 其余条目是通用档位，不对应具体在售型号，没有单型号来源可核。 */
  var VERIFIED_RE = /^\d{4}-\d{2}(?:-\d{2})?$/;
  var PHYS_VERIFIED_RE = /^\d{4}-\d{2}-\d{2}$/;
  var SOURCE_NAMES = {};
  (HW.sources || []).forEach(function (s) { if (s && s.url) SOURCE_NAMES[s.url] = s.name || ''; });
  var HOST_NAMES = {
    'www.intel.cn': 'Intel 官方页', 'www.intel.com': 'Intel 官方页',
    'www.amd.com': 'AMD 官方页', 'www.nvidia.cn': 'NVIDIA 官方页', 'www.nvidia.com': 'NVIDIA 官方页',
    'www.asus.com': '华硕官方规格页', 'www.asus.com.cn': '华硕官方规格页',
    'www.sapphiretech.com.cn': '蓝宝石官方规格页', 'www.asrockchina.com': '华擎官方规格页',
    'www.corsair.com': '海盗船官方规格页', 'www.thermalright.com': '利民官方规格页',
    'www.noctua.at': '猫头鹰官方规格页', 'www.coolermaster.com': '酷冷至尊官方规格页',
    'www.jonsbo.com': '乔思伯官方规格页', 'www.fractal-design.com': 'Fractal 官方规格页',
    'www.lian-li.com': '联力官方规格页', 'www.seasonic.com': '海韵官方规格页'
  };
  function isHttpUrl(u) { return /^https?:\/\//i.test(String(u || '')); }
  function verifiedOf(x) {
    var v = String((x && x.verified) || '').trim();
    return VERIFIED_RE.test(v) ? v : '';
  }
  function physicalVerifiedOf(x) {
    var v = String((x && x.physicalVerified) || '').trim();
    return PHYS_VERIFIED_RE.test(v) ? v : '';
  }
  function sourceLabel(url) {
    if (!url) return '';
    if (SOURCE_NAMES[url]) return SOURCE_NAMES[url];
    var host = '';
    try { host = new URL(url).hostname.toLowerCase(); } catch (e) {}
    return HOST_NAMES[host] || (host ? host.replace(/^www\./, '') + ' 官方页' : '官方来源');
  }
  function provenanceOf(p, x) {
    var links = [], seen = {};
    function addLink(url) {
      if (!isHttpUrl(url) || seen[url]) return;
      seen[url] = true;
      links.push({ url: url, label: sourceLabel(url) });
    }
    if (!x) return null;
    if (p.k === 'cpu' || p.k === 'gpu') {
      var v = verifiedOf(x);
      addLink(x.source);
      if (isHttpUrl(x.physicalSource) && x.physicalSource !== x.source) addLink(x.physicalSource);
      return {
        state: v ? 'ok' : 'plain',
        status: v ? '已核对 ' + v : '未逐条核对',
        note: v ? '已对照厂商来源页核对过本站数值' : '有厂商来源链接，但还没逐条复核',
        links: links
      };
    }
    if (x.specific === true) {
      var pv = physicalVerifiedOf(x);
      addLink(x.physicalSource);
      addLink(x.source);
      return {
        state: pv ? 'ok' : 'plain',
        status: pv ? '官方规格已核对 ' + pv : '未标核对日期',
        note: pv ? '尺寸 / 接口等物理规格已按厂商官方规格页核对' : '具体型号，但物理规格还没标核对日期',
        links: links
      };
    }
    return {
      state: 'generic',
      status: '通用档位',
      note: '不绑定具体在售型号，没有单型号官方来源可核；只按档位 / 规格类型参与检查',
      links: links
    };
  }
  function provenanceStats() {
    var st = { total: 0, concrete: 0, sourced: 0, verified: 0, generic: 0 };
    PARTS.forEach(function (p) {
      p.arr.forEach(function (x) {
        st.total++;
        if (p.k === 'cpu' || p.k === 'gpu' || x.specific === true) {
          st.concrete++;
          if (isHttpUrl(x.source) || isHttpUrl(x.physicalSource)) st.sourced++;
          if (verifiedOf(x) || physicalVerifiedOf(x)) st.verified++;
        } else {
          st.generic++;
        }
      });
    });
    return st;
  }

  /* ---------------- 填下拉 ----------------
     2026-12-12：电源 / 机箱 / 散热里不带 specific 的是「通用档位」——不是任何一款在售型号，
     没有厂商官方尺寸可核。在选项上直接标出来，别让人以为这些已经核过了。
     2026-12-19：CPU / 显卡标出核对状态，具体 SKU 标出官方规格核对日期；
     主板 / 内存 / 硬盘本身就是通用档位，来源区统一说明，不在每个选项重复标。 */
  var GENERIC_PARTS = { psu: 1, 'case': 1, cooler: 1 };
  PARTS.forEach(function (p) {
    var sel = el(p.sel);
    if (!sel) return;
    sel.innerHTML = '<option value="">（不选）</option>';
    p.arr.forEach(function (x) {
      var o = document.createElement('option');
      o.value = x.id;
      o.textContent = x.name + (p.meta ? ' · ' + p.meta(x) : '');
      if (p.k === 'cpu' || p.k === 'gpu') {
        o.textContent += x.verified ? ' · 已核对 ' + x.verified : ' · 未逐条核对';
      } else if (GENERIC_PARTS[p.k] && x.specific !== true) o.textContent += ' · 通用';
      else if (GENERIC_PARTS[p.k] && x.specific === true) {
        o.textContent += x.physicalVerified ? ' · 已核对 ' + x.physicalVerified : ' · 未标核对日期';
      }
      o.wzBaseLabel = o.textContent;
      o.wzPhysicalNote = x.physicalNote || '';
      if (o.wzPhysicalNote) o.title = o.wzPhysicalNote;
      sel.appendChild(o);
    });
  });

  /* 数量与清除按钮只创建一次；更新时只改文字和 hidden，不碰用户选值。 */
  PARTS.forEach(function (p) {
    var sel = el(p.sel), pick = sel && sel.parentNode;
    if (!pick || pick.className !== 'kit-pick') return;
    var foot = document.createElement('div');
    foot.className = 'kit-pick__foot';
    p.countNode = document.createElement('span');
    p.countNode.className = 'kit-pick__count';
    p.countNode.id = 'k-count-' + p.k;
    /* 2026-12-12：电源行就地显示「当前配置建议额定多少瓦」，只读展示、不替人做选择。
       算法仍是 hw-common.js 的 watt()，和下方检查、电源页三处同一个数。 */
    if (p.k === 'psu') {
      p.needNode = document.createElement('span');
      p.needNode.className = 'kit-pick__need';
      p.needNode.id = 'k-need-psu';
      p.needNode.hidden = true;
    }
    p.clearNode = document.createElement('button');
    p.clearNode.type = 'button';
    p.clearNode.className = 'kit-pick__clear';
    p.clearNode.textContent = '清除冲突选择';
    p.clearNode.hidden = true;
    p.clearNode.setAttribute('aria-label', '清除当前冲突的' + p.label + '选择');
    if (p.needNode) foot.appendChild(p.needNode);
    foot.appendChild(p.countNode);
    foot.appendChild(p.clearNode);
    pick.appendChild(foot);
    p.clearNode.addEventListener('click', function () {
      sel.value = '';
      var status = el('k-pick-status');
      if (status) status.textContent = '已清除' + p.label + '，其他选件和已填价格未改动。';
      update();
      sel.focus();
    });
  });

  function find(arr, id) {
    for (var i = 0; i < arr.length; i++) if (String(arr[i].id) === String(id)) return arr[i];
    return null;
  }
  function num(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function fmt(n) { return C ? C.fmt(n) : String(Math.round(n)); }
  function tierNum(t) { return C ? C.tierNum(t) : 0; }

  function state() {
    var s = { name: el('k-name').value.trim() || '我的配置单', parts: {}, prices: {}, has: 0 };
    PARTS.forEach(function (p) {
      var v = find(p.arr, el(p.sel).value);
      s.parts[p.k] = v;
      s.prices[p.k] = num(el(p.price).value);
      if (v) s.has++;
    });
    return s;
  }

  /* ---------------- 功耗 ----------------
     公式本身在 hw-common.js 的 watt()，这里只负责把「八件配件」翻译成它的输入。
     电源页的 calc() 调的是同一个函数，不会两边算出两个瓦数。 */
  function wattDetail(s) {
    var p = s.parts;
    if (!C) return { total: 0, formula: 0, vendor: 0, rec: 0 };
    return C.watt({
      cpuTdp: p.cpu ? p.cpu.tdp : 0,
      gpuTdp: p.gpu ? p.gpu.tdp : 0,
      mb: !!(p.mb || p.cpu || p.gpu),
      ramSticks: p.mem ? (p.mem.sticks || 2) : 0,
      ssd: (p.ssd && p.ssd.kind !== 'hdd') ? 1 : 0,
      hdd: (p.ssd && p.ssd.kind === 'hdd') ? 1 : 0,
      fans: (p.cooler && p.cooler.kind !== 'aio') ? 1 : 0,
      aio: !!(p.cooler && p.cooler.kind === 'aio'),
      psuRec: (p.gpu && p.gpu.psuRec) || 0
    });
  }
  var powerOf = wattDetail;

  /* ---------------- 物理兼容（有真实字段才判定） ----------------
     数据契约：显卡 lengthMm、散热 heightMm、机箱 maxGpuMm / maxCoolerMm；
     电源 form（ATX / SFX / SFX-L 等）与 lengthMm、机箱 psuForms 与 maxPsuMm；
     显卡 powerConnectors 与电源 connectors 都可填 pcie6pin / pcie8pin / 12vhpwr 数量。
     通用型号没有可靠尺寸，所以字段缺失只提示待核对，不猜值、不判兼容、不硬禁选。 */
  var POWER_CONNECTORS = ['pcie6pin', 'pcie8pin', '12vhpwr'];
  function psuForms(x) {
    var v = x && (x.psuForms || x.psuForm);
    if (!v) return [];
    return (Array.isArray(v) ? v : [v]).map(function (s) {
      return String(s).toUpperCase().replace(/\s+/g, '');
    }).filter(Boolean);
  }
  function physicalChecks(s) {
    var p = s.parts, out = [];
    function add(keys, label, hard, pending) {
      if (hard || pending.length) out.push({ keys: keys, label: label, hard: hard, pending: pending });
    }
    function sizePair(a, b, aKey, bKey, aName, bName, keys, label, badLabel) {
      var av = num(a[aKey]), bv = num(b[bKey]), pending = [];
      if (!av) pending.push(aName);
      if (!bv) pending.push(bName);
      var hard = av && bv && av > bv ? {
        label: badLabel, detail: aName + ' ' + av + 'mm，' + bName + '只有 ' + bv + 'mm'
      } : null;
      add(keys, label, hard, pending);
    }
    if (p.gpu && p['case']) {
      sizePair(p.gpu, p['case'], 'lengthMm', 'maxGpuMm', '显卡长度', '机箱显卡限长',
        ['gpu', 'case'], '显卡与机箱', '显卡装不下');
    }
    if (p.cooler && p['case']) {
      sizePair(p.cooler, p['case'], 'heightMm', 'maxCoolerMm', '散热器高度', '机箱散热限高',
        ['cooler', 'case'], '散热与机箱', '散热器装不下');
    }
    if (p.psu && p['case']) {
      var pf = p.psu.form ? String(p.psu.form).toUpperCase().replace(/\s+/g, '') : '';
      var supported = psuForms(p['case']), pending = [];
      if (!pf) pending.push('电源规格');
      if (!supported.length) pending.push('机箱支持电源规格');
      var formBad = pf && supported.length && supported.indexOf(pf) === -1 ? {
        label: '电源规格不符', detail: '这是 ' + pf + ' 电源，机箱只支持 ' + supported.join(' / ')
      } : null;
      add(['psu', 'case'], '电源与机箱规格', formBad, pending);
      sizePair(p.psu, p['case'], 'lengthMm', 'maxPsuMm', '电源长度', '机箱电源限深',
        ['psu', 'case'], '电源与机箱深度', '电源装不下');
    }
    if (p.gpu && p.psu) {
      var req = p.gpu.powerConnectors, has = p.psu.connectors;
      var missing = [], hard = null, specified = false;
      if (!req || typeof req !== 'object' || Array.isArray(req)) {
        missing.push('显卡供电接口');
      } else {
        POWER_CONNECTORS.forEach(function (key) {
          if (!Object.prototype.hasOwnProperty.call(req, key)) return;
          specified = true;
          var need = req[key];
          if (!isFinite(Number(need)) || Number(need) < 0 || Math.floor(Number(need)) !== Number(need)) {
            missing.push('显卡 ' + key + ' 接口数量'); return;
          }
          if (!has || !Object.prototype.hasOwnProperty.call(has, key)) {
            missing.push('电源 ' + key + ' 接口数量'); return;
          }
          var got = Number(has[key]);
          if (!isFinite(got) || got < 0 || Math.floor(got) !== got) {
            missing.push('电源 ' + key + ' 接口数量'); return;
          }
          if (!hard && got < Number(need)) hard = {
            label: '显卡供电接口不足',
            detail: '显卡需要 ' + need + ' 个 ' + key + '，电源只有 ' + got + ' 个；不默认使用转接线'
          };
        });
        if (!specified) missing.push('显卡供电接口');
      }
      add(['gpu', 'psu'], '显卡与电源接口', hard, missing);
    }
    return out;
  }

  /* 把候选件临时放进配置副本里检查，绝不改动用户当前选择。 */
  function physicalIssue(k, x, s) {
    if (!x || ['gpu', 'cooler', 'psu', 'case'].indexOf(k) === -1) return { hard: null, pending: false };
    var probe = { parts: {}, has: s.has };
    Object.keys(s.parts).forEach(function (key) { probe.parts[key] = s.parts[key]; });
    probe.parts[k] = x;
    var hard = null, pending = false;
    physicalChecks(probe).forEach(function (check) {
      if (check.keys.indexOf(k) === -1) return;
      if (!hard && check.hard) hard = check.hard;
      if (check.pending.length) pending = true;
    });
    return { hard: hard, pending: pending };
  }

  /* 当前配置缺哪些物理字段；只列已选件之间的配对，不拿未选配件凑提示。 */
  function physicalPendingList(s) {
    return physicalChecks(s).filter(function (check) {
      return check.pending && check.pending.length;
    }).map(function (check) {
      return { label: check.label, keys: check.keys, missing: check.pending.slice() };
    });
  }

  /* 待核对清单：写清缺项，并给已核验具体型号的官方规格入口。 */
  function renderPhysicalPending(s) {
    var box = el('k-physical-pending'), list = el('k-physical-list');
    if (!box || !list) return;
    var pending = physicalPendingList(s);
    list.textContent = '';
    pending.forEach(function (item) {
      var li = document.createElement('li'), sources = [], seen = {};
      item.keys.forEach(function (key) {
        var x = s.parts[key];
        if (!x || !x.physicalSource || seen[x.physicalSource]) return;
        seen[x.physicalSource] = true;
        var part = null;
        PARTS.forEach(function (p) { if (p.k === key) part = p; });
        sources.push({ url: x.physicalSource, label: (part ? part.label : key) + '官方规格', verified: x.physicalVerified || '' });
      });
      li.textContent = item.label + '：缺 ' + item.missing.join('、') + '。';
      /* 2026-12-12：如果是「通用档位」缺尺寸，说明这是正常的——通用条目不指向哪一款在售型号，
         本来就没有厂商官方尺寸可核，不用去查证；只有带具体型号的条目才值得按官方页核对。 */
      var generic = 0, specificPart = 0;
      item.keys.forEach(function (key) {
        var x = s.parts[key];
        if (!x) return;
        if (x.specific === true) specificPart++; else generic++;
      });
      if (generic && !specificPart) {
        li.appendChild(document.createTextNode('（选的是通用档位，本来就没有具体型号的尺寸可核，不必去查；要按尺寸做硬判断请换带具体型号的条目。）'));
      } else if (generic) {
        li.appendChild(document.createTextNode('（其中通用档位那条没有尺寸可核；带具体型号的请按官方规格页核对。）'));
      }
      if (sources.length) {
        var links = document.createElement('span');
        links.className = 'kit-physical__links';
        sources.forEach(function (source, index) {
          if (index) links.appendChild(document.createTextNode(' · '));
          var a = document.createElement('a');
          a.href = source.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = source.label + (source.verified ? '（' + source.verified + ' 核对）' : '');
          if (source.verified) a.title = '物理数据核对于 ' + source.verified;
          links.appendChild(a);
        });
        li.appendChild(links);
      }
      list.appendChild(li);
    });
    box.hidden = pending.length === 0;
  }

  function optionCounts(s, w) {
    var out = {};
    PARTS.forEach(function (p) {
      var available = 0, pending = 0;
      p.arr.forEach(function (x) {
        if (compatIssue(p.k, x, s, w)) return;
        available++;
        if (physicalIssue(p.k, x, s).pending) pending++;
      });
      out[p.k] = { total: p.arr.length, available: available, blocked: p.arr.length - available, pending: pending };
    });
    return out;
  }

  /* 2026-11-25：硬冲突统一在这里判定，下拉置灰与下方检查共用，避免两套口径。
     只使用硬件库已有字段：接口、内存类型、板型、散热能力、电源功率与已填物理数据。
     BIOS / 超频等仍属提醒，不禁选；缺物理数据只提示待核对。 */
  function compatIssue(k, x, s, w) {
    var p = s.parts;
    if (!x) return null;
    if (k === 'cpu' && p.mb && x.socket && p.mb.socket && x.socket !== p.mb.socket) {
      return { label: '接口不符', detail: 'CPU 接口 ' + x.socket + '，已选主板是 ' + p.mb.socket };
    }
    if (k === 'mb' && p.cpu && x.socket && p.cpu.socket && x.socket !== p.cpu.socket) {
      return { label: '接口不符', detail: '主板接口 ' + x.socket + '，已选 CPU 是 ' + p.cpu.socket };
    }
    if (k === 'mb' && p['case']) {
      var caseForm = p['case'].form, boardForm = x.form;
      if (caseForm === 'ITX' && boardForm !== 'ITX') {
        return { label: '板型不符', detail: boardForm + ' 主板装不进已选 ITX 机箱' };
      }
      if (caseForm === 'M-ATX' && boardForm === 'ATX') {
        return { label: '板型不符', detail: 'ATX 主板装不进已选 MATX 机箱' };
      }
    }
    if (k === 'mem' && p.mb && x.mem && p.mb.mem && x.mem !== p.mb.mem) {
      return { label: '内存不符', detail: '这是 ' + x.mem + '，已选主板只支持 ' + p.mb.mem };
    }
    if (k === 'case' && p.mb) {
      var cf = x.form, mf = p.mb.form;
      if (cf === 'ITX' && mf !== 'ITX') {
        return { label: '板型不符', detail: 'ITX 机箱放不进 ' + mf + ' 主板' };
      }
      if (cf === 'M-ATX' && mf === 'ATX') {
        return { label: '板型不符', detail: 'MATX 机箱放不进 ATX 主板' };
      }
    }
    if (k === 'cooler' && p.cpu) {
      var full = p.cpu.maxW || p.cpu.tdp;
      if (x.cap < full * 0.75) {
        return { label: '散热不足', detail: '散热约 ' + x.cap + 'W，CPU 满载约 ' + full + 'W' };
      }
    }
    if (k === 'psu') {
      var rec = (w || wattDetail(s)).rec;
      if (x.watt < rec) {
        return { label: '功率不足', detail: '电源 ' + x.watt + 'W，当前配置估算需 ' + rec + 'W' };
      }
    }
    return physicalIssue(k, x, s).hard;
  }

  /* 只改现有 option，不重建下拉，也不自动清空或替换用户已经选中的型号。
     当前已选件若变得不兼容，保留为可选并标「当前不兼容」，交由下方检查报错。 */
  function syncOptionStates(s, w) {
    var counts = optionCounts(s, w);
    PARTS.forEach(function (p) {
      var sel = el(p.sel);
      if (!sel) return;
      Array.prototype.forEach.call(sel.options, function (opt) {
        if (!opt.value) return; // 「（不选）」永远可用
        var x = find(p.arr, opt.value);
        var issue = compatIssue(p.k, x, s, w);
        var pending = !issue && physicalIssue(p.k, x, s).pending;
        var current = opt.selected && !!issue;
        opt.disabled = !!issue && !current;
        opt.classList.toggle('is-current-conflict', current);
        opt.textContent = opt.wzBaseLabel + (issue ? ' · ' + (current ? '当前不兼容' : issue.label) : '');
        var note = opt.wzPhysicalNote ? opt.wzPhysicalNote.replace(/[。；;\s]+$/, '') : '';
        opt.title = [note, issue ? issue.detail : '',
          pending ? '物理数据缺失，需按商品详情核对' : ''].filter(Boolean).join('；');
      });
    });
    syncPickHelp(s, w, counts);
  }

  function syncPickHelp(s, w, counts) {
    PARTS.forEach(function (p) {
      var stat = counts[p.k];
      if (p.countNode && stat) {
        p.countNode.textContent = (stat.available === stat.total ? stat.total : stat.available + ' / ' + stat.total) +
          ' 项通过现有检查' + (stat.pending ? ' · 其中 ' + stat.pending + ' 项缺尺寸数据' : '');
        p.countNode.setAttribute('data-available', String(stat.available));
        p.countNode.setAttribute('data-total', String(stat.total));
        p.countNode.setAttribute('data-pending', String(stat.pending));
        p.countNode.classList.toggle('is-pending', stat.pending > 0);
        p.countNode.title = '只按接口、板型、散热、功率和已填物理数据判断；待核对项目没有排除。';
      }
      if (!p.clearNode) return;
      var issue = compatIssue(p.k, s.parts[p.k], s, w);
      p.clearNode.hidden = !issue;
      p.clearNode.title = issue ? issue.detail : '';
      /* 2026-12-12：电源行就地显示当前配置算出来的建议额定功率，只读展示，不替人挑电源。
         与下方检查、第 3 步电源页同一份 watt()，三处不会给出两个数。 */
      if (p.needNode) {
        var need = w || wattDetail(s);
        var picked = s.parts.psu;
        var rec = need.rec || 0;
        /* 两个大头（CPU、显卡）都选齐了才算得出有意义的建议值：
           只选 CPU 时 watt() 会落在 400W 下限上，那是兜底不是建议，不显示。 */
        var ready = !!(s.parts.cpu && s.parts.gpu);
        var text = '';
        if (ready && rec && !picked) {
          text = '当前配置建议额定 ≥ ' + rec + 'W';
        } else if (ready && rec && picked) {
          text = picked.watt >= rec
            ? '选的是 ' + picked.watt + 'W，够 ' + rec + 'W'
            : '选的是 ' + picked.watt + 'W，偏小（建议 ≥ ' + rec + 'W）';
        }
        p.needNode.hidden = !text;
        p.needNode.textContent = text;
        p.needNode.classList.toggle('is-short', !!(text && picked && rec && picked.watt < rec));
      }
    });
  }

  /* 2026-11-22：会出现「新 CPU + 老芯片组、出厂 BIOS 不认」的组合 */
  function biosRisk(c, m) {
    c = String(c); m = String(m);
    if (/^i[3579]-1[34]\d{3}/.test(c) && /^(h610m|h610m-d5|b660m|z690)$/.test(m)) return true;
    if (/^r\d-9\d{3}/.test(c) && /^(a620m|b650m|b650|b650e|b650i|x670e)$/.test(m)) return true;
    if (/^r\d-5(500|600|700x|700x3d|800x3d)$/.test(c) && /^(a520m|b550m|b550|b550i)$/.test(m)) return true;
    return false;
  }

  /* ---------------- 检查 ---------------- */
  function checks(s) {
    var out = [], p = s.parts, bad = 0;
    function push(cls, text) { out.push({ cls: cls, text: text }); if (cls === 'bad') bad++; }

    if (compatIssue('cpu', p.cpu, s)) {
      push('bad', '接口对不上：CPU 是 ' + p.cpu.socket + '，主板是 ' + p.mb.socket + '，装不上');
    }
    if (compatIssue('mem', p.mem, s)) {
      push('bad', '内存对不上：主板只吃 ' + p.mb.mem + '，选的是 ' + p.mem.mem);
    }
    if (p['case'] && p.mb) {
      var cf = p['case'].form, mf = p.mb.form;
      if (cf === 'ITX' && mf !== 'ITX') push('bad', '机箱装不下：' + p['case'].name + ' 放不进 ' + mf + ' 主板');
      else if (cf === 'M-ATX' && mf === 'ATX') push('bad', '机箱装不下：MATX 中塔放不进 ATX 大板');
    }
    /* 2026-11-22：散热按满载功耗判断（Intel 取 PL2、AMD 取 PPT，数据里的 maxW），
       不再按标称 TDP——i7-13700 标称 65W、满载约 219W，按标称算会把下压式风冷判成够用。
       电源公式不动（check.cjs 有冻结基线，且 ×1.5 已留余量）。 */
    if (p.cooler && p.cpu) {
      var full = p.cpu.maxW || p.cpu.tdp;
      if (p.cooler.cap < full * 0.75) {
        push('bad', '散热压不住：' + p.cooler.name + ' 约 ' + p.cooler.cap + 'W，CPU 满载约 ' + full + 'W');
      } else if (p.cooler.cap < full) {
        push('warn', '散热余量偏小：CPU 满载约 ' + full + 'W，满载会吵或降频，建议上一档');
      }
    }
    /* 2026-11-22：没核显的 CPU（型号带 F、锐龙 5000、7500F）不装显卡点不亮 */
    if (p.cpu && p.cpu.igpu === false && !p.gpu) {
      push('bad', p.cpu.name + ' 没有核显，不装显卡开不了机');
    }
    /* 2026-11-22：老芯片组配新 CPU，出厂 BIOS 可能不认 */
    if (p.cpu && p.mb && biosRisk(p.cpu.id, p.mb.id)) {
      push('warn', '这块主板的出厂 BIOS 可能还不认 ' + p.cpu.name + '：买前问商家是否已升级 BIOS，或选带免 CPU 刷 BIOS 功能的型号');
    }
    /* 2026-11-22：Intel 带 K 的 CPU 只有 Z 系主板能超频，配 B / H 板多花的钱用不上 */
    if (p.cpu && p.mb && p.cpu.brand === 'Intel' && /K$/.test(String(p.cpu.name).trim()) && !/^z/.test(String(p.mb.id))) {
      push('warn', p.cpu.name + ' 配 ' + p.mb.name + ' 不能超频：不打算超频可以换不带 K 的型号省点钱，要超频就换 Z 系主板');
    }
    /* 2026-11-22：单条内存跑不了双通道 */
    if (p.mem && p.mem.sticks === 1) {
      push('warn', '单条内存没有双通道，游戏帧数和核显性能会掉一截，建议换成两条一套');
    }

    if (!s.has) {
      push('warn', '还没选配件，选完会自动检查兼容性');
    } else {
      var missing = [];
      PARTS.forEach(function (x) { if (!p[x.k]) missing.push(x.label); });
      if (missing.length) push('warn', '还差 ' + missing.length + ' 项：' + missing.join('、'));
      var d = Math.abs(tierNum(p.cpu && p.cpu.tier) - tierNum(p.gpu && p.gpu.tier));
      if (!p.cpu || !p.gpu) push('warn', 'CPU 和显卡都选上才能判断均衡度');
      else if (d >= 3) push('warn', (tierNum(p.cpu.tier) < tierNum(p.gpu.tier) ? 'CPU 偏弱' : '显卡偏弱') + '（差 ' + d + ' 档）');
      else push('ok', 'CPU 与显卡档位基本均衡');
      /* 这套能玩到什么程度——配置单上最该有、也最常被漏掉的一句。 */
      if (p.gpu && GPU_HINT[p.gpu.tier]) {
        push('ok', p.gpu.name + '：' + GPU_HINT[p.gpu.tier] + '（按本站档位估）');
      }
    }

    var w = wattDetail(s);
    if (!p.psu) {
      if (s.has) push('warn', '还没选电源，估算需要 ' + w.rec + 'W');
    } else if (p.psu.watt < w.rec) {
      push('bad', '电源偏小：选的是 ' + p.psu.watt + 'W，估 ' + w.rec + 'W');
    } else if (p.psu.watt < w.formula) {
      push('warn', '电源够用但没余量，估 ' + w.formula + 'W / 厂商建议 ' + (w.vendor || '—') + 'W');
    } else {
      push('ok', '电源 ' + p.psu.watt + 'W 够用');
    }
    /* 显卡厂商自己给的电源下限，比按公式算的更保守，按它兜底 */
    if (p.gpu && p.gpu.psuRec && p.psu && p.psu.watt < p.gpu.psuRec) {
      push('warn', '显卡厂商公开的电源要求 ≥ ' + p.gpu.psuRec + 'W，现在选的是 ' + p.psu.watt + 'W');
    }

    /* 尺寸、电源规格与供电接口：有数据才判硬冲突，缺数据统一提醒待核对。 */
    physicalChecks(s).forEach(function (check) {
      if (check.hard) push('bad', check.hard.label + '：' + check.hard.detail);
    });
    if (physicalPendingList(s).length) {
      push('warn', '物理数据待核对：下方已列出缺项与官方规格入口；缺数据不等于兼容。');
    }

    var noPrice = PARTS.filter(function (x) { return p[x.k] && !s.prices[x.k]; }).length;
    if (s.has && noPrice) push('warn', '价格未填 ' + noPrice + ' 项：合计只算已填价格');

    return { list: out, bad: bad, total: w.total };
  }

  function totalPrice(s) {
    var t = 0, n = 0;
    /* 取消选择后，输入框里留下的旧价格不能继续算进这套配置。 */
    PARTS.forEach(function (p) {
      if (s.parts[p.k] && s.prices[p.k]) { t += s.prices[p.k]; n++; }
    });
    return { sum: t, any: n > 0, n: n };
  }

  /* ---------------- 配置结果摘要 ----------------
     预算页可能给显示器与外设留了钱，这里只跟「主机预算池」比，不拿总预算虚报差额。 */
  function readHostBudget() {
    var out = el('b-out');
    if (!out) return null;
    var totalRaw = out.getAttribute('data-total');
    var poolRaw = out.getAttribute('data-host-pool');
    if (totalRaw === null || poolRaw === null) return null;
    var total = Number(totalRaw);
    var pool = Number(poolRaw);
    if (!isFinite(total) || !isFinite(pool) || total <= 0 || pool < 0 || pool > total) return null;
    return { total: total, pool: pool, reserved: out.getAttribute('data-monitor-reserved') === '1' };
  }

  function configSummary(s, price, bad, budget) {
    var missing = Math.max(0, s.has - price.n);
    var complete = s.has > 0 && missing === 0;
    var delta = price.any && budget ? price.sum - budget.pool : NaN;
    var deltaState = 'none';
    var deltaText = '—';
    if (isFinite(delta)) {
      if (!complete) deltaState = 'partial';
      else if (Math.abs(delta) < 0.5) deltaState = 'equal';
      else deltaState = delta > 0 ? 'over' : 'under';
      if (deltaState === 'equal') deltaText = '持平';
      else if (deltaState === 'over') deltaText = '超 ' + fmt(Math.abs(delta)) + ' 元';
      else if (deltaState === 'under') deltaText = '差 ' + fmt(Math.abs(delta)) + ' 元';
    }

    var priceNote = !price.any ? '还没有填价格' :
      (complete ? '已选 ' + s.has + ' 项，价格齐全' : '只算已填的 ' + price.n + ' / ' + s.has + ' 项');
    var missingNote = missing ? '补齐后再看完整差额' : (s.has ? '已选配件价格齐全' : '选好配件后再填价格');
    var deltaNote = !budget ? '先在上方填写总预算' :
      ((budget.reserved ? '已扣显示器与外设预留，' : '按完整总预算，') + '按 ' + fmt(budget.pool) + ' 元主机预算比较');
    if (price.any && !complete && budget) deltaNote += '；只算已填价';
    var badNote = bad ? '先处理下方标出的装不上问题' : '按当前已选件判断，未发现硬冲突';
    var note = '价格由你填写；缺价时合计与差额只按已填价格计算。';
    if (price.any && !complete) note = '目前只填了 ' + price.n + ' / ' + s.has + ' 项价格，差额不是整套配置的最终结果。';
    else if (complete && budget && budget.reserved) note = '已按扣掉显示器与外设预留的主机预算比较；价格变化请以实际成交价为准。';

    return {
      price: price.any ? fmt(price.sum) + ' 元' : '—', priceNote: priceNote,
      delta: deltaText, deltaNote: deltaNote, deltaState: deltaState,
      missing: missing + ' 项', missingNote: missingNote,
      bad: bad + ' 处', badNote: badNote, note: note
    };
  }

  function renderSummary(s, price, bad) {
    var box = el('k-summary');
    if (!box) return;
    var x = configSummary(s, price, bad, readHostBudget());
    var value = el('k-sum-delta');
    if (value) value.className = 'k-summary__value is-' + x.deltaState;
    el('k-sum-price').textContent = x.price;
    el('k-sum-price-note').textContent = x.priceNote;
    el('k-sum-delta').textContent = x.delta;
    el('k-sum-delta-note').textContent = x.deltaNote;
    el('k-sum-missing').textContent = x.missing;
    el('k-sum-missing-note').textContent = x.missingNote;
    el('k-sum-bad').textContent = x.bad;
    el('k-sum-bad-note').textContent = x.badNote;
    el('k-summary-note').textContent = x.note;
    box.setAttribute('data-priced', String(price.n));
    box.setAttribute('data-selected', String(s.has));
    box.setAttribute('data-missing', String(Math.max(0, s.has - price.n)));
    box.setAttribute('data-bad', String(bad));
    box.setAttribute('data-delta-state', x.deltaState);
  }

  function renderProvenance(s) {
    var summary = el('k-prov-summary'), list = el('k-prov-list');
    if (!summary || !list) return;
    var st = provenanceStats();
    summary.textContent = '当前硬件库共 ' + st.total + ' 条：' + st.concrete + ' 条为具体型号 / 规格，其中 ' +
      st.sourced + ' 条附厂商来源链接、' + st.verified + ' 条标注了最近核对日期；' + st.generic +
      ' 条为通用档位（不绑定具体型号，没有单型号官方来源）。';
    list.textContent = '';
    var picked = PARTS.filter(function (p) { return !!s.parts[p.k]; });
    if (!picked.length) {
      var empty = document.createElement('li');
      empty.className = 'kit-provenance__empty';
      empty.textContent = '还没有选配件：每选一件，这里就列出它的来源链接和核对状态。';
      list.appendChild(empty);
      return;
    }
    picked.forEach(function (p) {
      var x = s.parts[p.k];
      var info = provenanceOf(p, x);
      if (!info) return;
      var li = document.createElement('li');
      var head = document.createElement('span');
      head.className = 'kit-prov__head';
      var name = document.createElement('span');
      name.className = 'kit-prov__name';
      name.textContent = p.label + '：' + x.name;
      var tag = document.createElement('span');
      tag.className = 'kit-prov__tag' + (info.state === 'ok' ? ' is-ok' : '');
      tag.textContent = info.status;
      head.appendChild(name);
      head.appendChild(tag);
      li.appendChild(head);
      var meta = document.createElement('span');
      meta.className = 'kit-prov__meta';
      meta.appendChild(document.createTextNode(info.note));
      if (info.links.length) {
        meta.appendChild(document.createTextNode(' · 来源：'));
        info.links.forEach(function (link, index) {
          if (index) meta.appendChild(document.createTextNode(' / '));
          var a = document.createElement('a');
          a.href = link.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = link.label;
          meta.appendChild(a);
        });
      }
      li.appendChild(meta);
      list.appendChild(li);
    });
  }

  /* ---------------- 画分享图 ---------------- */
  var FONT = 'FusionPixel, "Microsoft YaHei", monospace';
  function cssv(name, fb) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fb;
    } catch (e) { return fb; }
  }

  function draw() {
    if (!canvas || !canvas.getContext) return;
    var s = state();
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    var bg = cssv('--bg', '#dce6e2'), ink = cssv('--fg', '#22333a'),
      sub = cssv('--muted', '#46595f'), acc = cssv('--accent', '#24706c'),
      card = cssv('--card', '#fbf8ec');

    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = acc;
    ctx.fillRect(0, 0, W, 10); ctx.fillRect(0, H - 10, W, 10);
    ctx.fillRect(0, 0, 10, H); ctx.fillRect(W - 10, 0, 10, H);

    ctx.textAlign = 'left';
    ctx.fillStyle = acc;
    ctx.font = '30px ' + FONT;
    ctx.fillText('PC GAME BUILD · 配置单', 56, 94);
    /* 右上角盖日期：询价单没日期，店家会按旧的价报 */
    var now = new Date();
    var pad2 = function (n) { return String(n).padStart(2, '0'); };
    ctx.textAlign = 'right';
    ctx.fillStyle = sub; ctx.font = '26px ' + FONT;
    ctx.fillText(now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()), W - 56, 94);
    ctx.textAlign = 'left';
    /* 标题按实际宽度缩字号，中英混排按字数截会截得太早 */
    var titleSizes = [62, 56, 50, 44, 38, 32];
    var titleFs = titleSizes[titleSizes.length - 1];
    for (var ti = 0; ti < titleSizes.length; ti++) {
      ctx.font = titleSizes[ti] + 'px ' + FONT;
      if (ctx.measureText(s.name).width <= W - 112) { titleFs = titleSizes[ti]; break; }
    }
    ctx.fillStyle = ink;
    ctx.font = titleFs + 'px ' + FONT;
    var title = s.name;
    while (ctx.measureText(title).width > W - 112 && title.length > 2) title = title.slice(0, -1);
    if (title !== s.name) title = title.slice(0, -1) + '…';
    ctx.fillText(title, 56, 184);
    ctx.fillStyle = sub; ctx.fillRect(56, 214, W - 112, 4);
    /* 一行「这套能玩到什么程度」：比价格更能说明这张单子的水平 */
    if (s.parts.cpu && s.parts.gpu && GPU_HINT[s.parts.gpu.tier]) {
      ctx.fillStyle = sub; ctx.font = '24px ' + FONT;
      ctx.fillText(s.parts.cpu.name + ' + ' + s.parts.gpu.name + ' · ' + GPU_HINT[s.parts.gpu.tier], 56, 246);
    }

    /* 清单：只画选了的，行高按行数摊开，行少时整块居中 */
    var rows = [];
    PARTS.forEach(function (p) {
      var v = s.parts[p.k];
      if (v) rows.push([p.label, p.k === 'gpu' && v.vram ? v.name + ' · ' + v.vram + 'GB' : v.name, s.prices[p.k]]);
    });

    var TOP = 268, SUM = H - 300, LEFT = 56, RW = W - 112;
    /* 有装不上的项时先在底部留出警示条的位置，否则最后一格会被压住 */
    var ck = checks(s);
    var BOT = ck.bad ? SUM - 80 : SUM;

    /* 名字太长就缩字号，别硬截成「…（16G×2」这种半截话 */
    function fitText(text, maxW, sizes) {
      for (var i = 0; i < sizes.length; i++) {
        ctx.font = sizes[i] + 'px ' + FONT;
        if (ctx.measureText(text).width <= maxW) return sizes[i];
      }
      return sizes[sizes.length - 1];
    }

    var rowH = Math.min(112, Math.floor((BOT - 24 - TOP) / Math.max(rows.length, 1)));
    if (rowH < 70) rowH = 70;
    var blockH = rowH * rows.length;
    var y = TOP + Math.max(0, Math.floor((BOT - 24 - TOP - blockH) / 2));

    rows.forEach(function (r) {
      var boxH = rowH - 16;
      ctx.fillStyle = card; ctx.fillRect(LEFT, y, RW, boxH);
      ctx.fillStyle = acc; ctx.fillRect(LEFT, y, 7, boxH);
      var base = y + Math.round(boxH / 2) + 12;
      ctx.textAlign = 'left';
      ctx.fillStyle = sub;
      ctx.font = '32px ' + FONT;
      ctx.fillText(r[0], LEFT + 28, base);

      var nameLeft = LEFT + 158;
      var nameRight = r[2] ? LEFT + RW - 148 : LEFT + RW - 28;
      var nameW = nameRight - nameLeft;
      var fs = fitText(r[1], nameW, [38, 34, 30, 26, 22]);
      ctx.fillStyle = ink;
      ctx.font = fs + 'px ' + FONT;
      var label = r[1];
      while (ctx.measureText(label).width > nameW && label.length > 2) {
        label = label.slice(0, -2) + '…';
      }
      ctx.fillText(label, nameLeft, base + (fs < 32 ? Math.round((32 - fs) / 3) : 0));

      if (r[2]) {
        ctx.fillStyle = acc;
        ctx.textAlign = 'right';
        ctx.font = '36px ' + FONT;
        ctx.fillText('¥' + r[2], LEFT + RW - 28, base);
        ctx.textAlign = 'left';
      }
      y += rowH;
    });
    if (!rows.length) {
      ctx.fillStyle = sub;
      ctx.font = '34px ' + FONT;
      ctx.fillText('还没选配件', LEFT + 28, TOP + 60);
    }

    /* 不兼容提醒：宁可难看，也别让人把错的图发出去 */
    if (ck.bad) {
      ctx.fillStyle = acc;
      ctx.fillRect(LEFT, SUM - 66, RW, 46);
      ctx.fillStyle = cssv('--accent-fg', '#ffffff');
      ctx.font = '26px ' + FONT;
      ctx.fillText('注意：这套配置有 ' + ck.bad + ' 处装不上，先看网页上的提示', LEFT + 20, SUM - 35);
    }

    /* 功耗 + 合计 */
    var w = wattDetail(s), tp = totalPrice(s);
    ctx.fillStyle = sub; ctx.fillRect(LEFT, SUM, RW, 3);
    ctx.fillStyle = ink; ctx.font = '34px ' + FONT;
    ctx.textAlign = 'left';
    if (rows.length) {
      ctx.fillText('估算功耗 ' + w.total + 'W', LEFT + 16, SUM + 58);
      ctx.fillText('建议电源 ' + w.rec + 'W', LEFT + 404, SUM + 58);
      if (w.vendor) {
        ctx.fillStyle = sub; ctx.font = '26px ' + FONT;
        ctx.textAlign = 'right';
        ctx.fillText('厂商建议 ' + w.vendor + 'W', LEFT + RW - 16, SUM + 57);
        ctx.textAlign = 'left';
      }
    } else {
      ctx.fillStyle = sub; ctx.font = '30px ' + FONT;
      ctx.fillText('选完配件这里会出现功耗和电源建议', LEFT + 16, SUM + 58);
    }
    /* 没填价格时不摆「合计：价格未填」——那行字看着像没做完。
       改成一句立场说明：站内不存价，价格是填的人自己的。 */
    if (tp.any) {
      ctx.fillStyle = acc; ctx.font = '42px ' + FONT;
      ctx.fillText('合计 ¥' + tp.sum, LEFT + 16, SUM + 124);
      if (tp.n < rows.length) {
        ctx.fillStyle = sub; ctx.font = '24px ' + FONT;
        ctx.textAlign = 'right';
        ctx.fillText('只算填了价的 ' + tp.n + ' 项', LEFT + RW - 16, SUM + 120);
        ctx.textAlign = 'left';
      }
    } else {
      var miss = [];
      PARTS.forEach(function (x) { if (!s.parts[x.k]) miss.push(x.label); });
      ctx.fillStyle = sub; ctx.font = '26px ' + FONT;
      ctx.fillText('询价单 · 价格由商家填' + (miss.length ? ' · 还差 ' + miss.length + ' 项未选' : ''), LEFT + 16, SUM + 120);
      /* 右下角留一个报价框：拿这张图去装机店/淘宝问价，对方直接写数字。 */
      var bw = 214, bh = 58, bx = LEFT + RW - bw - 16, by = SUM + 86;
      ctx.strokeStyle = sub; ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = sub; ctx.font = '24px ' + FONT;
      ctx.fillText('报价 ¥', bx + 14, by + 38);
    }

    /* 页脚 */
    var brandEl = document.querySelector('.brand__text');
    var brand = brandEl ? brandEl.textContent.trim() : '存档点';
    /* 2026-11-03（5.16 B2）：域名只认后台填的正式域名（head 里的 site-domain）。
       canonical 是页面自己的地址，本地双击预览时是 127.0.0.1 或 file://，
       印在分享图上等于把本地地址发出去 —— 一律不认。
       后台还没填域名时，这里就只印品牌名，不印任何网址。 */
    var host = '';
    var metaDom = document.querySelector('meta[name="site-domain"]');
    if (metaDom) { try { host = new URL(metaDom.getAttribute('content')).host; } catch (e) { host = ''; } }
    /* 占位域名 / 本地地址一律不印：example.com 是模板默认值，
       印在分享图上比不印更糟（别人会当成真地址）。 */
    if (host && /^(www\.)?(example\.com|example\.org|localhost|127\.0\.0\.1)$/i.test(host)) host = '';
    ctx.fillStyle = sub; ctx.fillRect(LEFT, H - 128, RW, 3);
    ctx.fillStyle = ink; ctx.font = '34px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(brand, LEFT, H - 78);
    var bw = ctx.measureText(brand).width;
    if (host) {
      ctx.fillStyle = acc; ctx.font = '26px ' + FONT;
      ctx.fillText(host, LEFT + bw + 22, H - 78);
    }
    ctx.fillStyle = sub; ctx.font = '24px ' + FONT;
    ctx.fillText('估算，仅供参考 · 配置由本站工具生成', LEFT, H - 38);

    if (preview) preview.src = canvas.toDataURL('image/png');
  }

  /* ---------------- 刷新 ---------------- */
  function update() {
    var s = state();
    var w = wattDetail(s);
    syncOptionStates(s, w);
    var ck = checks(s);
    renderSummary(s, totalPrice(s), ck.bad);
    el('k-badges').innerHTML = ck.list.map(function (b) {
      return '<span class="tool-badge tool-badge--' + b.cls + '">' + b.text + '</span>';
    }).join('');
    renderPhysicalPending(s);
    renderProvenance(s);
    draw();
    var ids = PARTS.map(function (p) { return el(p.sel).value || ''; }).join('~');
    var prices = PARTS.map(function (p) { return el(p.price).value || ''; }).join('~');
    /* 只改 c 段：预算 b、电源 p、天梯 t、当前步 s 都留在同一条链接里 */
    if (C) C.hashSet({ c: ids + '|' + prices + '|' + s.name });
  }

  PARTS.forEach(function (p) {
    [p.sel, p.price].forEach(function (id) {
      var n = el(id);
      if (n) { n.addEventListener('change', update); n.addEventListener('input', update); }
    });
  });
  if (el('k-name')) {
    el('k-name').addEventListener('input', update);
    el('k-name').addEventListener('change', update);
  }
  form.addEventListener('submit', function (ev) { ev.preventDefault(); update(); });
  var budgetOut = el('b-out');
  if (budgetOut) budgetOut.addEventListener('wz:budgetchange', update);

  (function restore() {
    /* 旧配置链接 #c= 照样读得出来；#b= 只影响预算页，不再自动挑件。 */
    var c = C ? C.hashGet('c') : '';
    if (c) {
      var seg = c.split('|');
      var ids = (seg[0] || '').split('~');
      var pr = (seg[1] || '').split('~');
      PARTS.forEach(function (p, i) {
        if (ids[i] && el(p.sel)) el(p.sel).value = ids[i];
        if (pr[i] && el(p.price)) el(p.price).value = pr[i];
      });
      if (seg[2] && el('k-name')) el('k-name').value = seg[2];
    }
    /* 2026-11-12（P2-3）：首次访问不预置配置，也不写默认 hash。
       2026-11-25：预算页只分配金额，#b= 不再触发任何自动选件；空表由用户自己挑。 */
  })();

  /* ---------------- 按钮 ---------------- */
  function toast(btn, text) {
    if (!btn) return;
    var old = btn.textContent;
    btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1600);
  }

  var dl = el('k-download');
  if (dl) dl.addEventListener('click', function () {
    var d = new Date();
    var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    /* 文件名带上配置名和日期：发出去之后还能认出是哪一版、什么时候的价 */
    var safeName = String(state().name || '').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 24);
    var name = '询价单_' + (safeName ? safeName + '_' : '') + stamp + '.png';
    var a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = name;
    a.click();
  });

  var ci = el('k-copyimg');
  if (ci) ci.addEventListener('click', function () {
    if (!navigator.clipboard || !window.ClipboardItem) {
      window.alert('这个浏览器不支持直接复制图片，请用「下载图片」。');
      return;
    }
    canvas.toBlob(function (blob) {
      if (!blob) return;
      navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]).then(
        function () { toast(ci, '已复制'); },
        function () { window.alert('复制失败，请用「下载图片」。'); }
      );
    }, 'image/png');
  });

  var sh = el('k-share');
  if (sh) sh.addEventListener('click', function () {
    var url = location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function () { toast(sh, '已复制'); },
        function () { window.prompt('复制这个链接：', url); });
    } else window.prompt('复制这个链接：', url);
  });

  var cp = el('k-copy');
  if (cp) cp.addEventListener('click', function () {
    var s = state(), w = wattDetail(s);
    var lines = ['【' + s.name + '】'];
    PARTS.forEach(function (p) {
      var v = s.parts[p.k];
      if (v) lines.push(p.label + '：' + v.name + (s.prices[p.k] ? '　¥' + s.prices[p.k] : ''));
    });
    lines.push('估算功耗：' + w.total + 'W，建议电源 ' + w.rec + 'W');
    var tp = totalPrice(s);
    if (tp.any) lines.push('合计：¥' + tp.sum + '（只算填了价格的 ' + tp.n + ' 项）');
    else lines.push('这套麻烦报个价：散件价、含装机的价各报一次；有同价位替代型号也写上。');
    var text = lines.join('\n');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { toast(cp, '已复制'); },
        function () { window.prompt('复制这段文字：', text); });
    } else window.prompt('复制这段文字：', text);
  });

  /* ---------------- 点图放大 ---------------- */
  var zoom = el('k-zoom'), light = el('k-light'), lightImg = el('k-light-img');
  var lightClose = light && light.querySelector('[data-light-close]');
  function openLight() {
    if (!light || !lightImg || !canvas) return;
    lightImg.src = canvas.toDataURL('image/png');
    if (typeof light.showModal === 'function') {
      if (!light.open) light.showModal();
    } else {
      /* 老浏览器兜底：仍能看大图；现代浏览器走原生模态，焦点不会跑到背景。 */
      light.hidden = false;
      light.setAttribute('open', '');
    }
    document.body.classList.add('lightbox-open');
    if (lightClose) lightClose.focus();
  }
  function cleanupLight() {
    document.body.classList.remove('lightbox-open');
    if (zoom && document.contains(zoom)) zoom.focus();
  }
  function closeLight() {
    if (!light) return;
    if (typeof light.close === 'function' && light.open) light.close();
    else {
      light.hidden = true;
      light.removeAttribute('open');
    }
    cleanupLight();
  }
  if (zoom) zoom.addEventListener('click', openLight);
  if (lightClose) lightClose.addEventListener('click', closeLight);
  if (light) {
    /* 只有点到对话框自身的空白处才关闭，点图片和关闭按钮不冒泡误关。 */
    light.addEventListener('click', function (ev) { if (ev.target === light) closeLight(); });
    light.addEventListener('close', cleanupLight);
  }
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && light && light.open) closeLight();
  });

  /* 总控（wizard.js）跨步联动用：state() 把用户自己选的 CPU / 显卡带给电源页。
     预算页只分配金额，不再自动挑件。 */
  /* 预算页的金额只作提示，不写入价格框。机箱和散热在预算里是同一笔。 */
  var BUDGET_KEY = { cpu: 'cpu', gpu: 'gpu', mb: 'mb', mem: 'ram', ssd: 'ssd', psu: 'psu' };
  PARTS.forEach(function (p) {
    var price = el(p.price);
    if (!price || !price.parentNode || price.parentNode.querySelector('.kit-hint')) return;
    var hint = document.createElement('p');
    hint.className = 'kit-hint';
    hint.id = 'k-hint-' + p.k;
    price.parentNode.appendChild(hint);
  });
  function showBudgetHints() {
    var bag = window.__WZ_BUDGET__ || null;
    PARTS.forEach(function (p) {
      var node = el('k-hint-' + p.k);
      if (!node) return;
      if (!bag) { node.textContent = ''; return; }
      if (p.k === 'cooler' || p.k === 'case') {
        node.textContent = bag.case ? '机箱与散热合计建议留 ' + bag.case + ' 元' : '';
      } else {
        var v = bag[BUDGET_KEY[p.k]];
        node.textContent = v ? '这块建议留 ' + v + ' 元' : '';
      }
    });
  }
  showBudgetHints();
  window.__WZ_BUILD__ = {
    update: update, state: state, showBudgetHints: showBudgetHints,
    summary: configSummary, readHostBudget: readHostBudget,
    compatIssue: compatIssue, physicalChecks: physicalChecks, physicalIssue: physicalIssue,
    physicalPendingList: physicalPendingList, optionCounts: optionCounts,
    provenanceOf: provenanceOf, provenanceStats: provenanceStats
  };

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { update(); });
  update();
})();
