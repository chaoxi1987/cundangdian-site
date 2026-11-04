/* 站点交互（原生 JS，无依赖）
   主题 / 页签 / 搜索 / 推广弹窗 / 侧栏折叠 / 手机端底部栏与分组折叠 / 邮箱复制 */
(function () {
  'use strict';
  var root = document.documentElement;
  var ROOT = root.getAttribute('data-root') || '';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  function motionOn() { return root.getAttribute('data-motion') !== 'off'; }
  function scrollBehavior() { return motionOn() ? 'smooth' : 'auto'; }
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }

  /* ---------- 载入扫描线：播完即移除 ---------- */
  var scan = $('.boot-scan');
  function endBoot() { root.classList.remove('is-booting'); if (scan && scan.parentNode) scan.remove(); }
  if (scan && root.classList.contains('is-booting')) {
    scan.addEventListener('animationend', endBoot);
    setTimeout(endBoot, 1200);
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
  /* 首页类目分两层：首行 4 张大卡 + 其余类目的标签条。搜索时两者要一起过滤、
     一起高亮，所以并成一个集合，下面 hit() / runFilter() 都只认这一份。
     2026-11-04（方案 B）：首页改成 6 个横排 pill（.cat-pill），这里一起收进来。 */
  var catCards = $$('.cat-card, .cat-tag, .cat-pill');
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
    return el ? (el.getAttribute('data-scroll') || '') : '';
  })();
  function pressTab(id) {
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
  var subSel = {};

  function applyHash() {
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
        setTimeout(function () { tabGroup.scrollIntoView({ behavior: 'auto', block: 'start' }); }, 60);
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
    setTimeout(function () { group.scrollIntoView({ behavior: 'auto', block: 'start' }); }, 60);
  }
  applyHash();
  window.addEventListener('hashchange', applyHash);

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
    if (!groups || !groups.length) return;
    groups.forEach(function (g) {
      var items = $$('.site-card', g);
      var kw = searchTerm;
      var cat = g.getAttribute('data-cat');
      /* 2026-11-03（5.15）：这一组当前选中的三级分组（空串 = 全部） */
      var sub = subSel[cat] || '';
      var open = expanded[cat] === true || !mqMobile.matches;
      /* 先按「搜索命中 + 三级分组」筛出该显示的，再在手机端取前 4 条。
         顺序不能反：先按 raw 下标取 4，再按分组筛的话，分组里第 5 条以后会被
         全部藏掉，手机上「展开其余」也点不出东西。 */
      var matched = items.filter(function (c) {
        return (!kw || c.textContent.toLowerCase().indexOf(kw) > -1) &&
          (!sub || c.getAttribute('data-sub') === sub);
      });
      var shown = 0;
      items.forEach(function (c, i) {
        var okQ = !kw || c.textContent.toLowerCase().indexOf(kw) > -1;
        var okSub = !sub || c.getAttribute('data-sub') === sub;
        var okClip = open || matched.indexOf(c) < 4;
        c.hidden = !(okQ && okSub && okClip);
        if (!c.hidden) shown++;
      });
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
  }

  /* ---------- 站内搜索：分类卡 + 站点卡 + 文章/工具（索引） ---------- */
  var search = document.getElementById('site-search');
  var indexLoaded = false, INDEX = null;
  function loadIndex() {
    if (indexLoaded) return;
    indexLoaded = true;
    try {
      fetch(ROOT + 'search-index.json').then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (d) { INDEX = d; } }).catch(function () {});
    } catch (e) { /* file:// 下拿不到就算了，站内搜索仍然可用 */ }
  }
  function renderExtra(q) {
    var box = document.getElementById('search-extra');
    if (!box) return;
    if (!q || !INDEX) { box.hidden = true; return; }
    var kw = q.toLowerCase();
    function match(arr, key) {
      return arr.filter(function (x) { return String(x[key] || '').toLowerCase().indexOf(kw) > -1; }).slice(0, 6);
    }
    var ps = match(INDEX.posts || [], 't'), ts = match(INDEX.tools || [], 't');
    var hp = document.getElementById('search-posts'), ht = document.getElementById('search-tools');
    if (hp) hp.innerHTML = ps.length ? ps.map(function (p) {
      return '<a class="side-post px-frame sel" href="' + ROOT + p.u + '">' + p.t + '</a>';
    }).join('') : '<p class="spec-note">没有匹配的文章。</p>';
    if (ht) ht.innerHTML = ts.length ? ts.map(function (t) {
      return '<a class="side-post px-frame sel" href="' + ROOT + t.u + '">' + t.t + '</a>';
    }).join('') : '<p class="spec-note">没有匹配的工具。</p>';
    box.hidden = false;
  }

  if (search) {
    var empty = document.getElementById('empty-state');
    var counter = document.getElementById('result-count');
    var unit = document.getElementById('result-unit');
    var totalCards = catCards.length;
    function runFilter() {
      var q = search.value.trim().toLowerCase();
      searchTerm = q;
      var nCat = 0, nSite = 0;
      catCards.forEach(function (c) {
        var ok = !q || c.textContent.toLowerCase().indexOf(q) > -1;
        c.hidden = !ok; if (ok) nCat++;
      });
      clipGroups();
      groups.forEach(function (g) {
        $$('.site-card', g).forEach(function (c) { if (!c.hidden) nSite++; });
      });
      if (empty) empty.hidden = (nCat + nSite) !== 0;
      /* 2026-11-03：不搜索时不显示「N 个分类」——那是个数字，不是提示；
         有搜索词才出现「N 个结果」。总数改在首屏置顶行右侧写（几类几站）。 */
      /* 有搜索词才出现「N 个结果」；0 条时下面已经有空态提示，这里不再重复一个 0 */
      if (counter) {
        counter.textContent = nCat + nSite;
        if (counter.parentNode) counter.parentNode.hidden = !q || (nCat + nSite) === 0;
      }
      if (unit) unit.textContent = '个结果';
      syncMore(q);
      renderExtra(q);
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

    /* 「更多分类」那块：搜到后 4 张时要自动展开，不然命中了却看不到；
       清空搜索后回到按宽度的默认（手机收起、桌面展开）。 */
    function syncMore(q) {
      var more = document.getElementById('cat-more');
      if (!more) return;
      var hits = 0;
      $$('.cat-card', more).forEach(function (c) { if (!c.hidden) hits++; });
      more.hidden = !!q && hits === 0;
      if (!q) {
        if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) more.removeAttribute('open');
        else more.setAttribute('open', '');
      } else if (hits) {
        more.setAttribute('open', '');
      }
    }
    search.addEventListener('input', runFilter);
    search.addEventListener('focus', loadIndex);
    var qs = /[?&]q=([^&#]*)/.exec(window.location.search);
    if (qs) search.value = decodeURIComponent(qs[1].replace(/\+/g, ' '));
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
    d.addEventListener('click', function (ev) { if (ev.target === d) d.close(); });
  });
  $$('[data-focus-search]').forEach(function (b) {
    b.addEventListener('click', function (ev) {
      var box = document.getElementById('site-search') || document.getElementById('top-search');
      if (!box) return;
      ev.preventDefault();
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
      setTimeout(function () { box.focus(); box.select && box.select(); }, 120);
    });
  });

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
        a.rel = x.p ? 'nofollow noopener external' : 'noopener';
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
  /* ---------- 三级类目切换（2026-11-03 / 5.15） ----------
     做法照 toolsdar：点一下 chip，下面那一片站点换成这一组，地址栏跟着写成
     #tab-<类目 id>-<子类名>，刷新和分享都能还原到同一个分组。
     纯前端显隐，不发请求；按钮是 <button>，键盘可以直接用。
     作用域靠一对属性划开：
       nav[data-sub-group="<类目 id>"]  这一排 chip 管哪一类
       [data-sub-scope="<类目 id>"]     这一片站点归哪一类
     首页 12 个类目各有一对，分类页只有一对，所以同一套代码两边都能用，
     点 A 类的 chip 不会把 B 类也筛掉。 */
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
    /* 分类页：整页就这一组，直接显隐 */
    var n = 0;
    $$('.site-card', scope).forEach(function (c) {
      var ok = !sub || c.getAttribute('data-sub') === sub;
      c.hidden = !ok;
      if (ok) n++;
    });
    /* 选中具体某一组时，小标题可以藏掉——chip 上已经写了组名和数量 */
    $$('.sub-head', scope).forEach(function (h) { h.hidden = !!sub; });
    var countEl = document.getElementById('cat-count');
    if (countEl) countEl.textContent = '共 ' + n + ' 个';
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
      });
    });
  });
})();
