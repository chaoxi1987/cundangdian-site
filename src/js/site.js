/* 站点交互（原生 JS，无依赖）
   主题 / 页签 / 搜索 / 推广弹窗 / 侧栏折叠 / 手机端底部栏与分组折叠 / 邮箱复制 */
(function () {
  'use strict';
  var root = document.documentElement;
  var ROOT = root.getAttribute('data-root') || '';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  function motionOn() { return root.getAttribute('data-motion') !== 'off'; }
  function scrollBehavior() { return motionOn() ? 'smooth' : 'auto'; }
  /* 2026-11-05 21:39：区分「刷新」和「从链接进来」。
     地址栏带 #tab- / #g- 时，旧逻辑刷新也会把那一组滚到屏幕顶，看起来像「一进来就在网站中部」。
     现在：刷新一律回顶部（分组选中状态仍保留），只有从外部链接带锚点进来才滚过去。 */
  var navType = (function () {
    try {
      var n = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (n && n.type) return n.type;
      if (performance.navigation) return performance.navigation.type === 1 ? 'reload' : 'navigate';
    } catch (e) {}
    return 'navigate';
  })();
  var isReload = navType === 'reload';
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }

  /* ---------- 载入扫描线：播完即移除 ----------
     2026-11-12（P1-8）：动画已缩到 140ms，兜底超时同步从 1200 降到 300，
     否则脚本异常时整页会被不透明的遮罩盖住一秒多。 */
  var scan = $('.boot-scan');
  function endBoot() { root.classList.remove('is-booting'); if (scan && scan.parentNode) scan.remove(); }
  if (scan && root.classList.contains('is-booting')) {
    scan.addEventListener('animationend', endBoot);
    setTimeout(endBoot, 300);
  } else { endBoot(); }

  /* ---------- 配色 × 日夜 ---------- */
  /* P2-6：明暗两份 theme-color，只改与当前主题匹配的那一份 */
  var themeMetas = $$('meta[name="theme-color"]');
  function paintChrome() {
    if (!themeMetas.length) return;
    var bg = '';
    try { bg = getComputedStyle(root).getPropertyValue('--bg').trim(); } catch (e) {}
    if (!bg) return;
    var dark = root.getAttribute('data-theme') === 'dark';
    themeMetas.forEach(function (m) {
      var media = m.getAttribute('media') || '';
      if (/dark/i.test(media) === dark) m.setAttribute('content', bg);
    });
  }
  function paintLogo() {
    var img = $('.brand__logo');
    if (!img) return;
    var dark = root.getAttribute('data-theme') === 'dark';
    var next = img.getAttribute(dark ? 'data-src-dark' : 'data-src-light');
    if (next && img.getAttribute('src') !== next) img.setAttribute('src', next);
  }
  function paintTheme() {
    var p = root.getAttribute('data-palette'), t = root.getAttribute('data-theme');
    paintChrome();
    paintLogo();
    $$('[data-palette-btn]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-palette-btn') === p)); });
    $$('[data-theme-btn]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-btn') === t)); });
  }
  $$('[data-palette-btn]').forEach(function (b) {
    b.addEventListener('click', function () {
      root.setAttribute('data-palette', b.getAttribute('data-palette-btn'));
      try { localStorage.setItem('gba-palette', b.getAttribute('data-palette-btn')); } catch (e) {}
      paintTheme();
    });
  });
  $$('[data-theme-btn]').forEach(function (b) {
    b.addEventListener('click', function () {
      root.setAttribute('data-theme', b.getAttribute('data-theme-btn'));
      try { localStorage.setItem('gba-theme', b.getAttribute('data-theme-btn')); } catch (e) {}
      paintTheme();
    });
  });
  paintTheme();
  paintChrome();

  /* ---------- 动画开关（系统 reduced-motion 优先） ---------- */
  var motionBtn = document.getElementById('motion-toggle');
  function paintMotion() {
    if (!motionBtn) return;
    var on = root.getAttribute('data-motion') === 'on', sys = reduce && reduce.matches;
    var label = motionBtn.querySelector('.label');
    if (label) label.textContent = sys ? '系统已关' : (on ? '开' : '关');
    motionBtn.setAttribute('aria-pressed', String(on && !sys));
    motionBtn.disabled = !!sys;
  }
  if (motionBtn) {
    motionBtn.addEventListener('click', function () {
      var m = root.getAttribute('data-motion') === 'on' ? 'off' : 'on';
      root.setAttribute('data-motion', m);
      try { localStorage.setItem('gba-motion', m); } catch (e) {}
      paintMotion();
    });
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', paintMotion);
    paintMotion();
  }

  /* ---------- 外链打开方式（P1-5） ----------
     默认新标签（导航站跳走了就回不来），底栏可关；状态存 localStorage('pcgb-open-new-tab')。
     关 JS 时 HTML 里本来就是 target="_blank"，不至于点了不跳。 */
  var LT_KEY = 'pcgb-open-new-tab';
  var ltBtn = document.getElementById('link-target-toggle');
  function externalLinks() {
    return $$('a[href^="http"]').filter(function (a) {
      try { return a.host && a.host !== location.host; } catch (e) { return true; }
    });
  }
  function applyLinkTarget(on) {
    externalLinks().forEach(function (a) {
      if (on) { if (!a.getAttribute('target')) a.setAttribute('target', '_blank'); }
      else a.removeAttribute('target');
      var rel = a.getAttribute('rel') || '';
      if (rel.split(/\s+/).indexOf('noopener') < 0) a.setAttribute('rel', (rel + ' noopener').trim());
    });
  }
  function paintLinkTarget() {
    var on = true;
    try { if (localStorage.getItem(LT_KEY) === '0') on = false; } catch (e) {}
    if (ltBtn) {
      ltBtn.setAttribute('aria-pressed', String(on));
      var lab = ltBtn.querySelector('.label');
      if (lab) lab.textContent = on ? '开' : '关';
    }
    applyLinkTarget(on);
  }
  if (ltBtn) {
    ltBtn.addEventListener('click', function () {
      var next = ltBtn.getAttribute('aria-pressed') !== 'true';
      try { localStorage.setItem(LT_KEY, next ? '1' : '0'); } catch (e) {}
      paintLinkTarget();
    });
  }
  paintLinkTarget();

  /* ---------- 顶栏页签：锚点 + 平滑滚动（关 JS 时就是普通锚点） ---------- */
  var tabs = $$('.tab[data-scroll]');
  /* 首页类目入口：2026-11-05 之前是 6 个横排 pill（.cat-pill），已经整排撤掉
     （顶栏页签就是同样 5 个类目，纯属重复）。搜索时两者仍要一起过滤、一起高亮，
     所以并成一个集合，下面 hit() / runFilter() 都只认这一份。 */
  var catCards = $$('.cat-card, .cat-tag');
  function hit(key) {
    catCards.forEach(function (c) {
      var on = !!key && (c.getAttribute('data-cat') || '').split(' ').indexOf(key) > -1;
      c.classList.toggle('is-hit', on);
    });
  }
  /* 分类页由构建输出 aria-current="page" 标出「你在哪一类」；
     但下面 applyHash() 在无 hash 时会 pressTab(null) 把它清掉，
     所以先记下来，作为没有 hash 时的默认高亮。 */
  var serverCat = (function () {
    var el = document.querySelector('.tabs a[aria-current]');
    if (!el) return '';
    /* 2026-11-09 方案 A：文章页的高亮落在「文章」页签上，它没有 data-scroll。
       这里若返回空串，会被当成「首页没有当前类目」，进而把「单机游戏」点亮，
       文章页却高亮第一个类目明显是错的。用哨兵表示「构建已标好位置，别接管」。 */
    return el.getAttribute('data-scroll') || '__no_tab_scroll__';
  })();
  function pressTab(id) {
    /* 文章/分类页的当前页由构建器标好；首页锚点逻辑不要把它清成第一项。 */
    if (id === '__no_tab_scroll__') return;
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-scroll') === id;
      t.classList.toggle('is-cur', on);
      t.classList.toggle('is-active', on);
      if (on) t.setAttribute('aria-current', 'location'); else t.removeAttribute('aria-current');
    });
  }
  /* ---------- 点击反馈：页签闪一帧、跳到分组时标题闪一下 ---------- */
  /* 用 class 触发 CSS 动画，结束就摘掉；关动画的用户直接不闪（不影响功能）。
     void el.offsetWidth 是为了让同一个元素连点也能重启动画。 */
  /* 分组标题本身就是带 id 的 <summary class="group-head">，
     所以不能只 querySelector，先看 group 自己是不是标题 */
  function headOf(group) {
    if (!group) return null;
    return group.classList && group.classList.contains('group-head') ? group : group.querySelector('.group-head');
  }

  function flash(el, cls, ms) {
    if (!el || root.getAttribute('data-motion') === 'off') return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, ms || 400);
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function (ev) {
      var id = t.getAttribute('data-scroll');
      var group = document.getElementById('g-' + id);
      if (!group) return;
      ev.preventDefault();
      var det = group.closest('details');
      if (det) det.open = true;
      pressTab(id); hit(id);
      flash(t, 'is-flash', 220);
      flash(headOf(group), 'is-flash', 460);
      group.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      if (history.replaceState) history.replaceState(null, '', '#g-' + id);
    });
  });

  /* 手机端分类快速跳转条：点了也闪目标分组的标题 */
  $$('.tabstrip__item').forEach(function (a) {
    a.addEventListener('click', function () {
      var m = /#g-([a-z0-9-]+)/.exec(a.getAttribute('href') || '');
      var g = m && document.getElementById('g-' + m[1]);
      if (g) flash(headOf(g), 'is-flash', 460);
    });
  });

  /* 搜索词与「当前选中的三级分组」。
     2026-11-03（5.15）：三级分组的选中态放在这里，因为首页站点的显隐统一由
     clipGroups() 决定（它还要管搜索命中和手机端只露 4 条），两边必须看同一份状态，
     否则一搜一切就把分组筛选冲掉了。 */
  var searchTerm = '';
  var searchTerms = [];
  var searchUseTerms = false;
  var subSel = {};
  var catCountFlashT = null;

  /* 搜索命中只在这里定义一次：热门词先按整串找，整库都没有时再按词组找。
     clipGroups() 与结果计数共用同一判断，避免「分组先按旧规则藏掉、卡片后来
     又按新规则显示」——那会留下有结果数却整页空白。 */
  /* 空格不影响站内匹配：B站 / B 站、Steam 史低都能按同一关键词命中。 */
  function normalizeSearch(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, '');
  }
  function makeSearchTerms(q) {
    var terms = [];
    if (!q) return terms;
    /* 先合并连续单字词，避免「B 站」被拆成 B / 站 后过度命中；
       「Steam 史低」这类完整词仍分别保留，供整串失败后任一命中。 */
    var parts = [], single = '';
    String(q).trim().split(/\s+/).forEach(function (raw) {
      var t = normalizeSearch(raw);
      if (!t) return;
      if (t.length === 1) { single += t; return; }
      if (single) { parts.push(single); single = ''; }
      parts.push(t);
    });
    if (single) parts.push(single);
    function add(t) { if (t && terms.indexOf(t) < 0) terms.push(t); }
    add(normalizeSearch(q));
    parts.forEach(function (t) {
      add(t);
      if (t.length >= 3 && /[\u4e00-\u9fa5]/.test(t)) {
        for (var i = 0; i + 2 <= t.length; i++) add(t.substr(i, 2));
      }
    });
    return terms;
  }
  function hitSearchCard(card, useTerms) {
    if (!searchTerm) return true;
    var txt = normalizeSearch(card.textContent);
    return useTerms
      ? searchTerms.some(function (t) { return txt.indexOf(t) > -1; })
      : txt.indexOf(searchTerm) > -1;
  }

  function applyHash(allowScroll) {
    /* allowScroll=false：页面刚加载且是刷新 —— 只恢复分组选中态，不把页面滚过去。
       allowScroll=true：从链接带锚点进来，或用户自己点了锚点 —— 照旧跳到那一组。 */
    /* hash 里可能有中文（子类名），先解一遍 */
    var raw = '';
    try { raw = decodeURIComponent(window.location.hash || ''); } catch (e) { raw = window.location.hash || ''; }
    /* 2026-11-03（5.15）：#tab-<类目 id>-<子类名> —— 三级切换后的地址。
       刷新或把这个链接发出去，都回到同一个分组；顺带把这一组展开并滚过去。 */
    var mt = /^#tab-([a-z0-9-]+)-(.*)$/.exec(raw);
    if (mt) {
      var tabCat = mt[1], tabSub = mt[2] || '';
      var tabGroup = document.querySelector('.site-group[data-cat="' + tabCat + '"]');
      if (tabGroup) {
        var tabDet = tabGroup.querySelector('details');
        if (tabDet) tabDet.open = true;
        pressTab(tabCat);
        hit(tabCat);
        applySub(tabCat, tabSub);
        if (allowScroll) setTimeout(function () { tabGroup.scrollIntoView({ behavior: 'auto', block: 'start' }); }, 60);
      } else {
        /* 分类页上没有 .site-group，但一样有 data-sub-scope，直接切 */
        applySub(tabCat, tabSub);
      }
      return;
    }
    var m = /^#g-([a-z0-9-]+)$/.exec(raw);
    if (!m) { pressTab(serverCat || null); hit(null); return; }
    var group = document.getElementById('g-' + m[1]);
    if (!group) return;
    var det = group.closest('details');
    if (det) det.open = true;
    pressTab(m[1]); hit(m[1]);
    if (allowScroll) setTimeout(function () { group.scrollIntoView({ behavior: 'auto', block: 'start' }); }, 60);
  }
  applyHash(navType === 'navigate');
  window.addEventListener('hashchange', function () { applyHash(true); });

  /* ---------- 手机端：分类快速跳转条跟着当前分组高亮 ---------- */
  var strip = $$('.tabstrip__item');
  if (strip.length && 'IntersectionObserver' in window) {
    var stripMap = {};
    strip.forEach(function (a) {
      var m = /#g-([a-z0-9-]+)/.exec(a.getAttribute('href') || '');
      if (m) stripMap[m[1]] = a;
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = String(en.target.id || '').replace(/^g-/, '');
        strip.forEach(function (a) { a.classList.remove('is-cur', 'is-active'); a.removeAttribute('aria-current'); });
        if (stripMap[id]) {
          stripMap[id].classList.add('is-cur');
          stripMap[id].classList.add('is-active');
          stripMap[id].setAttribute('aria-current', 'location');
          var box = stripMap[id].parentNode;
          if (box && box.scrollLeft !== undefined) {
            box.scrollTo({ left: Math.max(0, stripMap[id].offsetLeft - 24), behavior: scrollBehavior() });
          }
        }
      });
    }, { rootMargin: '-96px 0px -70% 0px', threshold: 0 });
    $$('.group-head[id]').forEach(function (el) { io.observe(el); });
  }

  /* ---------- 手机端：滚动后搜索框收窄 ---------- */
  var sticky = $('.stickytop');
  if (sticky) {
    var onScroll = function () {
      if (window.scrollY > 300) sticky.classList.add('is-tight');
      else sticky.classList.remove('is-tight');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- 手机端：分组默认只显示 4 条 ---------- */
  var mqMobile = window.matchMedia('(max-width: 640px)');
  var groups = $$('.site-group');
  var expanded = {};
  /* 2026-11-03（5.16）：分组折叠状态**不再持久化**。
     原来把每个类目的 open 写进 localStorage，点过一次收起之后下次进来还是收着的，
     站长看到的就是「点进分类，下面的列表默认是收起来的」，而且不记得什么时候收的。
     现在每次进页面一律展开（HTML 本来就带 open，关 JS 也能看到全部链接），
     折叠只是当场看一眼的临时动作；手机端同样展开，条数由「展开其余」控制。 */
  var FOLD_KEY = 'pcgb-fold-groups-v2';
  try { localStorage.removeItem(FOLD_KEY); } catch (e) {}
  function applyFolds() {
    $$('.site-group details').forEach(function (d) { d.open = true; });
  }
  applyFolds();
  applyHash();
  if (mqMobile.addEventListener) mqMobile.addEventListener('change', function () { applyFolds(); applyHash(); });
  /* P0-6：展开过的分组记进 localStorage('pcgb-open-groups')，下次进来不再收回去。
     关 JS 时所有卡片照常显示，只是没有「展开其余」。 */
  var GROUPS_KEY = 'pcgb-open-groups';
  (function () {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(GROUPS_KEY) || '[]'); } catch (e) {}
    if (saved && saved.length) saved.forEach(function (k) { expanded[k] = true; });
  })();
  function saveOpenGroups() {
    try {
      localStorage.setItem(GROUPS_KEY, JSON.stringify(Object.keys(expanded).filter(function (k) { return expanded[k]; })));
    } catch (e) {}
  }

  function clipGroups() {
    /* 首页的分组还没建好时（比如 applyHash 抢在前面跑）直接跳过，
       后面 applyFolds 之后还会再 applyHash 一次，那次才真正生效。 */
    if (!groups || !groups.length) return 0;
    var shownTotal = 0;
    groups.forEach(function (g) {
      var items = $$('.site-card', g);
      var kw = searchTerm;
      var cat = g.getAttribute('data-cat');
      /* 2026-11-03（5.15）：这一组当前选中的三级分组（空串 = 全部） */
      var sub = subSel[cat] || '';
      /* 搜索时全部命中都摊开：手机端不再只露前 4 条，也不显示「展开其余」。 */
      var open = !!kw || expanded[cat] === true || !mqMobile.matches;
      /* 先按「搜索命中 + 三级分组」筛出该显示的，再在手机端取前 4 条。
         顺序不能反：先按 raw 下标取 4，再按分组筛的话，分组里第 5 条以后会被
         全部藏掉，手机上「展开其余」也点不出东西。 */
      var matched = items.filter(function (c) {
        return hitSearchCard(c, searchUseTerms) &&
          (!sub || c.getAttribute('data-sub') === sub);
      });
      var shown = 0;
      items.forEach(function (c) {
        var okQ = hitSearchCard(c, searchUseTerms);
        var okSub = !sub || c.getAttribute('data-sub') === sub;
        var okClip = open || matched.indexOf(c) < 4;
        c.hidden = !(okQ && okSub && okClip);
        if (!c.hidden) shown++;
      });
      shownTotal += shown;
      g.hidden = shown === 0;
      /* 选中具体某一组时，小标题藏掉——chip 上已经写了组名和数量 */
      $$('.sub-head', g).forEach(function (h) { h.hidden = !!sub; });
      var btn = g.querySelector('.group-toggle');
      var rest = matched.length - 4;
      if (mqMobile.matches && !kw && !open && rest > 0) {
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'group-toggle px-btn px-frame';
          btn.addEventListener('click', function () {
            expanded[g.getAttribute('data-cat')] = true;
            saveOpenGroups();
            clipGroups();
          });
          g.appendChild(btn);
        }
        btn.textContent = '展开其余 ' + rest + ' 个';
        btn.setAttribute('aria-expanded', 'false');
        btn.hidden = false;
      } else if (btn) {
        btn.setAttribute('aria-expanded', 'true');
        btn.hidden = true;
      }
      var countEl = g.querySelector('.group-head__count');
      if (countEl) {
        if (!countEl.getAttribute('data-all')) countEl.setAttribute('data-all', countEl.textContent);
        var allTxt = countEl.getAttribute('data-all');
        if (kw) countEl.textContent = matched.length + ' 个匹配';
        else if (sub) countEl.textContent = sub + ' ' + matched.length + ' 个';
        else countEl.textContent = allTxt;
      }
    });
    return shownTotal;
  }

  /* ---------- 站内搜索：索引是唯一结果与计数来源 ---------- */
  var search = document.getElementById('site-search');
  var indexLoaded = false, indexFailed = false, INDEX = null, afterIndex = null;
  function loadIndex() {
    if (indexLoaded) return;
    indexLoaded = true;
    try {
      fetch(ROOT + 'search-index.json').then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d) { indexFailed = true; if (afterIndex) afterIndex(); return; }
          INDEX = d;
          /* 索引异步到达时，按用户已经输入的关键词补一次完整结果。 */
          if (afterIndex) afterIndex();
        }).catch(function () { indexFailed = true; if (afterIndex) afterIndex(); });
    } catch (e) { indexFailed = true; /* file:// 下明确提示索引不可用，不显示错误的 0 条 */ }
  }
  /* 读屏状态只走一个 live region，避免计数器和可见说明重复播报。
     可见说明留在结果区内；清空时结果区隐藏，live region 仍可播报。 */
  function setSearchStatus(message, showVisual) {
    var live = document.getElementById('search-live');
    if (live && live.textContent !== message) live.textContent = message;
    var visual = document.getElementById('search-status');
    if (visual) {
      visual.textContent = showVisual ? message : '';
      visual.hidden = !showVisual;
    }
  }
  function renderExtra(q) {
    var box = document.getElementById('search-extra');
    if (!box) return null;
    if (!q) { box.hidden = true; delete box.dataset.query; return 0; }
    box.hidden = false;
    if (!INDEX) {
      delete box.dataset.query;
      setSearchStatus(indexFailed ? '搜索索引暂不可用，请稍后重试。' : '正在载入搜索结果…', true);
      return null;
    }
    var kw = normalizeSearch(q);
    box.dataset.query = kw;
    function match(arr, textOf) {
      var exact = (arr || []).filter(function (x) { return textOf(x).indexOf(kw) > -1; });
      if (exact.length) return exact;
      /* 热门词整串没有命中时，沿用分词兜底；空白先归一，避免 B站 / B 站 分叉。 */
      var terms = makeSearchTerms(q);
      return (arr || []).filter(function (x) {
        var txt = textOf(x);
        return terms.some(function (t) { return txt.indexOf(t) > -1; });
      });
    }
    var ps = match(INDEX.posts || [], function (p) {
      return normalizeSearch(p.t + ' ' + (p.s || '') + ' ' + (p.c || ''));
    });
    var ts = match(INDEX.tools || [], function (t) {
      return normalizeSearch(t.t + ' ' + (t.d || ''));
    });
    var seen = {}, ss = [];
    match(INDEX.sites || [], function (s) {
      return normalizeSearch(s.n + ' ' + (s.d || '') + ' ' + (s.c || ''));
    }).forEach(function (s) {
      /* 同一个外站可能同时出现在休闲和便捷工具里，结果只展示一次。 */
      if (!s.u || seen[s.u]) return;
      seen[s.u] = 1;
      ss.push(s);
    });
    function renderGroup(id, list, label, kind) {
      var listEl = document.getElementById(id);
      var group = listEl && listEl.closest('.search-extra__group');
      if (!listEl || !group) return;
      group.hidden = list.length === 0;
      var title = group.querySelector('.search-extra__title');
      if (title) title.textContent = label + ' ' + list.length;
      listEl.textContent = '';
      list.forEach(function (x) {
        var href, name, external;
        if (kind === 'site') {
          external = !x.local;
          href = external ? x.u : ROOT + String(x.u).replace(/^\/+/, '');
          name = x.n;
        } else {
          external = false;
          href = ROOT + x.u;
          name = x.t;
        }
        var a = document.createElement('a');
        a.className = 'search-hit px-frame';
        a.href = href;
        if (external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        a.appendChild(document.createTextNode(name));
        var go = document.createElement('span');
        go.className = 'search-hit__go';
        go.textContent = external ? '打开 ›' : (kind === 'post' ? '阅读 ›' : '使用 ›');
        a.appendChild(go);
        listEl.appendChild(a);
      });
    }
    renderGroup('search-posts', ps, '文章', 'post');
    renderGroup('search-tools', ts, '工具', 'tool');
    renderGroup('search-sites', ss, '全站站点', 'site');
    return ps.length + ts.length + ss.length;
  }

  if (search) {
    var empty = document.getElementById('empty-state');
    var counter = document.getElementById('result-count');
    var unit = document.getElementById('result-unit');
    var lastCountShown = null;
    var countFlashT = null;
    var browseParts = null;
    var hadSearchQuery = false;
    function syncBrowse(q) {
      /* 搜索时只保留搜索框和统一结果区；普通分类、横幅、休闲、快捷入口全部退场。
         记住原显隐状态，清空后恢复，尤其最近访问不能凭空出现。 */
      if (!browseParts) {
        browseParts = $$('.feature-strip, .tool-banner, .rec-row, #recent, #site-list-title, .site-total, .site-group--leisure, .new-sites, .quickbar, #cat-more').map(function (el) {
          return { el: el, hidden: el.hidden };
        });
      }
      browseParts.forEach(function (part) {
        part.el.hidden = !!q || (part.el.id === 'recent' ? !part.el.querySelector('.recent__item') : part.hidden);
      });
    }
    function runFilter() {
      /* 切到外部搜索模式时先退出站内筛选，回车才去外站。 */
      var modeEl = document.querySelector('.searchbar__modes .mode[aria-pressed="true"]');
      var inSiteMode = !modeEl || modeEl.getAttribute('data-mode') === 'site';
      var raw = inSiteMode ? search.value.trim() : '';
      var q = normalizeSearch(raw);
      searchTerm = q;
      searchTerms = makeSearchTerms(raw);
      syncBrowse(q);
      catCards.forEach(function (c) { c.hidden = !!q; });
      if (q) {
        groups.forEach(function (g) { g.hidden = true; });
      } else {
        /* 分组显隐、手机折叠仍按原来的 4 条规则恢复。 */
        searchUseTerms = false;
        clipGroups();
      }
      var nExtra = renderExtra(raw);
      /* 索引加载中或失败时不能同时显示「没有找到」，否则会把故障误报成 0 结果。 */
      if (empty) empty.hidden = q ? nExtra !== 0 : true;
      if (counter) {
        counter.textContent = nExtra == null ? '…' : nExtra;
        if (counter.parentNode) counter.parentNode.hidden = !q || nExtra == null || nExtra === 0;
      }
      /* 2026-12-02：结果数变化时闪一帧（220ms 防抖），只提示变化，不打断输入。 */
      if (q && nExtra != null && nExtra !== lastCountShown) {
        lastCountShown = nExtra;
        clearTimeout(countFlashT);
        countFlashT = setTimeout(function () {
          if (counter && counter.parentNode) flash(counter.parentNode, 'is-flash-count', 320);
        }, 220);
      } else if (!q) {
        lastCountShown = null;
        clearTimeout(countFlashT);
      }
      if (unit) unit.textContent = '个结果';
      if (!q) {
        /* 页面初次加载不播报「已清空」；只有用户真正搜过后再清空才提示。 */
        if (hadSearchQuery) setSearchStatus('已清空搜索，显示全部内容。', false);
        hadSearchQuery = false;
      } else {
        hadSearchQuery = true;
        if (nExtra === 0) {
          setSearchStatus('没有找到“' + raw + '”的相关结果，换个关键词试试。', true);
        } else if (nExtra != null) {
          setSearchStatus('找到 ' + nExtra + ' 个结果。', true);
        }
      }
    }

    /* 键盘：`/` 定位到搜索框，`Esc` 清空并退出（2026-11-04）。
       不抢正在输入的地方，也不抢带修饰键的组合（Ctrl+F 之类要留给浏览器）。 */
    function typingIn(el) {
      if (!el) return false;
      var t = (el.tagName || '').toLowerCase();
      return t === 'input' || t === 'textarea' || t === 'select' || el.isContentEditable;
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typingIn(e.target)) {
        e.preventDefault();
        search.focus();
        search.select();
        return;
      }
      if (e.key === 'Escape' && document.activeElement === search && search.value) {
        search.value = '';
        search.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });

    search.addEventListener('input', runFilter);
    search.addEventListener('focus', loadIndex);
    /* 索引晚到时用它补一次渲染（见 loadIndex 里的 afterIndex） */
    afterIndex = runFilter;

    /* 搜索框右边的小 ×：有内容才出现，点一下清空并回到输入状态（2026-11-07 审计）。
       Esc 仍然是「清空并退出」，两条路都通。 */
    var clearBtn = document.getElementById('search-clear');
    function syncClear() {
      if (clearBtn) clearBtn.hidden = !search.value;
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        search.value = '';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        syncClear();
        search.focus();
      });
      search.addEventListener('input', syncClear);
      syncClear();
    }
    var qs = /[?&]q=([^&#]*)/.exec(window.location.search);
    if (qs) { search.value = decodeURIComponent(qs[1].replace(/\+/g, ' ')); syncClear(); }
    loadIndex();
    runFilter();
    if (mqMobile.addEventListener) mqMobile.addEventListener('change', clipGroups);
    window.addEventListener('resize', function () { clearTimeout(runFilter._t); runFilter._t = setTimeout(clipGroups, 150); });
  } else {
    clipGroups();
  }

  /* ---------- 推广链接首次点击弹窗 ---------- */
  var modal = document.getElementById('promo-modal');
  var promoGo = document.getElementById('promo-go');
  var PROMO_KEY = 'gba-promo-ack';
  function promoAcked() { try { return localStorage.getItem(PROMO_KEY) === '1'; } catch (e) { return false; } }
  if (modal && typeof modal.showModal === 'function') {
    $$('a[data-promo]').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        if (promoAcked()) return;
        ev.preventDefault();
        if (promoGo) promoGo.setAttribute('href', a.getAttribute('href'));
        modal.showModal();
      });
    });
    $$('[data-modal-close]').forEach(function (b) {
      b.addEventListener('click', function () { modal.close(); });
    });
    if (promoGo) promoGo.addEventListener('click', function () {
      try { localStorage.setItem(PROMO_KEY, '1'); } catch (e) {}
    });
    modal.addEventListener('click', function (ev) { if (ev.target === modal) modal.close(); });
  }

  /* ---------- 外链点击上报（只有开了统计才生效） ---------- */
  var provider = root.getAttribute('data-analytics') || '';
  var laEvent = root.getAttribute('data-la-event') || '';
  if (provider) {
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest ? ev.target.closest('a[data-track]') : null;
      if (!a) return;
      var tk = String(a.getAttribute('data-track'));
      /* P3-1：上报前校验 {分类}/{slug}，不合规只警告不拦截 */
      if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(tk)) console.warn('[data-track] 命名不规范：', tk);
      var parts = tk.split('/');
      try {
        if (provider === 'baidu' && window._hmt) window._hmt.push(['_trackEvent', '外链', parts[0], parts[1]]);
        else if (provider === 'umami' && window.umami) window.umami.track('outlink', { cat: parts[0], site: parts[1] });
        /* 51LA：事件标识由构建器从 analytics.outlinkEventId 注入；SDK 的合法签名是
           LA.track(事件标识, 属性对象)。统计失败不能影响链接本身跳转。 */
        else if (provider === '51la' && laEvent && window.LA && typeof window.LA.track === 'function') {
          window.LA.track(laEvent, { cat: parts[0], site: parts[1] });
        }
      } catch (e) {}
    }, true);
  }

  /* ---------- 侧栏：桌面常展开，手机默认收起 ---------- */
  var side = document.getElementById('side');
  if (side) {
    var mq = window.matchMedia('(max-width: 640px)');
    var touched = false;
    side.addEventListener('toggle', function () { if (mq.matches) touched = true; });
    function syncSide() {
      if (!mq.matches) { side.open = true; return; }
      if (!touched) side.open = false;
    }
    syncSide();
    if (mq.addEventListener) mq.addEventListener('change', function () { touched = false; syncSide(); });
  }

  /* ---------- 手机端底部栏：分类面板 / 主题面板 / 聚焦搜索 ---------- */
  function openSheet(id) {
    var d = document.getElementById(id);
    if (!d) return false;
    if (typeof d.showModal === 'function') { d.showModal(); return true; }
    return false;
  }
  $$('[data-sheet]').forEach(function (b) {
    b.addEventListener('click', function (ev) {
      var ok = openSheet(b.getAttribute('data-sheet') === 'cats' ? 'cats-sheet' : 'theme-sheet');
      if (ok) ev.preventDefault();
    });
  });
  $$('[data-sheet-close]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = b.closest('dialog');
      if (d) d.close();
    });
  });
  $$('dialog.sheet').forEach(function (d) {
    /* 2026-12-31：点面板里的链接时先关面板——分类抽屉新加的「日常休闲」是首页内锚点 #g-leisure，
       不跳页的话 dialog 会留在屏幕上挡住页面。 */
    d.addEventListener('click', function (ev) {
      if (ev.target === d) { d.close(); return; }
      var a = ev.target.closest ? ev.target.closest('a[href]') : null;
      if (a) d.close();
    });
  });
  $$('[data-focus-search]').forEach(function (b) {
    b.addEventListener('click', function (ev) {
      /* 图鉴列表页有自己的搜索框，底栏不能再把手机用户带回全站搜索。
         详情页没有 #dex-q，此时不拦截，href="../#dex-q" 会先回本代列表。 */
      var dexBox = document.getElementById('dex-q');
      if (dexBox) {
        ev.preventDefault();
        dexBox.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
        setTimeout(function () { dexBox.focus(); dexBox.select && dexBox.select(); }, 120);
        return;
      }
      var box = document.getElementById('site-search') || document.getElementById('top-search');
      if (!box) return;
      ev.preventDefault();
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
      setTimeout(function () { box.focus(); box.select && box.select(); }, 120);
    });
  });
  /* 从详情页底栏进入列表时会带 #dex-q，落页后直接聚焦，省掉再点一次。 */
  if (window.location.hash === '#dex-q') {
    var dexSearchOnLoad = document.getElementById('dex-q');
    if (dexSearchOnLoad) setTimeout(function () { dexSearchOnLoad.focus(); }, 120);
  }

  /* ---------- 页脚邮箱：mailto 由 JS 补，HTML 源码里不出现完整地址（防爬） ---------- */
  $$('a[data-u][data-d]').forEach(function (a) {
    a.setAttribute('href', 'mailto:' + a.getAttribute('data-u') + '@' + a.getAttribute('data-d'));
  });

  /* ---------- 邮箱复制（地址在点击时才拼起来，页面里不出现完整邮箱） ---------- */
  $$('[data-mail-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var box = btn.parentNode.querySelector('.mail');
      if (!box) return;
      var addr = box.getAttribute('data-u') + '@' + box.getAttribute('data-d');
      var done = function () {
        var old = btn.textContent;
        btn.textContent = '已复制';
        setTimeout(function () { btn.textContent = old; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).then(done, function () { window.prompt('复制这个地址：', addr); });
      } else {
        window.prompt('复制这个地址：', addr);
      }
    });
  });

  /* ---------- 侧栏「随机发现」：每次打开换一个 ---------- */
  var rf = document.getElementById('random-find');
  if (rf) {
    var pool = (rf.getAttribute('data-pool') || '').split(',').filter(Boolean);
    if (pool.length > 1) {
      var pick = pool[Math.floor(Math.random() * pool.length)].split('|');
      var link = rf.querySelector('.found__link');
      if (link && pick[1]) { link.setAttribute('href', pick[1]); link.textContent = pick[0]; }
    }
  }

  /* ---------- 手机端：类目卡只留前 8 张，其余折进「更多分类」 ---------- */
  /* details 在模板里默认带 open：桌面靠 CSS 保持展开、手机才折叠。
     只在手机宽度下收起来，关掉 JS 时手机就是 12 张全展开，不会少看 4 个类目。 */
  var catMore = document.getElementById('cat-more');
  if (catMore && window.matchMedia && window.matchMedia('(max-width: 640px)').matches) {
    catMore.removeAttribute('open');
  }

  /* ---------- 最近访问（v1.3 第八节）：只存浏览器本地，不联网、不上传 ---------- */
  (function () {
    var K = 'gba-recent', MAX = 8;
    function load() {
      try { var a = JSON.parse(localStorage.getItem(K) || '[]'); return Array.isArray(a) ? a : []; }
      catch (e) { return []; }
    }
    function save(a) { try { localStorage.setItem(K, JSON.stringify(a.slice(0, MAX))); } catch (e) {} }

    /* 用捕获阶段：卡片内部还有图标和徽标，冒泡到根之前可能被别的处理器拦掉 */
    document.addEventListener('click', function (e) {
      var t = e.target;
      var a = t && t.closest ? t.closest('a[data-sid]') : null;
      if (!a) return;
      var id = a.getAttribute('data-sid');
      if (!id) return;
      var list = load().filter(function (x) { return x.id !== id; });
      list.unshift({
        id: id, n: a.getAttribute('data-name') || '', u: a.href,
        p: a.classList.contains('is-owner-pick') ? 1 : 0, t: Date.now()
      });
      save(list);
    }, true);

    var box = document.getElementById('recent');
    if (!box) return;
    var row = box.querySelector('.recent__row');
    /* 生成器内联一份当前在架的站点 id，用来滤掉已经下架的记录 */
    var ok = window.SITE_IDS || null;

    function render() {
      var list = load().filter(function (x) { return !ok || ok.indexOf(x.id) > -1; });
      row.textContent = '';
      list.forEach(function (x) {
        var a = document.createElement('a');
        a.className = 'recent__item';
        a.href = x.u;
        a.target = '_blank';
        a.rel = x.p ? 'nofollow noopener external noreferrer' : 'noopener noreferrer';
        a.setAttribute('role', 'listitem');
        a.setAttribute('data-sid', x.id);
        a.setAttribute('data-name', x.n);
        var ico = document.createElement('span');
        ico.className = 'recent__ico';
        ico.textContent = (x.n || '?').charAt(0);
        var nm = document.createElement('span');
        /* 一律用 textContent：站名里有标签也不会被当成 HTML 执行 */
        nm.textContent = x.n;
        a.appendChild(ico); a.appendChild(nm);
        row.appendChild(a);
      });
      box.hidden = list.length === 0;
    }

    var clr = box.querySelector('[data-recent-clear]');
    if (clr) clr.addEventListener('click', function () {
      try { localStorage.removeItem(K); } catch (e) {}
      render();
    });
    render();
  })();

  /* ---------- 2026-12-10：本周新收横向滑动时，右端用渐隐代替硬裁切 ----------
     收纳条是 overflow-x:auto 的一行；条目比容器宽时，第二项的「新」角标会正好
     被切在容器边上，看着像坏了。这里只在真的还能往右滑时挂 is-cut，滚到底就摘掉。 */
  (function () {
    var row = document.querySelector('.new-sites__row');
    if (!row) return;
    function sync() {
      var more = row.scrollWidth - row.clientWidth > 1;
      var atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
      row.classList.toggle('is-cut', more && !atEnd);
    }
    row.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();
  })();
  /* ---------- 2026-12-10：桌面侧栏比屏幕高时，不再让它在内部单独滚一条 ----------
     .side 在桌面是 sticky + max-height 跟随视口，内容放不下就冒出第二条滚动条，
     最新文章还会被切在侧栏视口下方。放不下时挂 side--tall 退回普通排版，
     页面只留一条滚动条；能完整放下（大屏）时仍保持跟随。 */
  (function () {
    var side = document.querySelector('.side');
    if (!side) return;
    var desktop = window.matchMedia('(min-width: 1001px)');
    function sync() {
      side.classList.remove('side--tall');
      if (desktop.matches && side.scrollHeight > side.clientHeight + 2) {
        side.classList.add('side--tall');
      }
    }
    window.addEventListener('resize', sync);
    if (desktop.addEventListener) desktop.addEventListener('change', sync);
    window.addEventListener('load', sync);
    sync();
  })();
  /* ---------- 三级类目切换（2026-11-03 / 5.15） ----------
     做法照 toolsdar：点一下 chip，下面那一片站点换成这一组，地址栏跟着写成
     #tab-<类目 id>-<子类名>，刷新和分享都能还原到同一个分组。
     纯前端显隐，不发请求；按钮是 <button>，键盘可以直接用。
     作用域靠一对属性划开：
       nav[data-sub-group="<类目 id>"]  这一排 chip 管哪一类
       [data-sub-scope="<类目 id>"]     这一片站点归哪一类
     首页 12 个类目各有一对，分类页只有一对，所以同一套代码两边都能用，
     点 A 类的 chip 不会把 B 类也筛掉。 */
  /* 分类页本地搜索：只筛当前分类已经渲染出来的卡片，和二级 chip 叠加生效。
     查询不写进地址栏，避免刷新后留下一个看不见的过滤状态。 */
  function renderCategoryScope(groupId) {
    var scope = document.querySelector('[data-sub-scope="' + groupId + '"]');
    if (!scope) return false;
    var box = document.querySelector('[data-cat-search]');
    var input = box ? box.querySelector('#cat-search-q') : null;
    var status = box ? box.querySelector('#cat-search-status') : null;
    var clear = box ? box.querySelector('[data-cat-search-clear]') : null;
    var q = normalizeSearch(input ? input.value : '');
    var sub = subSel[groupId] || '';
    var n = 0;
    $$('.site-card', scope).forEach(function (c) {
      /* 延伸专题卡（宝可梦专区等）也是 .site-card，但它不是收录站点：
         计数不算它，搜索时也不当结果，免得「共 N 个站」多 1 或出现 0 个站还留一张卡。 */
      var isHub = c.classList.contains('site-card--hub');
      var subOk = !sub || c.getAttribute('data-sub') === sub;
      var hay = normalizeSearch((c.textContent || '') + ' ' + (c.getAttribute('href') || ''));
      var searchOk = !q || hay.indexOf(q) > -1;
      var ok = subOk && searchOk && !(isHub && q);
      c.hidden = !ok;
      if (ok && !isHub) n++;
    });
    $$('.sub-head', scope).forEach(function (h) { h.hidden = !!sub || !!q; });
    $$('.sub-group', scope).forEach(function (g) {
      var vis = 0;
      $$('.site-card', g).forEach(function (c) { if (!c.hidden) vis++; });
      g.hidden = vis === 0;
      var d = $('details.sub-more', g);
      if (d) d.open = (!!sub || !!q) && vis > 0;
    });
    if (box) box.classList.toggle('is-searching', !!q || !!sub);
    if (clear) clear.hidden = !q;
    var countEl = document.getElementById('cat-count');
    if (countEl) countEl.textContent = '共 ' + n + ' 个';
    if (status) {
      var statusTxt =
        q && !n ? '没有匹配站点，换个关键词或清空筛选。' :
        q && sub ? '在「' + sub + '」中匹配 ' + n + ' 个站。' :
        q ? '匹配 ' + n + ' 个站。' :
        sub ? '本组 ' + n + ' 个站。' :
        '共 ' + n + ' 个站。';
      var statusChanged = status.textContent !== statusTxt;
      status.textContent = statusTxt;
      /* 2026-12-02：筛选 / 搜索后计数闪一帧，提示「结果变了」。
         输入时按 160ms 防抖，只在停顿后闪一次，不跟着每个按键闪。 */
      if (statusChanged && (q || sub)) {
        clearTimeout(catCountFlashT);
        catCountFlashT = setTimeout(function () { flash(status, 'is-flash-count', 320); }, 160);
      }
    }
    return true;
  }

  function applySub(groupId, sub) {
    if (!groupId) return false;
    var bar = document.querySelector('[data-sub-group="' + groupId + '"]');
    if (!bar) return false;
    var scope = document.querySelector('[data-sub-scope="' + groupId + '"]');
    if (!scope) return false;
    /* 记下这一组选的是哪一组：首页的显隐统一由 clipGroups 管，它得知道 */
    subSel[groupId] = sub;
    $$('[data-sub-filter]', bar).forEach(function (b) {
      var on = b.getAttribute('data-sub-filter') === sub;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('chip--teal', on);
      b.classList.toggle('chip--yellow', !on);
    });
    var group = scope.closest ? scope.closest('.site-group') : null;
    if (group) {
      /* 首页：显隐交给 clipGroups（它还要管搜索和手机端只露 4 条，不能各管各的） */
      clipGroups();
      return true;
    }
    /* 分类页：整页就这一组，搜索与二级筛选统一显隐。 */
    renderCategoryScope(groupId);
    return true;
  }

  /* 把当前分组写进地址栏。replaceState 不触发 hashchange，所以点了 chip 不会跳。
     file:// 下 replaceState 会抛 SecurityError，那时退回直接改 hash。 */
  function writeTabHash(groupId, sub) {
    var frag = sub ? ('tab-' + groupId + '-' + encodeURIComponent(sub)) : '';
    try {
      history.replaceState(null, '', frag ? '#' + frag : window.location.pathname + window.location.search);
    } catch (e) {
      window.location.hash = frag;
    }
  }

  $$('[data-sub-group]').forEach(function (bar) {
    var groupId = bar.getAttribute('data-sub-group');
    $$('[data-sub-filter]', bar).forEach(function (b) {
      b.addEventListener('click', function () {
        var sub = b.getAttribute('data-sub-filter') || '';
        if (!applySub(groupId, sub)) return;
        writeTabHash(groupId, sub);
        /* 2026-12-02：首页点 chip 后让组头闪一帧，视线知道这一组换了内容；
           分类页没有 .site-group，由 renderCategoryScope 闪计数。 */
        var scope = document.querySelector('[data-sub-scope="' + groupId + '"]');
        var g = scope && scope.closest ? scope.closest('.site-group') : null;
        if (g) flash(headOf(g), 'is-flash', 320);
      });
    });
  });

  $$('[data-cat-search]').forEach(function (box) {
    var scope = document.querySelector('.site-grid--wide[data-sub-scope]');
    if (!scope) return;
    var groupId = scope.getAttribute('data-sub-scope');
    var input = box.querySelector('#cat-search-q');
    var clear = box.querySelector('[data-cat-search-clear]');
    function clearSearch() {
      if (!input) return;
      input.value = '';
      renderCategoryScope(groupId);
      input.focus();
    }
    if (input) {
      input.addEventListener('input', function () { renderCategoryScope(groupId); });
      input.addEventListener('search', function () { renderCategoryScope(groupId); });
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && input.value) { ev.preventDefault(); clearSearch(); }
      });
    }
    if (clear) clear.addEventListener('click', clearSearch);
    renderCategoryScope(groupId);
  });

  /* ---------- 2026-11-05（修正文件第 6 / 7 / 8 / 11 条）：搜索范围、大家常找、时间卡 ---------- */
  (function () {
    var MODES = {
      site: null,
      baidu: 'https://www.baidu.com/s?wd=',
      bing: 'https://www.bing.com/search?q=',
      bili: 'https://search.bilibili.com/all?keyword='
    };
    var mode = 'site';
    var modeBtns = $$('.searchbar__modes .mode');
    var box = document.getElementById('site-search');
    var defaultPh = box ? (box.getAttribute('placeholder') || '') : '';

    function paint() {
      modeBtns.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode));
      });
      if (box) {
        box.setAttribute('placeholder', mode === 'site'
          ? defaultPh
          : '输入关键词，回车用' + (mode === 'baidu' ? '百度' : mode === 'bing' ? 'Bing' : 'B站') + '搜');
      }
    }
    modeBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        mode = b.getAttribute('data-mode') || 'site';
        paint();
        if (mode !== 'site' && box && box.value) {
          /* 切到外部搜索时把站内筛选清掉，不然页面会空一片 */
          box.value = '';
          box.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (box) { box.focus(); if (box.select) box.select(); }
      });
    });
    if (box) {
      box.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter' || mode === 'site') return;
        var q = box.value.trim();
        if (!q) return;
        ev.preventDefault();
        window.open(MODES[mode] + encodeURIComponent(q), '_blank', 'noopener');
      });
    }
    paint();

    /* 大家常找：点了填进搜索框 + 触发站内筛选（第 8 条：不跳外站） */
    $$('.hotword').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!box) return;
        mode = 'site';
        paint();
        box.value = b.getAttribute('data-hot') || b.textContent || '';
        box.dispatchEvent(new Event('input', { bubbles: true }));
        box.focus();
        var top = document.querySelector('.home-hero');
        if (top && box.getBoundingClientRect().top < 0) {
          top.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
        }
      });
    });

    /* 时间卡：本地时钟，每秒刷新，不联网（第 6 条） */
    var dEl = document.getElementById('clock-date');
    var wEl = document.getElementById('clock-week');
    var tEl = document.getElementById('clock-time');
    if (dEl && tEl) {
      var WEEK = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
      var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
      var tick = function () {
        var d = new Date();
        dEl.textContent = d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
        if (wEl) wEl.textContent = WEEK[d.getDay()];
        tEl.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
      };
      tick();
      setInterval(tick, 1000);
    }

    /* 第 11 条：一次只有一个页签亮着。
       2026-11-12（P1-1）：原来「首页没有当前类目就默认亮第一个」，
       结果首页、工具页、新手页全都亮着「单机游戏」，像这几页都属于单机。
       现在这几页构建时就不输出 aria-current，这里也不兜底点亮；
       从 #g-xxx 锚点进来时，上面的 applyHash() 仍会点亮对应那一类。 */
  })();


  /* ===== 2026-11-05 第三轮 ===== */
  /* 第 2 条：进新页、刷新、点返回首页都从顶部开始；
     只有带锚点的分类跳转（#g-XXX）才跳到那一组。 */
  (function () {
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
    /* 2026-12-01：白名单之外，页内任何真实存在的锚点也放行。
       以前只认 #g- / #tab- / #site-search，外链进 /start/#fc 这种机种块
       会被拉回顶部，块在下面但看不到。目标元素不存在时才回顶部。 */
    var anchorOk = function () {
      var h = location.hash || '';
      if (!h || h === '#') return false;
      if (/^#g-/.test(h) || /^#tab-/.test(h) || /^#site-search$/.test(h)) return true;
      var id = h.slice(1);
      try { id = decodeURIComponent(id); } catch (e) {}
      return !!document.getElementById(id);
    };
    if (!anchorOk() || isReload) {
      window.scrollTo(0, 0);
      window.addEventListener('load', function () { if (!anchorOk() || isReload) window.scrollTo(0, 0); });
    }
    window.addEventListener('pageshow', function (ev) {
      if (!ev.persisted) return;
      if (!anchorOk()) window.scrollTo(0, 0);
    });
  })();

  /* r2: totop + blog search */
  (function () {
    // 第 9 条：右下角「回到顶部」，下滑一段才出现
    var top = document.querySelector('[data-to-top]');
    if (top) {
      var sync = function () {
        top.classList.toggle('is-on', (window.pageYOffset || document.documentElement.scrollTop) > 300);
      };
      window.addEventListener('scroll', sync, { passive: true });
      sync();
      top.addEventListener('click', function () {
        try { window.scrollTo({ top: 0, behavior: 'smooth' }); }
        catch (e) { window.scrollTo(0, 0); }
      });
    }

    // 第 3 条：文章区表头那个搜索框，只筛文章
    // 2026-11-12（P1-0b）：文章区加了 3 类固定筛选（热门资讯 / 教学类 / 史低类）。
    // 分类和搜索必须叠加算一次，否则打字时会把「分类已经筛掉的卡」又放出来。
    // 只做 /blog/ 这一页：搜索框和 .blog-filter 都只在这个模板里。
    var blogSearch = document.getElementById('blog-search');
    var catBar = document.querySelector('.blog-filter');
    if (blogSearch || catBar) {
      var empty = document.getElementById('blog-empty');
      var catEmpty = document.getElementById('blog-cat-empty');
      var picks = document.querySelector('.blog-picks');
      var listCards = $$('.post-card[data-post-cat], .slot[data-post-cat]');
      var listNote = document.querySelector('.blog-all .blog-h__note');
      var curCat = '';
      function paintBlog() {
        var q = blogSearch ? blogSearch.value.trim().toLowerCase() : '';
        var shown = 0;
        listCards.forEach(function (c) {
          var inCat = !curCat || c.getAttribute('data-post-cat') === curCat;
          var hit = !q || c.textContent.toLowerCase().indexOf(q) > -1;
          var on = inCat && hit;
          c.hidden = !on;
          if (on) shown++;
        });
        /* 「先读这三篇」是跨分类的引导，筛了具体一类就收起来 */
        if (picks) picks.hidden = !!curCat;
        /* 「共 8 篇」在筛选后要跟着变，不然显示 6 篇、标题还写 8 */
        if (listNote) listNote.textContent = (curCat || q) ? ('筛出 ' + shown + ' 个存档') : ('共 ' + listCards.length + ' 个存档');
        if (catEmpty) catEmpty.hidden = !curCat || shown > 0 || !!q;
        if (empty) empty.hidden = !q || shown > 0;
      }
      if (catBar) {
        catBar.addEventListener('click', function (ev) {
          var a = ev.target.closest ? ev.target.closest('[data-blog-cat]') : null;
          if (!a) return;
          ev.preventDefault();
          curCat = a.getAttribute('data-blog-cat') || '';
          $$('[data-blog-cat]', catBar).forEach(function (b) {
            var on = (b.getAttribute('data-blog-cat') || '') === curCat;
            b.classList.toggle('chip--teal', on);
            b.classList.toggle('chip--yellow', !on);
            b.setAttribute('aria-pressed', String(on));
          });
          paintBlog();
          try { history.replaceState(null, '', curCat ? '#cat-' + curCat : location.pathname + location.search); }
          catch (e) {}
        });
        /* 带 #cat- 进来（分享 / 刷新）时还原到那一类 */
        var mc = /^#cat-([a-z0-9-]+)$/.exec(window.location.hash || '');
        if (mc) {
          var hit = $('[data-blog-cat="' + mc[1] + '"]', catBar);
          if (hit) hit.click();
        }
      }
      if (blogSearch) blogSearch.addEventListener('input', paintBlog);
    }
  })();

  /* ---------- 天气（2026-11-05）：访客城市 + 实时温度 ----------
     城市靠 IP 推断，不弹定位权限框；坐标交给 Open-Meteo 取实时天气。
     三步都有超时与失败兜底，任何一步挂了只显示静态文字，不影响页面其余部分。
     数据源：ipwho.is / ipinfo.io / api.ip.sb（IP 归属，依次兜底）、Open-Meteo（天气 / 中文地名，CC BY 4.0）。 */
  (function () {
    var val = document.getElementById('weather-value');
    if (!val) return;
    var cfg = window.SP_WEATHER || {};
    if (cfg.enabled === false) return;
    var KEY = 'sp-weather';
    var TTL = (Number(cfg.cacheMinutes) || 30) * 60000;

    /* WMO 天气代码 → 一句短语。这一行是系统黑体，不受像素字体子集限制。 */
    var WMO = {
      0: '晴', 1: '晴间多云', 2: '多云', 3: '阴',
      45: '雾', 48: '雾', 51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨',
      56: '冻雨', 57: '冻雨', 61: '小雨', 63: '中雨', 65: '大雨',
      66: '冻雨', 67: '冻雨', 71: '小雪', 73: '中雪', 75: '大雪',
      77: '米雪', 80: '阵雨', 81: '阵雨', 82: '强阵雨',
      85: '阵雪', 86: '阵雪', 95: '雷阵雨', 96: '雷阵雨', 99: '雷阵雨'
    };

    function paint(o) {
      var w = WMO[o.code] || '';
      val.textContent = (o.city ? o.city + ' ' : '') + Math.round(o.temp) + '°' + (w ? ' ' + w : '');
    }
    /* 2026-11-30（优化计划 C4）：接口挂了不立刻白一块——先看 24 小时内的旧缓存，
       有就显示旧值并标「（缓存）」，让访客知道这不是实时的；连缓存都没有才提示不可用。 */
    function fail() {
      try {
        var s = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (s && typeof s.temp === 'number' && Date.now() - s.t < 24 * 3600000) {
          paint(s);
          val.textContent += '（缓存）';
          return;
        }
      } catch (e) {}
      val.textContent = '天气暂不可用';
    }

    try {
      var c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c && typeof c.temp === 'number' && Date.now() - c.t < TTL) { paint(c); return; }
    } catch (e) {}

    function getJson(url, ms) {
      var ctl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
      return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
        clearTimeout(timer);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }, function (e) { clearTimeout(timer); throw e; });
    }

    var lat = Number(cfg.fallbackLat) || 39.9042;
    var lon = Number(cfg.fallbackLon) || 116.4074;
    var city = cfg.fallbackCity || '本地';

    /* 三个免注册定位源依次兜底：ipwho.is 偶发 429 限流，
       ipinfo.io 不带 token 也能返回城市与 "纬度,经度"，
       api.ip.sb/geoip 是第三层（2026-11-20 实测 874ms，返回 region/isp）。
       2026-11-12（P0-6）：只认中国境内的定位结果。
       原来不校验国别，IP 被判断成美国机房就给访客显示「刘易斯维尔 12° 晴」；
       现在定位到境外、或者三个源都失败，一律走 fail() 显示「天气暂不可用」，
       不再拿北京坐标冒充「本地」，也不编城市。 */
    function isCN(cc) { return String(cc || '').toUpperCase() === 'CN'; }
    function locate() {
      return getJson('https://ipwho.is/', 3000).then(function (d) {
        if (!d || d.success === false || !isFinite(d.latitude) || !isFinite(d.longitude)) throw new Error('ipwho');
        if (!isCN(d.country_code)) throw new Error('not-cn');
        return { lat: d.latitude, lon: d.longitude, city: d.city || '' };
      }).catch(function () {
        return getJson('https://ipinfo.io/json', 3000).then(function (d) {
          var ll = String((d && d.loc) || '').split(',');
          var la = Number(ll[0]), lo = Number(ll[1]);
          if (!isFinite(la) || !isFinite(lo)) throw new Error('ipinfo');
          if (!isCN(d && d.country)) throw new Error('not-cn');
          return { lat: la, lon: lo, city: (d && d.city) || '' };
        });
      }).catch(function () {
        /* 第三层：ip.sb。ipwho 被限流、ipinfo 偶发不通时顶上。
           它的字段是 country_code / latitude / longitude / city / region。 */
        return getJson('https://api.ip.sb/geoip', 3000).then(function (d) {
          var la = Number(d && d.latitude), lo = Number(d && d.longitude);
          if (!isFinite(la) || !isFinite(lo)) throw new Error('ipsb');
          if (!isCN(d && d.country_code)) throw new Error('not-cn');
          return { lat: la, lon: lo, city: (d && d.city) || (d && d.region) || '' };
        });
      }).catch(function () { return null; });
    }

    function fetchWeather() {
      locate().then(function (loc) {
        /* 定位不到、或者在境外：不猜天气。 */
        if (!loc) throw new Error('no-locate');
        var en = '';
        lat = loc.lat; lon = loc.lon; en = loc.city; if (en) city = en;
        var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(lat) +
                  '&longitude=' + encodeURIComponent(lon) +
                  '&current=temperature_2m,weather_code&timezone=auto';
        /* 2026-11-30（C4）：天气接口偶发抽风（超时/5xx），隔几秒重试一次再认输。 */
        return getJson(url, 5000).catch(function () {
          return new Promise(function (res) { setTimeout(res, 1500); }).then(function () { return getJson(url, 3000); });
        }).then(function (w) {
          var cur = (w && w.current) || {};
          if (typeof cur.temperature_2m !== 'number') throw new Error('no data');
          var out = { city: city, temp: cur.temperature_2m, code: cur.weather_code, t: Date.now() };
          /* 英文城市名转中文，查不到就保留原名 */
          var gurl = 'https://geocoding-api.open-meteo.com/v1/search?name=' +
                     encodeURIComponent(en || '') + '&count=1&language=zh';
          return (en ? getJson(gurl, 3000).catch(function () { return null; }) : Promise.resolve(null))
            .then(function (g) {
              if (g && g.results && g.results[0] && g.results[0].name) out.city = g.results[0].name;
              return out;
            });
        });
      }).then(function (out) {
        paint(out);
        try { localStorage.setItem(KEY, JSON.stringify(out)); } catch (e) {}
      }).catch(fail);
    }

    /* 2026-12-10：网络请求挪到页面 load 之后，不再和首屏抢带宽；
       load 迟迟不来（外部资源卡住）时最多等 3 秒兜底启动。
       超时同步收紧：定位源 5s→3s、天气 8s→5s（重试 4s→3s）、地名 5s→3s。 */
    if (document.readyState === 'complete') {
      fetchWeather();
    } else {
      var weatherStarted = false;
      var startWeather = function () {
        if (weatherStarted) return;
        weatherStarted = true;
        fetchWeather();
      };
      window.addEventListener('load', startWeather, { once: true });
      setTimeout(startWeather, 3000);
    }
  })();

  /* ---------- 2026-11-22：分享弹窗 ----------
     页脚 [data-share="home"] 分享首页；文章页 [data-share="page"] 分享当前这一页。
     网址优先取 og:url / canonical（本地预览时也给出正式域名），标题取 og:title。
     「用手机自带的分享」只在支持 navigator.share 的触屏浏览器里出现，微信内置浏览器不显示。
     17:59 加 Logo、预览卡和「保存分享图」：分享图在本页 canvas 里画，用的都是本站同域图片，
     不会污染画布；字体跟装机向导的分享图一样用 FusionPixel，缺字由系统字体兜底。 */
  (function () {
    var sheet = document.getElementById('share-sheet');
    if (!sheet || typeof sheet.showModal !== 'function') return;
    function meta(sel) { var m = document.querySelector(sel); return m ? (m.getAttribute('content') || m.getAttribute('href') || '') : ''; }
    function q(sel) { return sheet.querySelector(sel); }
    var siteName = meta('meta[property="og:site_name"]') || '存档点';
    function homeUrl() {
      var dom = meta('meta[name="site-domain"]');
      if (dom) return dom.replace(/\/+$/, '') + '/';
      var u = meta('meta[property="og:url"]') || meta('link[rel="canonical"]');
      try { if (u) return new URL('/', u).href; } catch (e) {}
      return location.origin + '/';
    }
    function pageUrl() { return meta('meta[property="og:url"]') || meta('link[rel="canonical"]') || location.href.split('#')[0]; }
    function hostOf(u) { try { return new URL(u).host; } catch (e) { return location.host; } }
    var logo = q('[data-share-logo]'), cardImg = q('[data-share-img]'), cardTitle = q('[data-share-title]'), cardHost = q('[data-share-host]');
    var native = q('[data-share-native]'), weibo = q('[data-share-weibo]'), copy = q('[data-share-copy]'), state = q('[data-share-copy-state]');
    var posterBtn = q('[data-share-poster]'), posterState = q('[data-share-poster-state]'), posterBox = q('[data-share-poster-box]');
    var posterImg = q('[data-share-poster-img]'), posterDl = q('[data-share-poster-dl]');
    var DEF_IMG = ROOT + 'assets/img/og-default.png';
    var cur = { url: '', title: '', img: DEF_IMG, desc: '', home: true };
    var inWx = /MicroMessenger/i.test(navigator.userAgent || '');
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (native) native.hidden = !(navigator.share && touch && !inWx);
    function logoSrc() {
      if (!logo) return '';
      var dark = root.getAttribute('data-theme') === 'dark';
      return logo.getAttribute(dark ? 'data-src-dark' : 'data-src-light') || logo.getAttribute('src') || '';
    }
    $$('[data-share]').forEach(function (b) {
      b.addEventListener('click', function () {
        var isHome = b.getAttribute('data-share') === 'home';
        var cov = isHome ? null : document.querySelector('.post-cover img');
        cur.home = isHome;
        cur.url = isHome ? homeUrl() : pageUrl();
        cur.title = isHome ? siteName : (meta('meta[property="og:title"]') || document.title);
        cur.img = (cov && cov.getAttribute('src')) || DEF_IMG;
        cur.desc = isHome ? meta('meta[name="description"]') : (meta('meta[property="og:description"]') || meta('meta[name="description"]'));
        var ls = logoSrc(); if (logo && ls && logo.getAttribute('src') !== ls) logo.setAttribute('src', ls);
        if (cardImg) cardImg.setAttribute('src', cur.img);
        if (cardTitle) cardTitle.textContent = isHome ? (siteName + ' · 游戏导航') : cur.title;
        if (cardHost) cardHost.textContent = hostOf(cur.url);
        if (weibo) weibo.href = 'https://service.weibo.com/share/share.php?url=' + encodeURIComponent(cur.url) + '&title=' + encodeURIComponent(cur.title);
        if (state) state.textContent = '按一下复制';
        if (posterState) posterState.textContent = '发小红书、抖音 ›';
        if (posterBox) posterBox.hidden = true;
        sheet.showModal();
      });
    });
    if (native) native.addEventListener('click', function () {
      navigator.share({ title: cur.title, url: cur.url }).catch(function () {});
    });
    if (copy) copy.addEventListener('click', function () {
      var done = function () { if (state) state.textContent = '已复制 ✓'; };
      var fallback = function () {
        var ta = document.createElement('textarea');
        ta.value = cur.url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { if (document.execCommand('copy')) done(); else throw 0; }
        catch (e) { if (state) state.textContent = '请手动复制地址栏'; }
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(cur.url).then(done, fallback);
      else fallback();
    });

    /* ---- 分享图：1080×1440 竖图（小红书常用 3:4） ---- */
    var FONT = 'FusionPixel, "Microsoft YaHei", sans-serif';
    function cssv(name, fb) {
      try { var v = getComputedStyle(root).getPropertyValue(name).trim(); return v || fb; } catch (e) { return fb; }
    }
    function loadImg(src) {
      return new Promise(function (res) {
        if (!src) { res(null); return; }
        var im = new Image();
        im.onload = function () { res(im); };
        im.onerror = function () { res(null); };
        im.src = src;
      });
    }
    function wrap(ctx, text, maxW, maxLines) {
      var lines = [], line = '', i = 0;
      text = String(text || '');
      for (; i < text.length; i++) {
        var t = line + text.charAt(i);
        if (line && ctx.measureText(t).width > maxW) {
          lines.push(line); line = text.charAt(i);
          if (lines.length === maxLines) { line = ''; break; }
        } else line = t;
      }
      if (line && lines.length < maxLines) { lines.push(line); i = text.length; }
      if (i < text.length && lines.length) {
        var last = lines[lines.length - 1];
        while (last.length && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
        lines[lines.length - 1] = last + '…';
      }
      return lines;
    }
    function drawPoster() {
      var W = 1080, H = 1440;
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var ctx = c.getContext('2d');
      var bg = cssv('--bg', '#e4e2f4'), ink = cssv('--fg', '#1e1a40'), sub = cssv('--muted', '#4a4580'),
        acc = cssv('--accent', '#5b47d6'), card = cssv('--card', '#fbfaff'), line = cssv('--line', '#4a3fa0');
      var fontReady = (document.fonts && document.fonts.load) ? document.fonts.load('40px FusionPixel').catch(function () {}) : null;
      return Promise.all([loadImg(logoSrc()), loadImg(cur.img), fontReady]).then(function (r) {
        var lg = r[0], cv = r[1], X = 72, CW = W - 144, y = 84;
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = acc;
        ctx.fillRect(0, 0, W, 12); ctx.fillRect(0, H - 12, W, 12); ctx.fillRect(0, 0, 12, H); ctx.fillRect(W - 12, 0, 12, H);
        if (lg) {
          var lh = 104, lw = Math.round(lg.width * lh / lg.height);
          if (lw > CW) { lw = CW; lh = Math.round(lg.height * lw / lg.width); }
          ctx.drawImage(lg, Math.round((W - lw) / 2), y, lw, lh); y += lh + 56;
        } else {
          ctx.fillStyle = ink; ctx.font = '72px ' + FONT; ctx.textAlign = 'center';
          ctx.fillText(siteName, W / 2, y + 76); ctx.textAlign = 'left'; y += 140;
        }
        /* 题图：像素硬阴影 + 粗边框，和站里卡片一个样子 */
        var CH = Math.round(CW * 9 / 16);
        ctx.fillStyle = sub; ctx.fillRect(X + 4, y + 4, CW + 16, CH + 16);
        ctx.fillStyle = line; ctx.fillRect(X - 8, y - 8, CW + 16, CH + 16);
        ctx.fillStyle = card; ctx.fillRect(X, y, CW, CH);
        if (cv) {
          var s = Math.max(CW / cv.width, CH / cv.height), sw = CW / s, sh = CH / s;
          ctx.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, X, y, CW, CH);
        }
        y += CH + 82;
        ctx.textAlign = 'left';
        ctx.fillStyle = acc; ctx.font = '32px ' + FONT;
        ctx.fillText(cur.home ? (siteName + ' · 游戏导航') : (siteName + ' · 文章'), X, y);
        y += 76;
        ctx.fillStyle = ink; ctx.font = '58px ' + FONT;
        var tl = wrap(ctx, cur.home ? (siteName + '：找游戏站，帮你记好了') : cur.title, CW, 3);
        tl.forEach(function (ln) { ctx.fillText(ln, X, y); y += 80; });
        if (cur.desc) {
          y += 6;
          ctx.fillStyle = sub; ctx.font = '32px ' + FONT;
          wrap(ctx, cur.desc, CW, 2).forEach(function (ln) { ctx.fillText(ln, X, y); y += 50; });
        }
        ctx.fillStyle = acc; ctx.fillRect(X, H - 214, CW, 4);
        ctx.fillStyle = ink; ctx.font = '46px ' + FONT;
        ctx.fillText(hostOf(cur.url), X, H - 140);
        ctx.fillStyle = sub; ctx.font = '28px ' + FONT;
        ctx.fillText(cur.home ? '浏览器打开这个网址就能用' : '打开网址后在「文章」里就能找到这篇', X, H - 86);
        return c.toDataURL('image/png');
      });
    }
    function stamp() {
      var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
      return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
    }
    if (posterBtn) posterBtn.addEventListener('click', function () {
      if (posterState) posterState.textContent = '生成中…';
      drawPoster().then(function (url) {
        if (posterImg) posterImg.setAttribute('src', url);
        if (posterDl) { posterDl.href = url; posterDl.setAttribute('download', siteName + '分享图_' + stamp() + '.png'); }
        if (posterBox) { posterBox.hidden = false; if (posterBox.scrollIntoView) posterBox.scrollIntoView({ block: 'nearest' }); }
        if (posterState) posterState.textContent = '已生成，往下看 ↓';
      }).catch(function () {
        if (posterState) posterState.textContent = '生成失败，请直接截图';
      });
    });
  })();

  /* ---------- 2026-11-27：文章存档阅读轨 ----------
     目录由构建器静态输出，锚点本身不依赖脚本；这里只补当前章节、进度和手机折叠。
     进度只描述阅读位置，不估算字数，也不在正文顶部叠加固定大字导航。 */
  (function () {
    var layout = document.querySelector('[data-post-layout]');
    if (!layout) return;
    var article = layout.querySelector('.post-prose');
    var meter = document.getElementById('post-progress');
    var bar = document.getElementById('post-progress-bar');
    var num = document.getElementById('post-progress-num');
    var details = layout.querySelector('.post-toc');
    var links = $$('[data-toc-link]', layout);
    var headings = links.map(function (a) {
      return document.getElementById((a.getAttribute('href') || '').slice(1));
    }).filter(Boolean);
    if (!article || !headings.length) return;
    var active = -1;
    var queued = false;
    var pendingIndex = -1;
    var pendingY = 0;

    function setCurrent(index) {
      if (index === active) return;
      active = index;
      links.forEach(function (a, i) {
        if (i === index) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
      headings.forEach(function (h, i) {
        if (i === index) h.setAttribute('data-reading-current', 'true');
        else h.removeAttribute('data-reading-current');
      });
    }
    function paint() {
      queued = false;
      var y = window.pageYOffset || root.scrollTop || 0;
      var top = article.getBoundingClientRect().top + y;
      var span = Math.max(1, article.offsetHeight - window.innerHeight * .55);
      var pct = Math.max(0, Math.min(100, Math.round((y + window.innerHeight * .25 - top) / span * 100)));
      if (num) num.textContent = pct + '%';
      if (bar) bar.style.width = pct + '%';
      if (meter) meter.setAttribute('aria-valuenow', String(pct));
      var mark = y + window.innerHeight * .28;
      var current = 0;
      headings.forEach(function (h, i) {
        if (h.getBoundingClientRect().top + y <= mark) current = i;
      });
      /* 目录跳转途中持续显示目标章节；平滑滚动被用户接手时立即恢复跟随。 */
      if (pendingIndex >= 0) {
        if (Math.abs(y - pendingY) <= 2) pendingIndex = -1;
        else current = pendingIndex;
      }
      setCurrent(current);
    }
    function schedule() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(paint);
    }
    links.forEach(function (a) {
      a.addEventListener('click', function (ev) {
        var h = document.getElementById((a.getAttribute('href') || '').slice(1));
        if (!h) return;
        ev.preventDefault();
        if (details && window.matchMedia('(max-width: 900px)').matches) details.open = false;
        pendingIndex = headings.indexOf(h);
        pendingY = 0;
        setCurrent(pendingIndex);
        try { history.pushState(null, '', '#' + h.id); } catch (e) {}
        window.requestAnimationFrame(function () {
          var top = h.getBoundingClientRect().top + (window.pageYOffset || root.scrollTop || 0) - 78;
          pendingY = Math.max(0, top);
          window.scrollTo({ top: pendingY, behavior: scrollBehavior() });
          schedule();
        });
      });
    });
    if (details && window.matchMedia('(max-width: 900px)').matches) details.open = false;
    function cancelPending() { pendingIndex = -1; }
    window.addEventListener('wheel', cancelPending, { passive: true });
    window.addEventListener('touchstart', cancelPending, { passive: true });
    window.addEventListener('keydown', function (ev) {
      if (['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', ' '].indexOf(ev.key) >= 0) cancelPending();
    });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', function () { cancelPending(); schedule(); });
    paint();
  })();

  /* ---------- 2026-11-27：手机推荐卡带横轨 ----------
     不自动播放；原生 overflow 负责触控滑动，按钮与方向键只翻到相邻卡片。 */
  (function () {
    $$('[data-rec-rail]').forEach(function (row) {
      var rail = row.querySelector('[data-rec-scroll]');
      if (!rail) return;
      var cards = $$('.rec-slot', rail);
      var prev = row.querySelector('[data-rec-prev]');
      var next = row.querySelector('[data-rec-next]');
      var count = row.querySelector('[data-rec-count]');
      if (!cards.length) return;
      function paint() {
        var left = rail.scrollLeft;
        var max = Math.max(0, rail.scrollWidth - rail.clientWidth);
        if (prev) prev.disabled = left <= 2;
        if (next) next.disabled = left >= max - 2 || max <= 2;
        if (count) {
          var closest = 0;
          var distance = Infinity;
          cards.forEach(function (card, i) {
            var d = Math.abs(card.offsetLeft - rail.offsetLeft - left);
            if (d < distance) { distance = d; closest = i; }
          });
          count.textContent = (closest + 1) + ' / ' + cards.length;
        }
      }
      function move(dir) {
        var current = 0;
        var distance = Infinity;
        var max = Math.max(0, rail.scrollWidth - rail.clientWidth);
        cards.forEach(function (card, i) {
          var d = Math.abs(card.offsetLeft - rail.offsetLeft - rail.scrollLeft);
          if (d < distance) { distance = d; current = i; }
        });
        var target = cards[Math.max(0, Math.min(cards.length - 1, current + dir))];
        if (!target) return;
        var left = Math.max(0, Math.min(max, target.offsetLeft - rail.offsetLeft - 2));
        rail.scrollTo({ left: left, behavior: scrollBehavior() });
        target.focus({ preventScroll: true });
      }
      if (prev) prev.addEventListener('click', function () { move(-1); });
      if (next) next.addEventListener('click', function () { move(1); });
      rail.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowRight') { ev.preventDefault(); move(1); }
        else if (ev.key === 'ArrowLeft') { ev.preventDefault(); move(-1); }
      });
      rail.addEventListener('scroll', paint, { passive: true });
      window.addEventListener('resize', paint);
      paint();
    });
  })();

})();
