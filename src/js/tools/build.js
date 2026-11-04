/* T2 配置单生成器（含分享图） */
(function () {
  'use strict';
  var HW = window.HW_DATA || {};
  var R = HW.psuRule || {};
  var form = document.getElementById('build-form');
  if (!form) return;
  var el = function (id) { return document.getElementById(id); };
  var canvas = el('k-canvas'), preview = el('k-preview');

  /* 显卡档位 → 大概能玩到什么程度。和预算分配器用同一套口径。 */
  var GPU_HINT = {
    T1: '1080p 低画质', T2: '1080p 中画质', T3: '1080p 高画质', T4: '1080p 拉满 / 2K 中',
    T5: '2K 高画质', T6: '2K 拉满', T7: '4K 中高', T8: '4K 拉满'
  };

  var PARTS = [
    { k: 'cpu', label: 'CPU', arr: HW.cpus || [], sel: 'k-cpu', price: 'k-price-cpu',
      meta: function (x) { return x.tdp + 'W'; } },
    { k: 'gpu', label: '显卡', arr: HW.gpus || [], sel: 'k-gpu', price: 'k-price-gpu',
      meta: function (x) { return x.tdp + 'W'; } },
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

  /* ---------------- 填下拉 ---------------- */
  PARTS.forEach(function (p) {
    var sel = el(p.sel);
    if (!sel) return;
    sel.innerHTML = '<option value="">（不选）</option>';
    p.arr.forEach(function (x) {
      var o = document.createElement('option');
      o.value = x.id;
      o.textContent = x.name + (p.meta ? ' · ' + p.meta(x) : '');
      sel.appendChild(o);
    });
  });

  function find(arr, id) {
    for (var i = 0; i < arr.length; i++) if (String(arr[i].id) === String(id)) return arr[i];
    return null;
  }
  function num(v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function tierNum(t) { return t ? Number(String(t).replace('T', '')) || 0 : 0; }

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

  /* ---------------- 功耗 ---------------- */
  function wattDetail(s) {
    var p = s.parts;
    var cpu = p.cpu ? Math.round(p.cpu.tdp * (R.cpuBoost || 1.25)) : 0;
    var gpu = p.gpu ? Math.round(p.gpu.tdp * (R.gpuBoost || 1)) : 0;
    var mb = (p.mb || p.cpu || p.gpu) ? (R.mbW || 40) : 0;
    var mem = p.mem ? (p.mem.sticks || 2) * (R.ramW || 3) : 0;
    var disk = p.ssd ? (p.ssd.kind === 'hdd' ? (R.hddW || 9) : (R.ssdW || 5)) : 0;
    var cool = p.cooler ? (p.cooler.kind === 'aio' ? (R.aioW || 15) : (R.fanW || 5)) : 0;
    var total = cpu + gpu + mb + mem + disk + cool;
    var step = R.step || 50;
    var formula = Math.ceil(total * (R.factor || 1.5) / step) * step;
    formula = Math.max(formula, R.minW || 400);
    var vendor = p.gpu && p.gpu.psuRec ? p.gpu.psuRec : 0;
    return {
      cpu: cpu, gpu: gpu, mb: mb, mem: mem, disk: disk, cool: cool,
      total: total, formula: formula, vendor: vendor,
      rec: Math.max(formula, vendor)
    };
  }
  var powerOf = wattDetail;

  /* ---------------- 检查 ---------------- */
  function checks(s) {
    var out = [], p = s.parts, bad = 0;
    function push(cls, text) { out.push({ cls: cls, text: text }); if (cls === 'bad') bad++; }

    if (p.cpu && p.mb && p.cpu.socket && p.mb.socket && p.cpu.socket !== p.mb.socket) {
      push('bad', '接口对不上：CPU 是 ' + p.cpu.socket + '，主板是 ' + p.mb.socket + '，装不上');
    }
    if (p.mb && p.mem && p.mb.mem && p.mem.mem && p.mb.mem !== p.mem.mem) {
      push('bad', '内存对不上：主板只吃 ' + p.mb.mem + '，选的是 ' + p.mem.mem);
    }
    if (p.mb && p['case']) {
      var cf = p['case'].form, mf = p.mb.form;
      if (cf === 'ITX' && mf !== 'ITX') push('bad', '机箱装不下：' + p['case'].name + ' 放不进 ' + mf + ' 主板');
      else if (cf === 'M-ATX' && mf === 'ATX') push('bad', '机箱装不下：MATX 中塔放不进 ATX 大板');
    }
    if (p.cooler && p.cpu) {
      if (p.cooler.cap < p.cpu.tdp) {
        push('bad', '散热压不住：' + p.cooler.name + ' 约 ' + p.cooler.cap + 'W，CPU 标称 ' + p.cpu.tdp + 'W');
      } else if (p.cooler.cap < p.cpu.tdp * 1.3) {
        push('warn', '散热余量偏小，满载会吵，建议上一档');
      }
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
      push('warn', '显卡厂商建议电源 ≥ ' + p.gpu.psuRec + 'W，现在选的是 ' + p.psu.watt + 'W');
    }

    var noPrice = PARTS.filter(function (x) { return p[x.k] && !s.prices[x.k]; }).length;
    if (s.has && noPrice) push('warn', '价格未填：合计留空，拿图去问价就行');

    return { list: out, bad: bad, total: w.total };
  }

  function totalPrice(s) {
    var t = 0, n = 0;
    PARTS.forEach(function (p) { if (s.prices[p.k]) { t += s.prices[p.k]; n++; } });
    return { sum: t, any: n > 0, n: n };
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
      if (v) rows.push([p.label, v.name, s.prices[p.k]]);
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
    var ck = checks(s);
    el('k-badges').innerHTML = ck.list.map(function (b) {
      return '<span class="tool-badge tool-badge--' + b.cls + '">' + b.text + '</span>';
    }).join('');
    draw();
    var ids = PARTS.map(function (p) { return el(p.sel).value || ''; }).join('~');
    var prices = PARTS.map(function (p) { return el(p.price).value || ''; }).join('~');
    var hash = '#c=' + encodeURIComponent(ids + '|' + prices + '|' + s.name);
    if (history.replaceState) history.replaceState(null, '', location.pathname + location.search + hash);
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

  /* ---------------- 从预算分配器带过来 ---------------- */
  function tierForAmount(kind, amount) {
    var t = (HW.tierByAmount || {})[kind];
    if (!t) return '';
    for (var i = 0; i < t.length; i++) if (amount <= t[i][0]) return t[i][1];
    return '';
  }
  function pickTier(arr, tier) {
    for (var i = 0; i < arr.length; i++) if (arr[i].tier === tier) return arr[i];
    return null;
  }
  function closestByTier(arr, tier) {
    var n = tierNum(tier) || 3, best = null, bd = 99;
    arr.forEach(function (x) {
      var d = Math.abs((tierNum(x.tier) || 3) - n);
      if (d < bd) { bd = d; best = x; }
    });
    return best;
  }
  function fitCase(mb) {
    var cases = HW.cases || [];
    for (var i = 0; i < cases.length; i++) {
      var f = cases[i].form;
      if (mb.form === 'ATX' && f === 'ATX') return cases[i];
      if (mb.form === 'M-ATX' && f !== 'ITX') return cases[i];
      if (mb.form !== 'ATX' && mb.form !== 'M-ATX') return cases[i];
    }
    return cases[0] || null;
  }
  function setSel(id, v) { if (el(id) && v) el(id).value = v.id || v; }

  /* 按总预算 + 用途自动配一套，能跑通但只是起点，用户自己再改 */
  function carry(spec) {
    var v = String(spec).split('-');
    var total = Number(v[0]) || 0;
    var key = v[1] || 'aaa';
    var hasMon = String(v[2]) === '1';
    var rules = (HW.budgetRules || {})[key];
    if (!total || !rules) return;
    var pool = hasMon ? total : total * 0.82;
    function amt(k) { return pool * (rules[k] || 0); }

    var cpu = pickTier(HW.cpus || [], tierForAmount('cpu', amt('cpu')));
    var gpu = pickTier(HW.gpus || [], tierForAmount('gpu', amt('gpu')));
    if (!cpu) return;
    setSel('k-cpu', cpu);
    if (gpu) setSel('k-gpu', gpu);

    var mbs = (HW.mbs || []).filter(function (x) { return x.socket === cpu.socket; });
    var mb = mbs.length ? closestByTier(mbs, cpu.tier) : null;
    if (mb) setSel('k-mb', mb);

    var memType = mb ? mb.mem : 'DDR5';
    var memWant = amt('ram') < 380 ? 16 : (amt('ram') < 700 ? 32 : (amt('ram') < 1100 ? 48 : 64));
    var mems = (HW.mem || []).filter(function (x) { return x.mem === memType; })
      .sort(function (a, b) { return a.cap - b.cap; });
    var mem = mems.filter(function (x) { return x.cap >= memWant; })[0] || mems[mems.length - 1];
    if (mem) setSel('k-mem', mem);

    var ssdWant = amt('ssd') < 300 ? 500 : (amt('ssd') < 520 ? 1000 : (amt('ssd') < 900 ? 2000 : 4000));
    var ssds = (HW.ssd || []).slice().sort(function (a, b) { return a.cap - b.cap; });
    var ssd = ssds.filter(function (x) { return x.cap >= ssdWant; })[0] || ssds[ssds.length - 1];
    if (ssd) setSel('k-ssd', ssd);

    var need = Math.max(R.minW || 400,
      Math.ceil(((cpu.tdp * (R.cpuBoost || 1.25)) + (gpu ? gpu.tdp : 0) + (R.mbW || 40) + 10) *
        (R.factor || 1.5) / (R.step || 50)) * (R.step || 50),
      (gpu && gpu.psuRec) || 0);
    var psus = (HW.psu || []).slice().sort(function (a, b) { return a.watt - b.watt; });
    var psu = psus.filter(function (x) { return x.watt >= need; })[0] || psus[psus.length - 1];
    if (psu) setSel('k-psu', psu);

    var coolers = (HW.coolers || []).slice().sort(function (a, b) { return a.cap - b.cap; });
    var cooler = coolers.filter(function (x) { return x.cap >= cpu.tdp * 1.2; })[0] || coolers[coolers.length - 1];
    if (cooler) setSel('k-cooler', cooler);

    if (mb) { var cs = fitCase(mb); if (cs) setSel('k-case', cs); }

    if (el('k-name') && !el('k-name').value) {
      el('k-name').value = total + ' 元 ' + (rules.label || '');
    }
  }

  (function restore() {
    var b = /[#&]b=([^&]+)/.exec(location.hash);
    if (b) carry(decodeURIComponent(b[1]));
    var c = /[#&]c=([^&]+)/.exec(location.hash);
    if (c) {
      var seg = decodeURIComponent(c[1]).split('|');
      var ids = (seg[0] || '').split('~');
      var pr = (seg[1] || '').split('~');
      PARTS.forEach(function (p, i) {
        if (ids[i] && el(p.sel)) el(p.sel).value = ids[i];
        if (pr[i] && el(p.price)) el(p.price).value = pr[i];
      });
      if (seg[2] && el('k-name')) el('k-name').value = seg[2];
    }
    /* 没有任何参数时别留一张空表：先摆一套 6000 元的 3A 样板，
       用户改两个下拉就能得到自己的配置，比从八个「（不选）」开始快得多。
       这套走的是同一个 carry()，和预算分配器「带过去」的路径完全一致。 */
    if (!b && !c) carry('6000-aaa-0');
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
  function openLight() {
    if (!light || !lightImg) return;
    lightImg.src = canvas.toDataURL('image/png');
    light.hidden = false;
  }
  function closeLight() { if (light) light.hidden = true; }
  if (zoom) zoom.addEventListener('click', openLight);
  if (light) light.addEventListener('click', closeLight);
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') closeLight();
  });

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { update(); });
  update();
})();
