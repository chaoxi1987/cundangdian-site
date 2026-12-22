/* T4 开源掌机数据库 —— 全库机型表 + 可选的并排对比
   2026-11-09 改版（站长要求）：从「一进来就是对比表」改成「数据库为主、对比可选」。
   - 进来先看到全部机型，能搜、能筛、能排；想比的时候挑两台，对比表才出现
   - 第三台对比选项去掉：两台并排是能看清的上限，三台每列只剩 260px，手机上没法看
   - 对比表可以收起，收起后只留一条窄条，不把数据库列表整张顶下去
   2026-11-09 二次改版（站长反馈：搜索框逻辑乱、一次性铺全把页面拉到 9000px）：
   - 检索区独立成静态块，搜索/筛选后对比 A/B 下拉跟着缩到筛出的机型
   2026-11-27 入口层改版：
   - 默认看当前维护机型；四条路径卡只展开选项，选中具体值才参与筛选
   - 多分辨率按比例数组处理，固件按多值包含匹配；各维度台数排除自身条件计算
   - 每批 24 台滚动加载，保留「加载更多」按钮；搜索/筛选/状态切换回第一批 */
(function () {
  'use strict';
  var HH = window.HH_DATA || {};
  var list = HH.handhelds || [];
  var form = document.getElementById('hh-form');
  if (!form) return;
  var el = function (id) { return document.getElementById(id); };
  var F_STATE = 'current', F_STATUS = '', F_ASPECT = '', F_OS = '', F_FORM = '', F_FW = '', F_CHIP = '', F_VENDOR = '', F_SORT = 'released', Q = '';
  /* 检索区在 #h-out 之外（静态），render 只重画列表和对比区，输入框不会被重建、焦点不丢。 */
  var PAGE_SIZE = 24, loaded = 1, totalPages = 1, loadQueued = false, autoLoadArmed = false;
  var tableScrollTop = 0;
  var guideOpen = { aspect: false, os: false, form: false, fw: false };
  /* 对比表默认展开；收起后只留一条「A vs B」的窄条 */
  var cmpOpen = true;
  var needScroll = false;
  var mobileMQ = window.matchMedia ? window.matchMedia('(max-width: 699px)') : null;
  function isMobile() { return !!(mobileMQ && mobileMQ.matches); }
  var panelMode = '', panelReturnFocus = null;
  var filterOpen = '', filterHi = 0;

  /* 2026-11-28：上市状态与资料维护状态分开。旧记录没有 status，兼容为已发售；
     「已发售」只说明产品阶段，不代表此刻有货。 */
  function statusOf(h) { return ['released', 'preorder', 'announced', 'watch'].indexOf(h.status) >= 0 ? h.status : 'released'; }
  function statusLabel(h) {
    return { released: '已发售', preorder: '预售', announced: '已官宣', watch: '观察' }[statusOf(h)];
  }
  function statusBadge(h) {
    var s = statusOf(h);
    return s === 'released' ? '' : '<span class="hh-status hh-status--' + s + '">' + statusLabel(h) + '</span>';
  }
  function releaseLabel(h) {
    var s = statusOf(h);
    return s === 'preorder' ? '预售 / 发布' : (s === 'released' ? '上市' : '官宣');
  }
  function releaseText(h) {
    if (!h.released) return '—';
    return h.released + ' ' + releaseLabel(h);
  }

  /* 核验月份只认 YYYY-MM；没填的老型号或未复查机型不能写成「已核对」。
     月度复核记录落在 verified，冻结老型号不要求复查，Windows 机型按验收规则不写。 */
  function verifiedOf(h) {
    var v = String(h.verified || '').trim();
    return /^\d{4}-\d{2}$/.test(v) ? v : '';
  }
  function verifyText(h) {
    var v = verifiedOf(h);
    if (v) return '本站核对 ' + v;
    return h.frozen ? '老型号 · 资料冻结' : '未逐条复核';
  }

  function osOf(h) {
    var s = String(h.os || '');
    if (/Android/i.test(s)) return 'Android';
    /* 2026-11-22：OpenDingux 本身就是 Linux；Windows 单列一档，以前这两类都显示「—」、平台筛不出来 */
    if (/Linux|OpenDingux/i.test(s)) return 'Linux';
    if (/Windows/i.test(s)) return 'Windows';
    return '';
  }

  /* 2026-11-22：横屏 / 竖屏（数据里的 form 字段：h / v） */
  function formOf(h) { return h.form === 'v' ? '竖屏' : (h.form === 'h' ? '横屏' : ''); }

  /* 2026-11-23：可刷固件。数据里的 cfw 是照各家官方设备名单逐台核对的，
     不按芯片推断——同一颗 RK3566 的屏幕驱动、按键、WiFi 都不一样，
     社区是逐台移植的，按芯片推会报出官方根本没适配的机型。
     这里把固件名做成官方设备页的链接，访客能自己核对。 */
  var FW_HOME = {
    'muOS': 'https://muos.dev/devices',
    'KNULLI': 'https://knulli.org/devices/',
    'dArkOS': 'https://github.com/christianhaitian/dArkOS/wiki',
    'ROCKNIX': 'https://rocknix.org/devices/',
    'MinUI': 'https://github.com/shauninman/MinUI',
    'Onion OS': 'https://github.com/OnionUI/Onion'
  };
  function fwList(h) {
    var s = String(h.cfw || '').trim();
    if (!s || s === '—') return [];
    return s.split('/').map(function (n) {
      return n.replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
  }
  /* cfw 在数据里有两种空：写「—」是逐台核对过固件名单但没有适配，
     留空是还没核对到（Windows 机按验收规则不填固件，不套用这批 Linux/安卓名单）。
     以前两者都显示成「—」，访客会把「没核对」当成「不支持」，这里分开。 */
  function cfwState(h) {
    if (fwList(h).length) return 'list';
    if (/Windows/i.test(String(h.os || ''))) return 'na';
    var s = String(h.cfw || '').trim();
    if (s === '—') return 'none';
    return 'unknown';
  }
  function fwMissingText(h) {
    var st = cfwState(h);
    return st === 'na' ? '不适用' : (st === 'unknown' ? '未收录' : '—');
  }
  function fwText(h) {
    var a = fwList(h);
    return a.length ? a.join(' / ') : fwMissingText(h);
  }
  function fwHtml(h) {
    var a = fwList(h);
    if (!a.length) return fwMissingText(h);
    return a.map(function (k) {
      var u = FW_HOME[k];
      return u ? '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + k + '</a>' : k;
    }).join(' / ');
  }
  /* 2026-11-22：芯片厂商取芯片名第一个词；高通骁龙 / 高通跃龙都算高通，联发科天玑算联发科。
     台数少于 3 的厂商并进「其他」，免得一排全是只有 1 台的按钮。
     2026-11-23：库扩到 331 台后，同一家厂商在数据里有中英两套写法（瑞芯微/RockChip、
     君正/Ingenic、联发科/MediaTek），不归并就会在筛选条里长出两颗按钮、同一颗芯片被拆成两组。
     这里只做「同一家写法的归并」，不改数据里的原文。 */
  var CHIP_ALIAS = {
    'rockchip': '瑞芯微',
    'ingenic': '君正',
    'mediatek': '联发科',
    'qualcomm': '高通',
    'espressif': '乐鑫',
    'espressif systems': '乐鑫',
    'raspberry': '博通',
    'broadcom': '博通',
    'nvidia': '英伟达',
    'amlogic': '晶晨',
    'actions': '炬芯',
    'actions semiconductor': '炬芯',
    'ti': '德州仪器',
    'texas': '德州仪器',
    'stmicroelectronics': '意法半导体',
    'sunplus': '凌阳',
    'samsung': '三星',
    'v.r.': 'V.R.',
    'v.r. technology': 'V.R.'
  };
  function chipRaw(h) {
    var s = String(h.soc || '').trim();
    if (!s || s === '—') return '';
    if (/^高通/.test(s)) return '高通';
    if (/^联发科|^MTK/i.test(s)) return '联发科';
    if (/^紫光展锐|^虎贲/.test(s)) return '紫光展锐';
    var w = s.split(/\s+/)[0];
    return CHIP_ALIAS[w.toLowerCase()] || w;
  }
  var CHIP_COUNT = {};
  list.forEach(function (h2) { var c2 = chipRaw(h2); if (c2) CHIP_COUNT[c2] = (CHIP_COUNT[c2] || 0) + 1; });
  function chipOf(h) {
    var c2 = chipRaw(h);
    if (!c2) return '其他';
    return CHIP_COUNT[c2] >= 3 ? c2 : '其他';
  }

  /* 2026-11-23：品牌口径与芯片一致——台数 ≥3 的品牌单独列一颗按钮，其余并进「其他品牌」。
     库从 130 台扩到 331 台后品牌从 6 个变成 30 多个，不合并的话筛选条会横到屏幕外。 */
  var VENDOR_OTHER = '其他品牌';
  var VENDOR_COUNT = {};
  list.forEach(function (h2) {
    var v2 = String(h2.vendor || '').trim();
    if (v2) VENDOR_COUNT[v2] = (VENDOR_COUNT[v2] || 0) + 1;
  });
  function vendorOf(h) {
    var v2 = String(h.vendor || '').trim();
    if (!v2 || (VENDOR_COUNT[v2] || 0) < 3) return VENDOR_OTHER;
    return v2;
  }
  /* 分享链接只接受前端真会产出的品牌 / 芯片值，防止旧链接或手改参数筛出空结果。 */
  var VALID_VENDOR = {}, VALID_CHIP = {};
  list.forEach(function (h) {
    VALID_VENDOR[vendorOf(h)] = 1;
    VALID_CHIP[chipOf(h)] = 1;
  });
  /* 核对口径：只用数据里现有 verified 与 frozen 实算，不把未复核机型说成已核对。 */
  (function () {
    var note = el('hh-verify-note');
    if (!note) return;
    var cur = list.filter(function (h) { return !h.frozen; });
    var curV = cur.filter(function (h) { return !!verifiedOf(h); }).length;
    var oldV = list.filter(function (h) { return h.frozen && verifiedOf(h); }).length;
    var months = {};
    cur.forEach(function (h) { var v = verifiedOf(h); if (v) months[v] = 1; });
    var latest = Object.keys(months).sort().pop() || '';
    note.textContent = '核对口径：当前维护 ' + cur.length + ' 台里 ' + curV + ' 台标注了最近核对月份' +
      (latest ? '（最新 ' + latest + '）' : '') + '，其余取自官网与掌机圈收录原文，未逐条复核；' +
      '冻结老型号 ' + (list.length - cur.length) + ' 台不更新' +
      (oldV ? '（其中 ' + oldV + ' 台有历史核对月份）' : '') + '。';
  })();

  /* 品牌 / 芯片改成可搜索下拉：选项再多也只占一行，手机不用再横滑两千米。
     输入框是静态节点，render 只更新候选，不会把正在输入的字清掉。 */
  var FILTER_DEFS = {
    fv: { input: 'hh-vendor-q', list: 'hh-vendor-list', all: '全部品牌', attr: 'data-fv', value: function () { return F_VENDOR; } },
    fc: { input: 'hh-chip-q', list: 'hh-chip-list', all: '全部芯片', attr: 'data-fc', value: function () { return F_CHIP; } }
  };
  /* 候选台数跟随状态、搜索与其他条件；算品牌时暂时不看品牌，避免选中后自己的选项变成 0。 */
  function filterCounts(key) {
    var counts = {};
    computeView(key === 'fv' ? 'vendor' : 'chip').forEach(function (r) {
      var v = key === 'fv' ? vendorOf(r.h) : chipOf(r.h);
      counts[v] = (counts[v] || 0) + 1;
    });
    return counts;
  }
  function filterOptions(key) {
    var base = computeView(key === 'fv' ? 'vendor' : 'chip'), counts = filterCounts(key), other = key === 'fv' ? VENDOR_OTHER : '其他';
    var selected = FILTER_DEFS[key].value();
    var keys = Object.keys(counts).filter(function (v) { return v !== other; })
      .sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });
    if (counts[other] || selected === other) keys.push(other);
    if (selected && !counts[selected] && keys.indexOf(selected) < 0) keys.push(selected);
    var options = [{ v: '', label: FILTER_DEFS[key].all, n: base.length }];
    keys.forEach(function (v) { options.push({ v: v, label: v, n: counts[v] || 0 }); });
    return options;
  }
  function closeFilter() {
    Object.keys(FILTER_DEFS).forEach(function (key) {
      var box = el(FILTER_DEFS[key].list), inp = el(FILTER_DEFS[key].input);
      if (box) box.hidden = true;
      if (inp) {
        inp.setAttribute('aria-expanded', 'false');
        inp.removeAttribute('aria-activedescendant');
      }
    });
    filterOpen = '';
  }
  function filterMatches(key) {
    var def = FILTER_DEFS[key], inp = el(def.input);
    var q = String((inp && inp.value) || '').trim(), cur = def.value();
    if (cur && q.toLowerCase() === cur.toLowerCase()) q = '';
    q = q.toLowerCase();
    var options = filterOptions(key);
    if (q) options = options.filter(function (o) { return o.label.toLowerCase().indexOf(q) >= 0; });
    return { q: q, options: options };
  }
  function paintFilter(key, keepHi) {
    var def = FILTER_DEFS[key], box = el(def.list), inp = el(def.input);
    if (!box || !inp) return;
    var m = filterMatches(key);
    if (!keepHi) filterHi = 0;
    if (filterHi > m.options.length - 1) filterHi = Math.max(0, m.options.length - 1);
    var h = '<p class="hh-pick__head">' + (m.q ? '按「' + escT(m.q) + '」筛出 ' + m.options.length + ' 项' : '输入名称可缩小范围') + '</p>';
    if (!m.options.length) h += '<p class="hh-pick__empty">没匹配到，换个名称试试。</p>';
    m.options.forEach(function (o, i) {
      h += '<button type="button" class="hh-pick__opt' + (i === filterHi ? ' is-hi' : '') +
        '" role="option" id="' + def.list + '-opt-' + i + '" aria-selected="' + (o.v === def.value()) + '"' +
        ' data-filter-opt="' + key + '|' + escT(o.v) + '"><span class="hh-pick__nm">' + escT(o.label) +
        '</span><span class="hh-pick__sub">' + o.n + ' 台</span></button>';
    });
    box.innerHTML = h;
    box.hidden = false;
    filterOpen = key;
    inp.setAttribute('aria-expanded', 'true');
    if (m.options.length) inp.setAttribute('aria-activedescendant', def.list + '-opt-' + filterHi);
    else inp.removeAttribute('aria-activedescendant');
    var hi = box.querySelector('.is-hi');
    if (hi && hi.scrollIntoView) hi.scrollIntoView({ block: 'nearest' });
  }
  function setFilter(key, value) {
    if (key === 'fv') F_VENDOR = value || '';
    else if (key === 'fc') F_CHIP = value || '';
    var inp = el(FILTER_DEFS[key].input);
    if (inp) inp.value = value || '';
    resetBatch();
    closeFilter();
    render();
  }
  function syncFilterInputs() {
    Object.keys(FILTER_DEFS).forEach(function (key) {
      var def = FILTER_DEFS[key], inp = el(def.input), x = document.querySelector('[data-filter-clear="' + key + '"]');
      if (inp && document.activeElement !== inp) inp.value = def.value();
      if (x) x.hidden = !def.value();
    });
  }
  Object.keys(FILTER_DEFS).forEach(function (key) {
    var def = FILTER_DEFS[key], inp = el(def.input);
    if (!inp) return;
    inp.addEventListener('focus', function () { paintFilter(key); });
    inp.addEventListener('input', function () { paintFilter(key); });
    inp.addEventListener('keydown', function (ev) {
      var box = el(def.list), m;
      if (!box) return;
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (box.hidden) { paintFilter(key); return; }
        m = filterMatches(key);
        if (!m.options.length) return;
        filterHi = (filterHi + (ev.key === 'ArrowDown' ? 1 : -1) + m.options.length) % m.options.length;
        paintFilter(key, true);
      } else if (ev.key === 'Enter') {
        m = filterMatches(key);
        if (!box.hidden && m.options[filterHi]) { ev.preventDefault(); setFilter(key, m.options[filterHi].v); }
      } else if (ev.key === 'Escape' && !box.hidden) {
        ev.preventDefault(); closeFilter();
      } else if (ev.key === 'Tab') closeFilter();
    });
  });

  /* 图片有两种：站内照片统一 p- 开头（透明底 webp），像素示意图是老的 <id>.png。
     照片不能走 pixelated（NEAREST 缩放会出硬锯齿），要靠这个前缀分开处理。 */
  function isPhoto(f) { return /^p-/.test(String(f || '')); }

  /* ---------------- 机型选择：可搜索下拉（2026-11-12 P2-5） ----------------
     原来 A/B 两个槽是原生 <select>，131 项平铺：手机上要滚半天，还得先记住
     「Anbernic RG35XX Plus」排在名单哪一段。改成 combobox：输入型号 / 厂商 /
     芯片都能筛，上下键走候选、回车确认、Esc 收起，点空白处也收起。
     PICK 里只存 id，输入框里放显示名——机型改名不会把已选的两台弄丢。
     冻结的老型号排在候选尾部并带「老型号」小标，不和在维护的混排。 */
  var PICK = { 'h-1': '', 'h-2': '' };
  var PICK_LIMIT = 40;
  var openSlot = null, hiIdx = 0, poolCache = [];

  function byId(id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function labelOf(h) { return h.name + ' · ' + h.vendor; }
  function hostOf(slot) { return document.querySelector('.hh-pick[data-slot="' + slot + '"]'); }
  function listOf(slot) { return el(slot + '-list'); }
  function escT(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* 候选池：当前筛出的机型在前、冻结的老型号垫后；已选的两台永远留着
     （不然筛一下，正在看的对比表会突然消失）。 */
  function pool(view) {
    var seen = {}, live = [], old = [];
    (view || computeView()).forEach(function (r) {
      var h = r.h || r;
      if (!h || seen[h.id]) return;
      seen[h.id] = 1;
      (h.frozen ? old : live).push(h);
    });
    ['h-1', 'h-2'].forEach(function (s) {
      var h = PICK[s] && byId(PICK[s]);
      if (h && !seen[h.id]) { seen[h.id] = 1; live.unshift(h); }
    });
    return live.concat(old);
  }

  /* 输入框里的字有两种含义：没选过时是关键词；选过之后是这台的名字。
     名字原样显示时不当关键词，否则刚聚焦就弹出一堆无关结果。 */
  function queryOf(slot) {
    var inp = el(slot);
    var v = String((inp && inp.value) || '').trim();
    var cur = PICK[slot] && byId(PICK[slot]);
    if (cur && v.toLowerCase() === labelOf(cur).toLowerCase()) return '';
    return v;
  }

  function matches(slot) {
    var q = queryOf(slot).toLowerCase();
    var hits = poolCache;
    if (q) {
      hits = poolCache.filter(function (h) {
        return (h.name + ' ' + h.vendor + ' ' + (h.soc || '') + ' ' + (h.resolution || ''))
          .toLowerCase().indexOf(q) >= 0;
      });
    }
    return { q: q, total: hits.length, hits: hits.slice(0, PICK_LIMIT) };
  }

  function closePick() {
    ['h-1', 'h-2'].forEach(function (s) {
      var box = listOf(s);
      if (box) box.hidden = true;
      var inp = el(s);
      if (inp) {
        inp.setAttribute('aria-expanded', 'false');
        inp.removeAttribute('aria-activedescendant');
      }
    });
    openSlot = null;
  }

  function paintPick(slot, keepHi) {
    var box = listOf(slot);
    if (!box) return;
    var m = matches(slot);
    if (!keepHi) hiIdx = 0;
    if (hiIdx > m.hits.length - 1) hiIdx = Math.max(0, m.hits.length - 1);
    var h = '<p class="hh-pick__head">' + (m.q
      ? '按「' + escT(m.q) + '」筛出 ' + m.total + ' 台'
      : '共 ' + m.total + ' 台，输入关键词可缩小') +
      (m.total > PICK_LIMIT ? '（只列前 ' + PICK_LIMIT + ' 台，再打字缩小）' : '') + '</p>';
    if (!m.hits.length) {
      h += '<p class="hh-pick__empty">没匹配到机型，换个关键词（型号或厂商都行）。</p>';
    }
    m.hits.forEach(function (x, i) {
      h += '<button type="button" class="hh-pick__opt' + (i === hiIdx ? ' is-hi' : '') +
        '" role="option" id="' + slot + '-opt-' + i + '" aria-selected="' + (x.id === PICK[slot]) + '"' +
        ' data-opt="' + slot + '|' + x.id + '">' +
        '<span class="hh-pick__nm">' + escT(x.name) +
        (x.frozen ? '<em class="hh-pick__old">老型号</em>' : '') + statusBadge(x) + '</span>' +
        '<span class="hh-pick__sub">' + escT(x.vendor) +
        (x.screen ? ' · ' + escT(x.screen) : '') + (x.resolution ? ' · ' + escT(x.resolution) : '') + '</span>' +
        '</button>';
    });
    box.innerHTML = h;
    box.hidden = false;
    openSlot = slot;
    var inp = el(slot);
    if (inp) {
      inp.setAttribute('aria-expanded', 'true');
      if (m.hits.length) inp.setAttribute('aria-activedescendant', slot + '-opt-' + hiIdx);
      else inp.removeAttribute('aria-activedescendant');
    }
    var hi = box.querySelector('.is-hi');
    if (hi && hi.scrollIntoView) hi.scrollIntoView({ block: 'nearest' });
  }

  /* 选中一台：写进 PICK、输入框换成名字；另一槽若选的是同一台就清掉（比两台一样的没意义） */
  function setPick(slot, id) {
    PICK[slot] = id || '';
    var other = slot === 'h-1' ? 'h-2' : 'h-1';
    if (PICK[slot] && PICK[slot] === PICK[other]) PICK[other] = '';
    var h = PICK[slot] && byId(PICK[slot]);
    var inp = el(slot);
    if (inp) inp.value = h ? labelOf(h) : '';
    closePick();
    needScroll = false;
    render();
  }

  /* render 时同步候选池与输入框显示名（用户正在打字时不覆盖他的字） */
  function syncPickers(view) {
    poolCache = pool(view);
    ['h-1', 'h-2'].forEach(function (s) {
      var h = PICK[s] && byId(PICK[s]);
      var inp = el(s);
      var x = hostOf(s) && hostOf(s).querySelector('.hh-pick__x');
      if (inp) {
        if (document.activeElement !== inp) inp.value = h ? labelOf(h) : '';
        inp.classList.toggle('is-filled', !!h);
      }
      if (x) x.hidden = !h;
    });
  }

  /* 默认不预置任何机型：这是数据库，先看再比，别一进来就替用户决定比哪两台。 */
  function pickedIds() {
    return ['h-1', 'h-2'].map(function (s) { return PICK[s]; }).filter(Boolean);
  }
  function pickedList() {
    return pickedIds().map(byId).filter(Boolean);
  }

  /* ---------------- 派生指标：全部由已有字段算出来，不新造事实 ---------------- */
  function parseNum(s) {
    var m = String(s || '').match(/([\d.]+)/);
    return m ? Number(m[1]) : null;
  }
  function resOf(s) {
    var rs = resolutionsOf(s);
    return rs.length ? rs[0] : null;
  }
  function resolutionsOf(s) {
    var out = [], re = /(\d+)\s*[×x]\s*(\d+)/gi, m;
    while ((m = re.exec(String(s || '')))) out.push([Number(m[1]), Number(m[2])]);
    return out;
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  /* 常见比例优先：750×1334 约分是 375:667，没人这么念，它就是 16:9 的屏 */
  var STD = [[4, 3], [16, 9], [1, 1], [3, 2], [5, 4], [21, 9]];
  function aspectsOf(h) {
    var out = [];
    resolutionsOf(h.resolution).forEach(function (r) {
      var a = '', v = Math.max(r[0], r[1]) / Math.min(r[0], r[1]);
      for (var i = 0; i < STD.length; i++) {
        var sw = Math.max(STD[i][0], STD[i][1]), sh = Math.min(STD[i][0], STD[i][1]);
        if (Math.abs(v - sw / sh) <= 0.04) { a = STD[i][0] + ':' + STD[i][1]; break; }
      }
      if (!a) {
        var g = gcd(r[0], r[1]);
        a = (r[0] / g) + ':' + (r[1] / g);
      }
      if (out.indexOf(a) < 0) out.push(a);
    });
    return out;
  }
  function aspectOf(h) { return aspectsOf(h).join(' / '); }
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
    { k: 'ppi', label: '主屏像素密度', get: function (h) { var v = ppiOf(h); return v ? v + ' PPI' : ''; }, best: 'ppi' },
    { g: '性能' },
    { k: 'soc', label: '芯片', get: function (h) { return h.soc; } },
    { k: 'ram', label: '内存', get: function (h) { return h.ram; } },
    { k: 'os', label: '系统', get: function (h) { return h.os; } },
    { k: 'cfw', label: '可刷固件', get: fwHtml },
    /* 2026-11-15：官网查不到的字段在数据里写「—」，页面只显示「—」 */
    { g: '机身' },
    { k: 'weight', label: '重量', get: function (h) { return h.weight; } },
    { k: 'dimensions', label: '尺寸', get: function (h) { return h.dimensions; } },
    { k: 'panel', label: '面板类型', get: function (h) { return h.panel; } },
    { k: 'refresh', label: '刷新率', get: function (h) { return h.refresh; } },
    { k: 'storage', label: '存储', get: function (h) { return h.storage; } },
    { k: 'hall', label: '霍尔摇杆', get: function (h) { return h.hall; } },
    { k: 'wifi', label: 'WiFi', get: function (h) { return h.wifi; } },
    { g: '时间与状态' },
    { k: 'battery', label: '电池', get: function (h) { return h.battery; }, best: 'num' },
    { k: 'status', label: '上市状态', get: statusLabel },
    { k: 'released', label: '发布', get: releaseText },
    { k: 'announced', label: '官宣日期', get: function (h) { return h.announced || '—'; } },
    { k: 'vendor', label: '厂商', get: function (h) { return h.vendor; } },
    { k: 'frozen', label: '数据状态', get: function (h) { return h.frozen ? '老型号，数据不再更新' : '在维护'; } },
    { k: 'verified', label: '最近核对', get: function (h) { return verifiedOf(h) || (h.frozen ? '老型号未复核' : '未逐条复核'); } },
    /* 2026-12-15：备注（核验说明）与官网链接放进详情/对比；空值由渲染层跳过，不显示「—」 */
    { g: '备注与链接' },
    { k: 'note', label: '备注', get: function (h) { return h.note || ''; } },
    { k: 'url', label: '官网', get: function (h) { return h.url ? '<a href="' + h.url + '" target="_blank" rel="noopener noreferrer">官网</a>' : ''; } }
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

  /* 单机预览用的大图：和表头缩略图同一套图，只是给足尺寸。
     有 p- 前缀的是透明底产品图；没有照片的机型退回矢量示意图，不留空框。 */
  function shotOf(p) {
    if (p.img) {
      return '<img class="hh-shot' + (isPhoto(p.img) ? ' hh-shot--photo' : '') +
        '" src="../../assets/img/handhelds/' + p.img + '" alt="' + p.name +
        (isPhoto(p.img) ? ' 产品图' : ' 示意图') + '" decoding="async">';
    }
    return artSVG(p);
  }

  function thumbOf(p) {
    if (p.img) {
      return '<img class="hh-thumb' + (isPhoto(p.img) ? ' hh-thumb--photo' : '') +
        '" src="../../assets/img/handhelds/' + p.img +
        '" alt="' + p.name + (isPhoto(p.img) ? ' 产品图' : ' 示意图') + '" loading="lazy" decoding="async">';
    }
    return artSVG(p);
  }

  /* ---------------- 单选详情：把全库那 20 项按四组摊开 ----------------
     2026-11-24 A 档：以前选一台只有 9 项（ONE_ROWS），比对比表少一半多，
     而且默认折叠成一条窄条，等于看不到。现在填进常驻的 #hh-detail，
     字段直接复用 ROWS，以后增删字段只改一处。 */
  function detailBlock(p) {
    var v = verifiedOf(p);
    var sub = p.vendor + (p.released ? ' · ' + releaseText(p) : '') +
      ' <span class="hh-vtag' + (v ? ' hh-vtag--ok' : '') + '">' + escT(verifyText(p)) + '</span>';
    var gs = '', open = false;
    ROWS.forEach(function (r) {
      if (r.g) {
        if (open) gs += '</dl></div>';
        gs += '<div class="hh-detail__g"><h4 class="hh-detail__gt">' + r.g + '</h4>' +
          '<dl class="hh-detail__specs">';
        open = true;
        return;
      }
      var v = r.get(p);
      /* 固件栏的「—」表示名单已核对但未匹配，不是缺资料，详情里也要保留。 */
      if ((!v || v === '—') && r.k !== 'cfw') return; /* 其余空值不显示，减少一排「—」的噪音；对比表仍保留以显示差异 */
      gs += '<div><dt>' + r.label + '</dt><dd>' + v + '</dd></div>';
    });
    if (open) gs += '</dl></div>';
    /* 8 项核心参数缺 3 项以上，多半是官方还没公布（官宣机）或老机型资料残缺。
       只显示一排「—」会让人以为是抓漏了，补一句解释：宁缺毋假，不猜。
       note 现已在详情展示；这句缺项提示仍从 8 项核心参数的缺项数推出。 */
    var gaps = ['ram', 'storage', 'weight', 'dimensions', 'battery', 'soc', 'screen', 'resolution']
      .filter(function (k) { return !p[k] || p[k] === '—'; }).length;
    /* 桌面详情区常驻在页面上，必须有明确的关闭出口；
       手机走底部 dialog，本身已有「关闭」，这颗按钮在 CSS 里隐藏。 */
    return '<div class="hh-detail__card">' +
      '<div class="hh-detail__head"><div class="hh-detail__pic">' + shotOf(p) + '</div>' +
      '<div class="hh-detail__id"><div class="hh-detail__top">' +
      '<h3 class="hh-detail__name">' + p.name + '</h3>' +
      '<button type="button" class="seg seg--btn hh-detail__close" data-detail-close' +
      ' aria-label="关闭 ' + escT(p.name) + ' 的资料">关闭资料</button></div>' +
      '<p class="hh-one__sub">' + sub + '</p>' +
      '<p class="spec-note hh-one__hint">想并排比：关闭资料后，再点列表里另一台的「对比」。</p>' +
      (gaps >= 3 ? '<p class="spec-note hh-detail__gap">标「—」的是还没核对到官方公布值，' +
        '不猜；官宣机型要等官方页面更新。</p>' : '') +
      '</div></div>' +
      '<div class="hh-detail__groups">' + gs + '</div></div>';
  }

  /* ---------------- 并排对比表（只有选满两台才画） ---------------- */
  function cmpBlock(picked) {
    /* 表头带机型缩略图：看图认机器，抬头就是同一台。
       窄屏（手机）下两台挤在 280px 里会把行标签压成竖排单字、缩略图糊成一点，
       所以给表格算一个最小宽度，让容器横向滚动，别硬压。 */
    var minW = 96 + picked.length * 168;
    var h = '<div class="table-wrap cmp-wrap"><table class="tool-table cmp-table" style="min-width:' + minW + 'px"><thead><tr><th></th>';
    picked.forEach(function (p) {
      h += '<th scope="col">' + thumbOf(p) +
        '<span class="hh-thumb__name">' + p.name + '</span>' + statusBadge(p) + '</th>';
    });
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

    h += '</tbody></table></div>';
    h += '<p class="tool-note-inline">只比较高亮那一项的数值大小，不代表哪个更好。空着或标「—」的是还没从官网确认，不是没有；固件栏「—」= 已核对名单中未匹配，「未收录」= 尚未核对（不代表不能刷），「不适用」= Windows 掌机不套用这批固件名单。' +
      '主屏像素密度 = 主屏对角线像素数 ÷ 屏幕英寸数，由主屏分辨率与尺寸算出来，不是厂商给的数。</p>';
    var unverified = picked.filter(function (p) { return !verifiedOf(p); });
    if (unverified.length) {
      h += '<p class="spec-note">' + (unverified.length === picked.length
        ? '两台都没有近期核对标记；参数取自厂商页面与公开资料，还没有逐条人工复核；标注「—」的项以官网为准。'
        : '标「未逐条复核」的那台参数取自厂商页面与公开资料，还没有逐条人工复核；标注「—」的项以官网为准。') + '</p>';
    } else {
      h += '<p class="spec-note">两台都标注了本站最近核对月份；参数仍以厂商官网最新页面为准。</p>';
    }
    return h;
  }

  function chip(val, label, cur, attr, num, title, disabled) {
    return '<button type="button" class="seg seg--btn' + (val === cur ? ' is-on' : '') +
      '" ' + attr + '="' + val + '" aria-pressed="' + (val === cur) + '"' +
      (disabled && val !== cur ? ' disabled aria-disabled="true"' : '') +
      (title ? ' title="' + escT(title) + '"' : '') + '>' + label +
      (num == null ? '' : ' <span class="num">' + num + '</span>') + '</button>';
  }

  /* 多屏按比例数组计数：一台机器可同时属于 16:9 和 4:3。
     「其他」只收所有分辨率都不在常见比例里的机型，含没有分辨率资料的机型。 */
  var ASP_ORDER = ['4:3', '16:9', '1:1', '3:2', '5:4', '21:9'];
  function hasCommonAspect(h) {
    return aspectsOf(h).some(function (a) { return ASP_ORDER.indexOf(a) >= 0; });
  }
  function isRareAspect(h) { return !hasCommonAspect(h); }

  var FW_ORDER = [], FW_COUNT = {};
  list.forEach(function (h) {
    fwList(h).forEach(function (n) { FW_COUNT[n] = (FW_COUNT[n] || 0) + 1; });
  });
  FW_ORDER = Object.keys(FW_COUNT).sort(function (a, b) {
    return FW_COUNT[b] - FW_COUNT[a] || a.localeCompare(b);
  });

  var GUIDE_DEFS = {
    aspect: { attr: 'data-fa', value: function () { return F_ASPECT; }, all: '不限比例', empty: '点开选比例' },
    os: { attr: 'data-fo', value: function () { return F_OS; }, all: '不限平台', empty: '点开选平台' },
    form: { attr: 'data-fm', value: function () { return F_FORM; }, all: '不限方向', empty: '点开选方向' },
    fw: { attr: 'data-ff', value: function () { return F_FW; }, all: '不限固件', empty: '点开选固件' }
  };

  function guideOptions(dim, base) {
    var def = GUIDE_DEFS[dim], selected = def.value(), counts = {}, options = [];
    if (dim === 'aspect') {
      ASP_ORDER.forEach(function (a) { counts[a] = 0; });
      base.forEach(function (r) {
        aspectsOf(r.h).forEach(function (a) { if (ASP_ORDER.indexOf(a) >= 0) counts[a]++; });
      });
      ASP_ORDER.forEach(function (a) {
        if (counts[a] || selected === a) options.push({ v: a, label: a, n: counts[a] });
      });
      var other = base.filter(function (r) { return isRareAspect(r.h); }).length;
      if (other || selected === '__other__') options.push({ v: '__other__', label: '其他', n: other });
    } else if (dim === 'os') {
      ['Linux', 'Android', 'Windows'].forEach(function (a) { counts[a] = 0; });
      base.forEach(function (r) { var a = osOf(r.h); if (a) counts[a]++; });
      ['Linux', 'Android', 'Windows'].forEach(function (a) {
        if (counts[a] || selected === a) options.push({ v: a, label: a === 'Android' ? '安卓' : a, n: counts[a] });
      });
    } else if (dim === 'form') {
      ['横屏', '竖屏'].forEach(function (a) { counts[a] = 0; });
      base.forEach(function (r) { var a = formOf(r.h); if (a) counts[a]++; });
      ['横屏', '竖屏'].forEach(function (a) {
        if (counts[a] || selected === a) options.push({ v: a, label: a, n: counts[a] });
      });
    } else {
      FW_ORDER.forEach(function (a) { counts[a] = 0; });
      base.forEach(function (r) {
        fwList(r.h).forEach(function (a) { counts[a]++; });
      });
      FW_ORDER.forEach(function (a) {
        if (counts[a] || selected === a) options.push({ v: a, label: a, n: counts[a] });
      });
    }
    options.unshift({ v: '', label: def.all, n: base.length });
    return options;
  }

  function renderGuides() {
    Object.keys(GUIDE_DEFS).forEach(function (dim) {
      var def = GUIDE_DEFS[dim], selected = def.value(), base = computeView(dim);
      var known = dim === 'aspect' ? base.filter(function (r) { return hasCommonAspect(r.h); }).length
        : dim === 'os' ? base.filter(function (r) { return !!osOf(r.h); }).length
        : dim === 'form' ? base.filter(function (r) { return !!formOf(r.h); }).length
        : base.filter(function (r) { return !!fwList(r.h).length; }).length;
      var badge = el('hh-guide-' + dim + '-badge');
      if (badge) badge.textContent = known === base.length ? known + ' 台有资料' : known + ' / ' + base.length + ' 台有资料';
      var value = el('hh-guide-' + dim + '-value');
      var options = guideOptions(dim, base), chosen = options.filter(function (o) { return o.v === selected; })[0];
      if (value) value.textContent = selected ? chosen.label : def.empty;
      var box = el('hh-guide-' + dim + '-options');
      if (box) {
        var opts = box.querySelector('.hh-guide__opts');
        if (opts) opts.innerHTML = options.map(function (o) {
          return chip(dim + '|' + o.v, o.label, dim + '|' + selected, 'data-guide-opt', o.n, '', !o.n);
        }).join('');
      }
      var card = document.querySelector('[data-guide-card="' + dim + '"]');
      var clear = card && card.querySelector('[data-guide-clear]');
      if (clear) clear.hidden = !selected;
      var toggle = document.querySelector('[data-guide-toggle="' + dim + '"]');
      if (card) card.classList.toggle('is-open', guideOpen[dim]);
      if (toggle) {
        toggle.setAttribute('aria-expanded', String(guideOpen[dim]));
        var more = toggle.querySelector('.hh-guide__more');
        if (more) more.textContent = guideOpen[dim] ? '−' : '+';
      }
      if (box) box.hidden = !guideOpen[dim];
    });
  }

  /* 搜索 / 筛选 / 排序共用一个 view。excludeDim 只用于 faceted count：
     标题与最终列表应用全部条件；某个维度的选项暂时忽略该维度自身。 */
  function computeView(excludeDim) {
    var all = list.map(function (h2) { return { h: h2, ppi: ppiOf(h2) }; });
    var q = String(Q || '').trim().toLowerCase();
    var view = all.filter(function (r) {
      if (F_STATE === 'old' ? !r.h.frozen : !!r.h.frozen) return false;
    if (F_STATUS && statusOf(r.h) !== F_STATUS) return false;
      if (q) {
        var hay = (r.h.name + ' ' + r.h.vendor + ' ' + r.h.soc + ' ' + r.h.os + ' ' +
          r.h.resolution + ' ' + r.h.released + ' ' + r.h.id).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      if (excludeDim !== 'aspect') {
        if (F_ASPECT === '__other__') {
          if (!isRareAspect(r.h)) return false;
        } else if (F_ASPECT && aspectsOf(r.h).indexOf(F_ASPECT) < 0) return false;
      }
      if (excludeDim !== 'os' && F_OS && osOf(r.h) !== F_OS) return false;
      if (excludeDim !== 'form' && F_FORM && formOf(r.h) !== F_FORM) return false;
      if (excludeDim !== 'fw' && F_FW && fwList(r.h).indexOf(F_FW) < 0) return false;
      if (excludeDim !== 'vendor' && F_VENDOR && vendorOf(r.h) !== F_VENDOR) return false;
      if (excludeDim !== 'chip' && F_CHIP && chipOf(r.h) !== F_CHIP) return false;
      return true;
    });
    if (F_SORT === 'ppi') view.sort(function (a, b2) { return (b2.ppi || 0) - (a.ppi || 0); });
    else if (F_SORT === 'screen') view.sort(function (a, b2) { return (parseNum(b2.h.screen) || 0) - (parseNum(a.h.screen) || 0); });
    else view.sort(function (a, b2) { return String(b2.h.released || '').localeCompare(String(a.h.released || '')); });
    return view;
  }

  function resetBatch() {
    loaded = 1;
    autoLoadArmed = false;
    tableScrollTop = 0;
  }
  function loadMore() {
    if (loadQueued || loaded >= totalPages) return;
    var wrap = document.querySelector('#h-out .hh-rank-wrap');
    if (wrap) tableScrollTop = wrap.scrollTop;
    loadQueued = true;
    loaded++;
    render();
    setTimeout(function () { loadQueued = false; }, 150);
  }
  function toggleGuide(dim) {
    if (!GUIDE_DEFS[dim]) return;
    guideOpen[dim] = !guideOpen[dim];
    renderGuides();
  }
  function setGuideValue(dim, value) {
    if (!GUIDE_DEFS[dim]) return;
    if (dim === 'aspect') F_ASPECT = value;
    else if (dim === 'os') F_OS = value;
    else if (dim === 'form') F_FORM = value;
    else if (dim === 'fw') F_FW = value;
    resetBatch();
    render();
  }

  /* 手机卡片：型号、屏幕、系统、PPI、日期和对比按钮都在一屏宽度内，不再横滑表格。 */
  function cardList(shown, aId, bId) {
    var h = '<div class="hh-cards" aria-label="掌机列表">';
    shown.forEach(function (r) {
      var p = r.h, inA = p.id === aId, inB = p.id === bId, inAny = inA || inB;
      var lab = inA ? '已选 A' : inB ? '已选 B' : '对比';
      h += '<article class="hh-card hh-row' + (inAny ? ' is-on' : '') + '" data-row="' + p.id +
        '" tabindex="0" aria-label="查看 ' + escT(p.name) + ' 的参数">' +
        '<div class="hh-card__head"><div class="hh-card__pic">' + thumbOf(p) + '</div>' +
        '<div class="hh-card__id"><h4 class="hh-card__name">' + escT(p.name) + '</h4>' +
        '<p class="hh-card__vendor">' + escT(p.vendor) + '</p>' +
        (p.frozen ? '<span class="hh-pick__old">老型号</span>' : '') + statusBadge(p) +
        (verifiedOf(p) ? '<span class="hh-vtag hh-vtag--ok">已核对 ' + escT(verifiedOf(p)) + '</span>' : '') +
        '</div></div>' +
        '<dl class="hh-card__specs">' +
        '<div><dt>屏幕</dt><dd>' + escT(p.screen || '—') + '</dd></div>' +
        '<div><dt>分辨率</dt><dd>' + escT(p.resolution || '—') + '</dd></div>' +
        '<div><dt>平台</dt><dd>' + escT(osOf(p) || '—') + '</dd></div>' +
        '<div><dt>主屏密度</dt><dd>' + (r.ppi ? r.ppi + ' PPI' : '—') + '</dd></div>' +
        '<div><dt>' + releaseLabel(p) + '</dt><dd>' + escT(p.released || '—') + '</dd></div>' +
        '<div><dt>固件</dt><dd>' + escT(fwText(p)) + '</dd></div>' +
        '<div><dt>比例</dt><dd>' + escT(aspectOf(p) || '—') + '</dd></div>' +
        '<div><dt>核对</dt><dd>' + escT(verifiedOf(p) || '未逐条复核') + '</dd></div></dl>' +
        '<div class="hh-card__foot"><span>点卡片看完整参数</span>' +
        '<button type="button" class="seg seg--btn hh-card__pick' + (inAny ? ' is-on' : '') +
        '" data-pick="' + p.id + '" aria-pressed="' + inAny + '">' + lab + '</button></div></article>';
    });
    return h + '</div>';
  }

  function renderSelection() {
    var tray = el('hh-selection');
    if (!tray) return;
    var picked = pickedIds();
    tray.hidden = !isMobile() || !picked.length;
    ['h-1', 'h-2'].forEach(function (slot) {
      var row = document.querySelector('[data-tray-slot="' + slot + '"]');
      var h = PICK[slot] && byId(PICK[slot]);
      if (!row) return;
      row.hidden = !h;
      var view = row.querySelector('[data-tray-view]');
      if (view) view.textContent = h ? h.name : '';
    });
    var cmp = tray.querySelector('[data-tray-compare]');
    if (cmp) {
      cmp.hidden = picked.length < 2;
      cmp.textContent = '查看对比';
    }
    document.body.classList.toggle('hh-has-selection', isMobile() && picked.length > 0);
  }

  function panelContent() {
    var picked = pickedList();
    if (panelMode === 'compare' && picked.length === 2) {
      return { title: picked[0].name + ' vs ' + picked[1].name, html: cmpBlock(picked) };
    }
    var slot = panelMode.indexOf('detail:') === 0 ? panelMode.slice(7) : 'h-1';
    var p = PICK[slot] && byId(PICK[slot]);
    if (!p) p = picked[0];
    return p ? { title: p.name, html: detailBlock(p) } : { title: '机型资料', html: '' };
  }
  function renderPanel() {
    var panel = el('hh-panel');
    if (!panel || !panel.open) return;
    if (!isMobile() || !pickedIds().length || (panelMode === 'compare' && pickedIds().length < 2)) {
      closePanel();
      return;
    }
    var content = panelContent();
    el('hh-panel-title').textContent = content.title;
    el('hh-panel-body').innerHTML = content.html;
  }
  function openPanel(mode) {
    if (!isMobile()) return;
    if (mode === 'compare' && pickedIds().length < 2) return;
    if (mode.indexOf('detail:') === 0 && !PICK[mode.slice(7)]) return;
    if (mode === 'detail' && !PICK['h-1']) return;
    var panel = el('hh-panel');
    if (!panel) return;
    panelReturnFocus = document.activeElement;
    panelMode = mode;
    if (!panel.open && panel.showModal) panel.showModal();
    renderPanel();
    document.body.classList.add('hh-panel-open');
  }
  function closePanel() {
    var panel = el('hh-panel');
    panelMode = '';
    if (panel && panel.open && panel.close) panel.close();
    document.body.classList.remove('hh-panel-open');
    if (panelReturnFocus && panelReturnFocus.isConnected) panelReturnFocus.focus();
    panelReturnFocus = null;
  }

  function render() {
    var view = computeView();
    var picked = pickedList();
    syncPickers(view);

    /* ---------- 检索区：静态容器，只填内容，不重建输入框 ---------- */
    var hasFilter = !!(String(Q || '').trim() || F_STATUS || F_ASPECT || F_OS || F_FORM || F_FW || F_VENDOR || F_CHIP);
    var stateName = F_STATE === 'old' ? '老型号' : '当前维护';
    var currentN = 0, oldN = 0;
    list.forEach(function (h2) { if (h2.frozen) oldN++; else currentN++; });
    var countEl = el('hh-count');
    if (countEl) countEl.textContent = hasFilter ? '筛出 ' + view.length + ' 台' : stateName + ' ' + view.length + ' 台';
    var clearBtn = el('hh-clear');
    if (clearBtn) clearBtn.style.display = hasFilter ? '' : 'none';
    var currentCount = el('hh-state-current-count'), oldCount = el('hh-state-old-count');
    if (currentCount) currentCount.textContent = currentN;
    if (oldCount) oldCount.textContent = oldN;
    Array.prototype.forEach.call(document.querySelectorAll('[data-state]'), function (b) {
      var on = F_STATE === b.getAttribute('data-state');
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    renderGuides();
    syncFilterInputs();
    var activeFilters = [F_ASPECT, F_OS, F_FORM, F_FW, F_VENDOR, F_CHIP].filter(Boolean);
    if (F_STATUS) activeFilters.push('status:' + F_STATUS);
    var filterSummary = el('hh-filter-summary');
    if (filterSummary) filterSummary.textContent = activeFilters.length ? '已选 ' + activeFilters.length + ' 项' : '';
    /* 四条路径放在首屏；高级区只保留品牌、芯片与排序，避免同一条件摆两套。 */
    var fh = '<div class="hh-filters__row"><span class="hh-filters__label">上市状态</span>' +
      chip('', '全部阶段', F_STATUS, 'data-status') +
      chip('released', '已发售', F_STATUS, 'data-status') +
      chip('preorder', '预售', F_STATUS, 'data-status') +
      chip('announced', '已官宣', F_STATUS, 'data-status') +
      chip('watch', '观察', F_STATUS, 'data-status') + '</div>' +
      '<div class="hh-filters__row"><span class="hh-filters__label">排序</span>' +
      chip('ppi', '主屏密度', F_SORT, 'data-fs') +
      chip('screen', '屏幕', F_SORT, 'data-fs') + chip('released', '新旧', F_SORT, 'data-fs') + '</div>';
    var fbox = el('hh-filter-chips');
    if (fbox) fbox.innerHTML = fh;

    /* ---------- 单选详情：桌面常驻；手机走不挤列表的底部面板 ---------- */
    var dbox = el('hh-detail');
    if (dbox) {
      if (!isMobile() && picked.length === 1) dbox.innerHTML = detailBlock(picked[0]);
      else if (!isMobile() && picked.length > 1) dbox.innerHTML = '<p class="spec-note hh-detail__empty">已选 ' +
        picked.length + ' 台，对比表在下面；想回到单台资料就把 B 清掉（点下面「清空机型 B」）。</p>';
      else dbox.innerHTML = '';
    }

    var h = '';

    /* ---------- 对比区：选一台先看这台的图与参数，选满两台才并排比 ---------- */
    if (!isMobile() && picked.length === 2) {
      var vs = picked[0].name + ' vs ' + picked[1].name;
      if (cmpOpen) {
        h += '<div class="hh-cmp" id="hh-cmp">' +
          '<div class="hh-cmp__bar"><h3 class="hh-rank__title">' + vs + '</h3>' +
          '<button type="button" class="seg seg--btn hh-cmp__toggle" data-cmp="close">收起对比</button></div>' +
          cmpBlock(picked) + '</div>';
      } else {
        h += '<div class="hh-cmp hh-cmp--closed" id="hh-cmp">' +
          '<span class="spec-note">正在对比：' + vs + '</span>' +
          '<button type="button" class="seg seg--btn hh-cmp__toggle" data-cmp="open">展开对比</button></div>';
      }
    }

    /* ---------- 数据库：每批 24 台滚动加载，保留手动按钮兜底 ---------- */
    totalPages = Math.max(1, Math.ceil(view.length / PAGE_SIZE));
    if (loaded > totalPages) loaded = totalPages;
    var shown = view.slice(0, loaded * PAGE_SIZE);
    var titleTxt = hasFilter ? stateName + '中筛出 ' + view.length + ' 台' : stateName + ' ' + view.length + ' 台';
    if (shown.length && shown.length < view.length) titleTxt += ' · 已显示 ' + shown.length + ' 台';
    h += '<h3 class="hh-rank__title hh-db__title">' + titleTxt + '</h3>';

    if (!view.length) {
      h += '<p class="spec-note">这个组合下没有机型，换个条件试试，或点「清除条件」。</p>';
    } else {
      var aId = PICK['h-1'], bId = PICK['h-2'];
      h += cardList(shown, aId, bId);
      h += '<div class="table-wrap hh-rank-wrap" tabindex="0" aria-label="掌机列表，可在区域内滚动"><table class="tool-table hh-rank"><thead><tr>' +
        '<th scope="col">机型</th><th scope="col">屏幕</th>' +
        '<th scope="col">分辨率</th><th scope="col">比例</th><th scope="col">平台</th>' +
        '<th scope="col" class="num">主屏 PPI</th><th scope="col" class="hh-rank__year">上市</th>' +
        '<th scope="col" class="hh-rank__pickcol">对比</th>' +
        '</tr></thead><tbody>';
      shown.forEach(function (r) {
        var inA = r.h.id === aId, inB = r.h.id === bId, inAny = inA || inB;
        var lab = inA ? '已选 A' : inB ? '已选 B' : '对比';
        h += '<tr class="hh-row' + (inAny ? ' is-on' : '') + '" data-row="' + r.h.id + '" tabindex="0"' +
          ' aria-label="查看 ' + escT(r.h.name) + ' 的参数">' +
          '<td class="hh-rank__name">' + (r.h.img ? '<img class="hh-mini' + (isPhoto(r.h.img) ? ' hh-mini--photo' : '') + '" src="../../assets/img/handhelds/' + r.h.img + '" alt="" loading="lazy" decoding="async">' : '') +
          '<span>' + r.h.name + statusBadge(r.h) +
          (verifiedOf(r.h) ? '<span class="hh-vtag hh-vtag--ok">已核对 ' + escT(verifiedOf(r.h)) + '</span>' : '') +
          '<span class="hh-rank__vendor">' + r.h.vendor + '</span></span></td>' +
          '<td>' + (r.h.screen || '—') + '</td><td>' + (r.h.resolution || '—') + '</td>' +
          '<td>' + (aspectOf(r.h) || '—') + '</td><td>' + (osOf(r.h) || '—') + '</td>' +
          '<td class="num">' + (r.ppi ? r.ppi : '—') + '</td>' +
          '<td class="hh-rank__year">' + (r.h.released || '—') + '</td>' +
          '<td class="hh-rank__pick"><button type="button" class="seg seg--btn' + (inAny ? ' is-on' : '') +
          '" data-pick="' + r.h.id + '" aria-pressed="' + inAny + '">' + lab + '</button></td></tr>';
      });
      h += '</tbody></table></div>';
      h += '<p class="tool-note-inline">主屏 PPI 由主屏分辨率与屏幕尺寸算出，越高字越细；双屏机只计算主屏。4:3 的屏跑老游戏不用加黑边。</p>';
    }

    el('h-out').innerHTML = h;
    var rankWrap = document.querySelector('#h-out .hh-rank-wrap');
    if (rankWrap) rankWrap.scrollTop = tableScrollTop;
    var loadBox = el('hh-load'), loadStatus = el('hh-load-status'), loadBtn = el('hh-load-more');
    var hasMore = shown.length < view.length;
    if (loadBox) loadBox.hidden = !hasMore;
    var sentinel = el('hh-load-sentinel');
    if (sentinel) sentinel.hidden = !hasMore;
    if (loadStatus) loadStatus.textContent = hasMore ? '已显示 ' + shown.length + ' / ' + view.length + ' 台，滚动到底自动加载。' : '';
    if (loadBtn) {
      loadBtn.textContent = hasMore ? '加载更多（还有 ' + (view.length - shown.length) + ' 台）' : '加载更多';
      loadBtn.disabled = !hasMore;
    }
    renderSelection();
    renderPanel();
    syncHash();

    /* 桌面仍滚到常驻详情 / 对比；手机面板覆盖在列表上，不改变滚动位置。 */
    if (needScroll && !isMobile()) {
      needScroll = false;
      var c = el(picked.length === 1 ? 'hh-detail' : 'hh-cmp');
      if (c) {
        var box = c.getBoundingClientRect();
        if (box.top < 0 || box.bottom > (window.innerHeight || 800)) {
          c.scrollIntoView({ block: 'start' });
        }
      }
    }
  }

  /* 点行内「对比」：已在槽里就取消，否则填第一个空槽；两个都占着就换掉 B */
  function onPick(id) {
    var before = pickedIds().length;
    if (PICK['h-1'] === id) PICK['h-1'] = '';
    else if (PICK['h-2'] === id) PICK['h-2'] = '';
    else if (!PICK['h-1']) PICK['h-1'] = id;
    else PICK['h-2'] = id;
    /* 桌面选第一台滚到常驻预览；手机保留列表位置，选满两台才打开对比面板。 */
    if (!isMobile() && pickedIds().length > before) needScroll = true;
    closePick();
    render();
    if (isMobile() && pickedIds().length === 2) openPanel('compare');
  }

  /* ---------- 可搜索下拉的键盘操作（combobox 语义：↑↓ 走、回车选、Esc 收） ---------- */
  ['h-1', 'h-2'].forEach(function (slot) {
    var inp = el(slot);
    if (!inp) return;
    /* 聚焦就摊开候选：不摊开的话，几百台里想换一台还得先瞎打字 */
    inp.addEventListener('focus', function () { paintPick(slot); });
    inp.addEventListener('input', function () { paintPick(slot); });
    inp.addEventListener('keydown', function (ev) {
      var box = listOf(slot);
      if (!box) return;
      var m;
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (box.hidden) { paintPick(slot); return; }
        m = matches(slot);
        if (!m.hits.length) return;
        hiIdx = (hiIdx + (ev.key === 'ArrowDown' ? 1 : -1) + m.hits.length) % m.hits.length;
        paintPick(slot, true);
        return;
      }
      if (ev.key === 'Enter') {
        m = matches(slot);
        if (!box.hidden && m.hits[hiIdx]) { ev.preventDefault(); setPick(slot, m.hits[hiIdx].id); }
        return;
      }
      if (ev.key === 'Escape' && !box.hidden) { ev.preventDefault(); closePick(); return; }
      if (ev.key === 'Tab') closePick();
    });
  });

  /* 点别处收起候选：mousedown 阶段判断，候选按钮 / 清空按钮 / 输入框自己不算「别处」 */
  document.addEventListener('mousedown', function (ev) {
    var t = ev.target;
    if (openSlot) {
      var inside = t;
      while (inside && inside !== document) {
        if (inside.classList && (inside.classList.contains('hh-pick__list') ||
          inside.classList.contains('hh-pick__opt') || inside.classList.contains('hh-pick__input') ||
          inside.classList.contains('hh-pick__x'))) break;
        inside = inside.parentNode;
      }
      if (!inside || inside === document) closePick();
    }
    if (filterOpen) {
      var f = t;
      while (f && f !== document) {
        if (f.classList && (f.classList.contains('hh-filter-select') || f.classList.contains('hh-pick__opt'))) break;
        f = f.parentNode;
      }
      if (!f || f === document) closeFilter();
    }
  });

  /* ---------------- 筛选 / 对比条件同步到地址栏 ----------------
     只带筛选、排序与 A/B 对比机型，不含任何个人信息；默认视图不写 hash。
     收藏或发给别人，打开就是同一组条件；hashchange 让手动改地址也生效。 */
  var VALID_STATUS = ['released', 'preorder', 'announced', 'watch'];
  var VALID_OS = ['Linux', 'Android', 'Windows'];
  var VALID_FORM = ['横屏', '竖屏'];
  var VALID_ASPECT = ASP_ORDER.concat(['__other__']);
  var VALID_SORT = ['released', 'ppi', 'screen'];

  function stateHash() {
    var params = new URLSearchParams();
    var q = String(Q || '').trim();
    if (q) params.set('q', q);
    if (F_STATE === 'old') params.set('st', 'old');
    if (F_STATUS) params.set('status', F_STATUS);
    if (F_ASPECT) params.set('asp', F_ASPECT);
    if (F_OS) params.set('os', F_OS);
    if (F_FORM) params.set('form', F_FORM);
    if (F_FW) params.set('fw', F_FW);
    if (F_VENDOR) params.set('fv', F_VENDOR);
    if (F_CHIP) params.set('fc', F_CHIP);
    if (F_SORT !== 'released') params.set('sort', F_SORT);
    if (PICK['h-1']) params.set('a', PICK['h-1']);
    if (PICK['h-2']) params.set('b', PICK['h-2']);
    var s = params.toString();
    return s ? '#' + s : '';
  }
  function syncHash() {
    if (!window.history || !history.replaceState) return;
    var h = stateHash();
    if (window.location.hash === h) return;
    history.replaceState(null, '', window.location.pathname + window.location.search + h);
  }
  function readHash() {
    var raw = String(window.location.hash || '').replace(/^#/, '');
    var params = new URLSearchParams(raw);
    var q = params.get('q');
    Q = q != null ? q.trim().slice(0, 120) : '';
    F_STATE = params.get('st') === 'old' ? 'old' : 'current';
    var st = params.get('status'); F_STATUS = VALID_STATUS.indexOf(st) >= 0 ? st : '';
    var asp = params.get('asp'); F_ASPECT = VALID_ASPECT.indexOf(asp) >= 0 ? asp : '';
    var os = params.get('os'); F_OS = VALID_OS.indexOf(os) >= 0 ? os : '';
    var fm = params.get('form'); F_FORM = VALID_FORM.indexOf(fm) >= 0 ? fm : '';
    var fw = params.get('fw'); F_FW = fw && FW_ORDER.indexOf(fw) >= 0 ? fw : '';
    var fv = params.get('fv'); F_VENDOR = fv && VALID_VENDOR[fv] ? fv : '';
    var fc = params.get('fc'); F_CHIP = fc && VALID_CHIP[fc] ? fc : '';
    var so = params.get('sort'); F_SORT = VALID_SORT.indexOf(so) >= 0 ? so : 'released';
    var a = params.get('a'), b = params.get('b');
    PICK['h-1'] = a && byId(a) ? a : '';
    PICK['h-2'] = b && byId(b) ? b : '';
    if (PICK['h-1'] && PICK['h-1'] === PICK['h-2']) PICK['h-2'] = '';
    if (qEl && qEl.value !== Q) qEl.value = Q;
  }
  function applyHashFromLocation() {
    readHash();
    resetBatch();
    closePick();
    closeFilter();
    render();
  }
  window.addEventListener('hashchange', applyHashFromLocation);

  /* 搜索：输入就筛，收着 180ms 防抖。检索区是静态的，render 不会重建输入框，焦点不丢。 */
  var qEl = el('hh-q');
  if (qEl) {
    var timer = null;
    qEl.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        Q = qEl.value;
        resetBatch();
        render();
      }, 180);
    });
  }

  var shareBtn = el('hh-share'), shareMsg = el('hh-share-msg'), shareTimer = null;
  function showShareMsg(text, ms) {
    if (!shareMsg) return;
    shareMsg.textContent = text;
    shareMsg.hidden = false;
    clearTimeout(shareTimer);
    if (ms) shareTimer = setTimeout(function () { shareMsg.hidden = true; }, ms);
  }
  if (shareBtn) shareBtn.addEventListener('click', function () {
    syncHash();
    var url = window.location.href;
    function done() {
      showShareMsg('链接已复制：带着当前搜索、筛选、排序和 A/B 对比机型，别人打开看到的就是同一视图。', 3200);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { window.prompt('复制这个链接：', url); });
    } else {
      window.prompt('复制这个链接：', url);
    }
  });

  /* 清除条件：复位搜索、选机条件与排序；数据状态保留，回第一批。 */
  var clearEl = el('hh-clear');
  if (clearEl) clearEl.addEventListener('click', function () {
    Q = ''; F_STATUS = ''; F_ASPECT = ''; F_OS = ''; F_FORM = ''; F_FW = ''; F_VENDOR = ''; F_CHIP = ''; F_SORT = 'released'; resetBatch();
    if (qEl) qEl.value = '';
    render();
  });

  /* 关掉桌面常驻详情：清掉正在看的那一台所在的槽。
     详情区只在「只剩一台」时出现，那台可能在 A 也可能在 B（先清 A 再选 B 就会落在 B）。 */
  function closeDetail() {
    var p = pickedList()[0];
    if (!p) return;
    var slot = PICK['h-2'] === p.id ? 'h-2' : 'h-1';
    setPick(slot, '');
  }

  /* 点整行 = 看这一台：占住 A 槽、清掉 B，详情区立刻填满。
     已经在 A 槽且没有 B 时再点一次不动，免得手抖把刚看的清掉。 */
  function onViewRow(id) {
    if (PICK['h-1'] === id && !PICK['h-2']) {
      if (isMobile()) openPanel('detail');
      return;
    }
    PICK['h-1'] = id; PICK['h-2'] = '';
    var inp = el('h-1');
    var h = byId(id);
    if (inp && h) inp.value = labelOf(h);
    var inp2 = el('h-2');
    if (inp2) inp2.value = '';
    closePick();
    if (!isMobile()) needScroll = true;
    render();
    if (isMobile()) openPanel('detail');
  }
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    var t2 = ev.target;
    if (!t2 || !t2.hasAttribute || !t2.hasAttribute('data-row')) return;
    ev.preventDefault();
    onViewRow(t2.getAttribute('data-row'));
  });

  /* 统一事件委托：检索区的 chips、列表里的对比按钮、对比区的收起、页码都收在 document 上。
     以前绑在 #h-out，chips 挪到静态检索区后就收不到了。 */
  document.addEventListener('click', function (ev) {
    /* 桌面行 / 手机卡片都可点；按钮与链接走自己的分支。 */
    var cell = ev.target;
    while (cell && !(cell.hasAttribute && cell.hasAttribute('data-row'))) cell = cell.parentNode;
    if (cell) {
      var hit = ev.target, blocked = false;
      while (hit && hit !== cell) {
        if (hit.tagName === 'BUTTON' || hit.tagName === 'A') { blocked = true; break; }
        hit = hit.parentNode;
      }
      if (!blocked) { onViewRow(cell.getAttribute('data-row')); return; }
    }
    var t = ev.target;
    while (t && t.tagName !== 'BUTTON') t = t.parentNode;
    if (!t) return;
    if (t.hasAttribute('data-load-more')) { loadMore(); return; }
    if (t.hasAttribute('data-guide-toggle')) { toggleGuide(t.getAttribute('data-guide-toggle')); return; }
    if (t.hasAttribute('data-guide-clear')) { setGuideValue(t.getAttribute('data-guide-clear'), ''); return; }
    if (t.hasAttribute('data-state')) {
      F_STATE = t.getAttribute('data-state') === 'old' ? 'old' : 'current';
      resetBatch();
      render();
      return;
    }
    if (t.hasAttribute('data-guide-opt')) {
      var gp = String(t.getAttribute('data-guide-opt')).split('|');
      setGuideValue(gp[0], gp.slice(1).join('|'));
      return;
    }
    if (t.hasAttribute('data-detail-close')) { closeDetail(); return; }
    if (t.hasAttribute('data-panel-close')) { closePanel(); return; }
    if (t.hasAttribute('data-tray-clear')) { setPick(t.getAttribute('data-tray-clear'), ''); return; }
    if (t.hasAttribute('data-tray-view')) { openPanel('detail:' + t.getAttribute('data-tray-view')); return; }
    if (t.hasAttribute('data-tray-compare')) { openPanel('compare'); return; }
    if (t.hasAttribute('data-filter-opt')) {
      var fp = String(t.getAttribute('data-filter-opt')).split('|');
      setFilter(fp[0], fp.slice(1).join('|'));
      return;
    }
    if (t.hasAttribute('data-filter-clear')) { setFilter(t.getAttribute('data-filter-clear'), ''); return; }
    if (t.hasAttribute('data-opt')) {
      var sp = String(t.getAttribute('data-opt')).split('|');
      setPick(sp[0], sp[1]);
      return;
    }
    if (t.hasAttribute('data-clear')) { setPick(t.getAttribute('data-clear'), ''); return; }
    if (t.hasAttribute('data-pick')) { onPick(t.getAttribute('data-pick')); return; }
    if (t.hasAttribute('data-cmp')) { cmpOpen = t.getAttribute('data-cmp') === 'open'; render(); return; }
    /* 搜索 / 筛选变化回第一批；只换排序保留已经加载的台数。 */
    else if (t.hasAttribute('data-status')) { F_STATUS = t.getAttribute('data-status'); resetBatch(); }
    else if (t.hasAttribute('data-fa')) { F_ASPECT = t.getAttribute('data-fa'); resetBatch(); }
    else if (t.hasAttribute('data-fo')) { F_OS = t.getAttribute('data-fo'); resetBatch(); }
    else if (t.hasAttribute('data-fm')) { F_FORM = t.getAttribute('data-fm'); resetBatch(); }
    else if (t.hasAttribute('data-ff')) { F_FW = t.getAttribute('data-ff'); resetBatch(); }
    else if (t.hasAttribute('data-fv')) { F_VENDOR = t.getAttribute('data-fv'); resetBatch(); }
    else if (t.hasAttribute('data-fc')) { F_CHIP = t.getAttribute('data-fc'); resetBatch(); }
    else if (t.hasAttribute('data-fs')) { F_SORT = t.getAttribute('data-fs'); tableScrollTop = 0; }
    else return;
    render();
  });

  var panel = el('hh-panel');
  if (panel) {
    panel.addEventListener('click', function (ev) {
      if (ev.target !== panel) return;
      var r = panel.getBoundingClientRect();
      if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) closePanel();
    });
    panel.addEventListener('close', function () {
      var focus = panelReturnFocus;
      panelMode = '';
      panelReturnFocus = null;
      document.body.classList.remove('hh-panel-open');
      if (focus && focus.isConnected) focus.focus();
    });
  }
  var disclosure = el('hh-filter-disclosure');
  function syncDisclosure() { if (disclosure) disclosure.open = false; }
  function onViewportChange() {
    closePanel();
    closeFilter();
    syncDisclosure();
    render();
  }
  syncDisclosure();
  if (mobileMQ) {
    if (mobileMQ.addEventListener) mobileMQ.addEventListener('change', onViewportChange);
    else if (mobileMQ.addListener) mobileMQ.addListener(onViewportChange);
  }

  /* 自动加载只是「加载更多」的触发方式；条件变化后先回到第一批，等用户再滚动才继续自动加载。 */
  var loadSentinel = el('hh-load-sentinel');
  window.addEventListener('scroll', function () {
    if ((window.pageYOffset || document.documentElement.scrollTop || 0) > 0) autoLoadArmed = true;
  }, { passive: true });
  var outBox = el('h-out');
  if (outBox) outBox.addEventListener('scroll', function (ev) {
    var wrap = ev.target;
    if (!wrap || !wrap.classList || !wrap.classList.contains('hh-rank-wrap')) return;
    tableScrollTop = wrap.scrollTop;
    if (tableScrollTop > 4) autoLoadArmed = true;
    if (autoLoadArmed && wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - 160) loadMore();
  }, true);
  if (loadSentinel && 'IntersectionObserver' in window) {
    var loadObserver = new IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; }) && autoLoadArmed) loadMore();
    }, { rootMargin: '240px 0px' });
    loadObserver.observe(loadSentinel);
  }

  readHash();
  render();
})();
