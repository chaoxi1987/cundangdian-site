/* 站点生成器（零依赖）：把源文件编译成可上传的 dist/
   浏览器里被「生成网站.html」调用；Node 里可用 require 调试。
   输入 src：{ '相对路径': 文本字符串 | Uint8Array }（dist/ 之外的全部源文件）
   输出：{ outputs: [{ path, text } | { path, bytes }], report } */
(function (global) {
  'use strict';

  var isNode = (typeof module !== 'undefined' && module.exports);
  var MD = isNode ? require('./md.js') : global.MD;
  var VAL = isNode ? require('./validate.js') : global.SiteValidate;

  /* 依赖没加载时不要在顶层 throw —— 那样 window.SiteBuild 都不会挂上，
     用户点「生成」只会看到一句英文 TypeError。这里先记下来，等 build() 被调用时再用中文抛出去。 */
  var DEP_ERROR = (!MD || !VAL)
    ? '生成器缺依赖：' + (!MD ? 'tools/md.js ' : '') + (!VAL ? 'tools/validate.js ' : '') +
      '没有加载。请检查 生成网站.html 里的 <script> 顺序：md.js → validate.js → icons.js → build.js。'
    : '';

  var TAG_BADGE = {
    external: { cls: 'px-badge--link', icon: '↗', text: '外链', min: true },
    bilibili: { cls: 'px-badge--bili', icon: '▶', text: 'B站' },
    sponsor: { cls: 'px-badge--promo', icon: '★', text: '广告' },
    friend: { cls: 'px-badge--friend', icon: '♥', text: '友链' }
  };
  var TAG_PRIORITY = ['sponsor', 'friend', 'bilibili', 'external'];

  var PAGES = [
    { slug: 'about', file: 'about.md', title: '关于本站', kicker: '关于', mail: true },
    { slug: 'disclaimer', file: 'disclaimer.md', title: '免责声明', kicker: '免责', mail: true },
    { slug: 'privacy', file: 'privacy.md', title: '隐私说明', kicker: '隐私', mail: true },
    { slug: 'rules', file: 'rules.md', title: '收录规则', kicker: '收录', mail: true },
    { slug: 'changelog', file: 'changelog.md', title: '更新日志', kicker: '更新', mail: false }
  ];

  /* 工具：按优先级排列，未做的不写在这里（= 不生成页面、不显示） */
  var TOOLS = [
    { id: 'budget', title: '装机预算分配器', short: '预算分配器', kicker: '预算', icon: 'coin', orb: 'yellow',
      brief: '输入预算，算出每件该花多少',
      desc: '输入预算和用途，算出每样配件该花多少，顺带给个大概能买到的规格。', note: '预算比例是公开装机指南里的常见经验值，可以在后台调整。价格每周在变，站内不存，只做加总。' },
    { id: 'build', title: '配置单生成器', short: '配置单生成器', kicker: '配置', icon: 'pc', orb: 'mint',
      brief: '八件配齐，导一张询价单',
      desc: '配一套拿得出手的机器：型号、接口、功耗、电源全部对齐，生成一张「询价单」——价格留给装机店和店家填。', note: '均衡度只比较档位差，不代表实际性能表现；兼容性只查最常见的四项，机箱限长、显卡厚度、BIOS 版本还得自己确认。' },
    { id: 'psu', title: '电源功耗估算', short: '电源功耗估算', kicker: '电源', icon: 'chip', orb: 'teal',
      brief: '按 CPU 和显卡算要多大电源',
      desc: '按 CPU 和显卡估总功耗，给出建议瓦数，并列出各个瓦数档的余量。', note: '功耗取官网标称值。标称不等于瞬时峰值，高端卡有毫秒级尖峰；以显卡厂商推荐的电源为下限，别低于它。' },
    { id: 'handheld', title: '掌机参数对比', short: '掌机参数对比', kicker: '掌机', icon: 'gb', orb: 'grape',
      brief: '三台并排，比屏幕和参数',
      desc: '最多 3 台并排比参数，下面还有全部机型的屏幕密度排行：同一块游戏，谁的屏更细一眼看得出来。', note: '数据来自厂商官网，价格与库存请以官方页面为准；参数有疑问以官网为准。像素密度由分辨率与尺寸算出，不是厂商标注值。' },
    { id: 'tier', title: '硬件天梯', short: '硬件天梯', kicker: '天梯', icon: 'chart', orb: 'coral',
      brief: '主流 CPU 显卡按档位分组',
      desc: '精简版天梯：主流 CPU 与显卡按档位分组，每季度更新，完整榜单请见专业站。', note: '档位是本站人工划分，不是跑分排名；只收主流型号，完整榜单请看页面里的外链。' },
    { id: 'screen', title: '屏幕分辨率计算', short: '屏幕计算', kicker: '屏幕', icon: 'tv', orb: 'sky',
      brief: '算 PPI、屏幕尺寸和点距',
      desc: '算 PPI、屏幕实际尺寸和点距，最多 3 块屏并排对比。', note: '纯数学计算，结果精确到小数点后两位。' },
    { id: 'pad', title: '在线手柄测试', short: '手柄测试', kicker: '外设', icon: 'pad', orb: 'mint',
      brief: '插上手柄，按键和摇杆逐个试',
      desc: '连上手柄挨个按：哪个键没反应、摇杆回中准不准、扳机行程线不线性、震动马达还转不转，这一页全看得到。',
      note: '在本机浏览器里直接读 Gamepad 接口，不上传、不用装驱动。部分手柄在网页里只认到 4 根轴，是浏览器给的限制，不是手柄坏了。' },
    { id: 'key', title: '键鼠测试', short: '键鼠测试', kicker: '外设', icon: 'pc', orb: 'yellow',
      brief: '按键高亮、同按几键、鼠标双击',
      desc: '敲键盘逐键亮，看有没有坏键、能同时按下几个键；再试鼠标左中右、侧键、双击间隔和滚轮。',
      note: '按键只在本机判定，不记录你按了什么内容。浏览器会拦掉少数系统级组合键（比如 Alt+F4），属于正常现象。' }
  ];

  /* 旧地址 → 新地址（自动生成跳转页，避免死链） */
  var BUILTIN_REDIRECTS = {
    'tools/build-check': 'tools/build',
    'tools/cpu': 'tools/tier',
    'tools/gpu': 'tools/tier',
    /* 2026-11-03 R9：原来指向 index.html#g-deals，canonical 带 # 不合法，改为首页 */
    'tools/deals': '',
    /* 2026-11-03 R1：游戏资源类目删除，旧地址跳到复古专区 */
    'c/resources': 'c/retro/'
  };

  /* ---------------- 小工具 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function render(tpl, vars) {
    return String(tpl).replace(/\{\{([A-Z_0-9]+)\}\}/g, function (_, k) {
      return vars[k] == null ? '' : vars[k];
    });
  }
  function isBin(v) { return v && typeof v !== 'string'; }
  function toText(v) {
    if (typeof v === 'string') return v;
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(v);
    return Buffer.from(v).toString('utf8');
  }
  function dirDepth(path) { return path.split('/').length - 1; }
  function rootFor(path) { return new Array(dirDepth(path) + 1).join('../'); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function urlPath(p) {
    var s = '/' + String(p).replace(/^\/+/, '').replace(/index\.html$/, '');
    return s.replace(/\/{2,}/g, '/');
  }
  function firstChar(name) {
    var s = String(name).trim();
    if (!s) return '?';
    var ch = Array.from(s)[0];
    return /[a-z]/.test(ch) ? ch.toUpperCase() : ch;
  }
  function charLen(s) { return Array.from(String(s || '')).length; }

  /* 站点图标的差异化：同一类目下几十个站原来共用一种形状和一种颜色，
     列表扫下来全是「同一个球换个字」。这里按站点 id 做稳定哈希，
     分别分配 6 种形状和 6 档色调——同一个站每次构建结果都一样，
     不会今天一个样明天一个样。 */
  function hashStr(s) {
    var h = 2166136261;
    s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  /* 色调档：0 = 类目本色，1/2 = 色相左右各转 50°，3/4 = 各转 95°，5 = 淡化。
     用数字不用「tone-mint」这类语义名——同一个角度在青绿类目下偏绿、
     在黄色类目下偏橙，语义名根本对不上，只会让维护的人误判。
     分配见下面 assignIconStyles：同类目里按序号轮转，不是各站独立随机，
     否则 6 个站很可能撞到同一档。 */
  function iconClasses(site) { return site._ico || 'orb--teal sh-0 tone-0'; }

  /* 阅读时长：中文字数 ÷ 400 + 英文词数 ÷ 200，向上取整，最少 1 分钟 */
  function readingMinutes(md) {
    var plain = String(md).replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/[#>*`|\-]/g, ' ');
    var cn = (plain.match(/[\u3400-\u9fff]/g) || []).length;
    var en = (plain.replace(/[\u3400-\u9fff]/g, ' ').match(/[A-Za-z][A-Za-z'-]*/g) || []).length;
    return Math.max(1, Math.ceil(cn / 400 + en / 200));
  }

  function mailParts(email) {
    var i = String(email).indexOf('@');
    if (i < 1) return null;
    return { u: email.slice(0, i), d: email.slice(i + 1) };
  }
  /* 邮箱防爬：把地址拆成两段写进 DOM，中间用 [at] 显示，不出现完整的 mailto 和邮箱字符串 */
  function mailHtml(email, opts) {
    var p = mailParts(email || '');
    if (!p) return '';
    var tag = (opts && opts.tag) || 'span';
    var h = '<' + tag + ' class="mail" data-u="' + esc(p.u) + '" data-d="' + esc(p.d) + '">' +
      esc(p.u) + '<span class="mail__at"><span aria-hidden="true"> [at] </span><span class="sr-only">@</span></span>' + esc(p.d) + '</' + tag + '>';
    if (opts && opts.copy) h += '<button class="mail-copy px-btn px-frame" type="button" data-mail-copy>复制邮箱</button>';
    return h;
  }

  /* ---------------- 主流程 ---------------- */
  function build(src) {
    if (DEP_ERROR) throw new Error(DEP_ERROR);
    var rep = {
      errors: [], warnings: [], stats: {}, missingChars: [],
      links: [], icons: [], generatedAt: new Date().toISOString()
    };
    var outputs = [];
    function out(path, text) { outputs.push({ path: path, text: text }); }
    function outBin(path, bytes) { outputs.push({ path: path, bytes: bytes }); }

    var file = {};
    Object.keys(src).forEach(function (k) { file[k.replace(/\\/g, '/')] = src[k]; });
    function get(p) { return file[p]; }
    function text(p) { return file[p] == null ? null : toText(file[p]); }

    var cfgRaw = text('config.json'), sitesRaw = text('sites.json');
    if (cfgRaw == null) rep.errors.push('找不到 config.json，请确认选的是项目文件夹（里面有 config.json、sites.json）。');
    if (sitesRaw == null) rep.errors.push('找不到 sites.json。');
    if (rep.errors.length) return { outputs: [], report: rep };

    var cfg, siteData;
    try { cfg = JSON.parse(cfgRaw); } catch (e) { rep.errors.push('config.json 不是合法的 JSON：' + e.message); }
    try { siteData = JSON.parse(sitesRaw); } catch (e) { rep.errors.push('sites.json 不是合法的 JSON：' + e.message + '（常见原因：少逗号、多逗号、引号用的是中文引号）'); }
    if (rep.errors.length) return { outputs: [], report: rep };

    var cv = VAL.config(cfg), sv = VAL.sites(siteData, cv.value);
    cv.errors.forEach(function (m) { rep.errors.push(m); });
    cv.warnings.forEach(function (m) { rep.warnings.push(m); });
    sv.errors.forEach(function (m) { rep.errors.push(m); });
    sv.warnings.forEach(function (m) { rep.warnings.push(m); });
    if (rep.errors.length) return { outputs: [], report: rep };

    var C = cv.value, V = sv.value;
    var cats = V.categories, catById = V.catById, cards = V.cards;
    /* url → 站点，给四格 chips 反查语言用（chips 里存的是网址，不是 id） */
    var siteByUrl = {};
    /* id → 站点。2026-11-03（5.10 第 7 条）排头改成引用站点 id，
       名字和网址都跟着站点走，这里按 id 直接取最准（有的排头指去站里的另一个页面）。 */
    var siteById = {};
    V.sites.forEach(function (s) {
      siteByUrl[String(s.url).toLowerCase().replace(/\/+$/, '')] = s;
      siteById[s.id] = s;
    });
    /* 2026-11-03：首页类目区改回「平权栅格」。类目之间本来就是并列关系，
       之前分 4 张大卡 + 7 个标签条，视觉上像有主次，而标签条又和顶栏 tab 功能重复，
       站长指出「剩下的小标签和顶上菜单栏没区别」。现在所有类目一视同仁：
       同样的卡、同样的四格重点网站，靠压缩卡内高度省空间，不靠砍掉一部分入口。 */
    /* 2026-11-03（v1.3 R1）：资源三站不再单独成类，改挂在 platform / retro 末尾的「更多资源」。
       showResources 是站长的一键下架开关：false 时三条和「更多资源」标题从全站消失，
       直接在数据层剔除，首页、分类页、搜索索引、复核清单都跟着干净，不用各处补判断。 */
    var MORE_SUB = '更多资源';
    if (C.showResources === false) {
      var beforeHide = V.sites.length;
      V.sites = V.sites.filter(function (s) { return !s.owner_pick; });
      if (beforeHide !== V.sites.length) {
        rep.warnings.push('showResources 是 false，' + (beforeHide - V.sites.length) + ' 条第三方资源站和「' + MORE_SUB + '」分组已隐藏。');
      }
    }

    /* ---- 站点图标样式：形状 6 种 × 色调 6 档 ----
       原来是「一个类目一个颜色 + 一种圆球」，同类目几十个站扫下去全是同一个图标换个字。
       这里按类目分组、组内按序号轮转分配（起点用类目 id 的哈希错开），
       保证同一类目里 6 种形状和 6 档色调各占若干，不会因为随机撞成一堆同款。
       结果挂在 site._ico 上，全站（首页 / 分类页 / 搜索 / 相关推荐）共用同一套。 */
    (function assignIconStyles() {
      var byCat = {};
      V.sites.forEach(function (s) { (byCat[s.cat] = byCat[s.cat] || []).push(s); });
      Object.keys(byCat).forEach(function (cid) {
        var list = byCat[cid];
        var cat = catById[cid] || {};
        var base = cat.orb || 'teal';
        var shOff = hashStr(cid + '|sh') % 6;
        var toneOff = hashStr(cid + '|tone') % 6;
        list.forEach(function (s, i) {
          s._ico = 'orb--' + base + ' sh-' + ((i + shOff) % 6) + ' tone-' + ((i + toneOff) % 6);
        });
      });
    })();

    /* ---- 模板 ---- */
    var tpl = {};
    ['base', 'home', 'category', 'post', 'list', 'page', 'tool', 'tools', '404', 'start'].forEach(function (n) {
      var t = text('src/templates/' + n + '.html');
      if (t == null) rep.errors.push('缺少模板文件 src/templates/' + n + '.html。');
      tpl[n] = t || '';
    });
    if (rep.errors.length) return { outputs: [], report: rep };
    var iconsSvg = text('src/img/icons.svg') || '';

    /* ---- 数据文件 ---- */
    function readJson(p, fallback) {
      var t = text(p);
      if (t == null) { rep.warnings.push('缺少数据文件 ' + p + '，相关工具会用空数据。'); return fallback; }
      try { return JSON.parse(t); } catch (e) { rep.errors.push(p + ' 不是合法的 JSON：' + e.message); return fallback; }
    }
    var HW = readJson('data/hardware.json', { cpus: [], gpus: [], mem: [], ssd: [], psu: [], budgetRules: {}, psuRule: {}, sources: [] });
    var HH = readJson('data/handhelds.json', { handhelds: [], sources: [] });
    if (rep.errors.length) return { outputs: [], report: rep };

    /* ---- 资源版本号（路径 + 内容，css/js 改了 ?v= 必须变，否则浏览器一直用旧脚本） ---- */
    var verSeed = 0, verKeys = Object.keys(file).sort();
    verKeys.forEach(function (k) {
      var v = file[k];
      var n = typeof v === 'string' ? v.length : (v && v.byteLength) || (v && v.length) || 0;
      verSeed = (verSeed * 31 + k.length + n) % 2147483647;
      if (typeof v === 'string' && n) {
        verSeed = (verSeed * 31 + v.charCodeAt(0) + v.charCodeAt(n >> 1) + v.charCodeAt(n - 1)) % 2147483647;
      }
    });
    var VERSION = verSeed.toString(36).slice(0, 6) || 'v1';

    var ogImage = /^https?:/.test(C.ogImage) ? C.ogImage : ((C.domain || '') + '/' + C.ogImage.replace(/^\//, ''));

    /* ---- 广告位（这一版只预留，enabled 为 false 时什么都不输出） ---- */
    function adSlot(id) {
      if (!C.ads.enabled) return '';
      var snip = C.ads.snippets[id];
      if (!snip) return '';
      return '<aside class="ad-slot" data-slot="' + esc(id) + '" aria-label="广告">' +
        '<span class="ad-slot__tag">广告</span><div class="ad-slot__body">' + snip + '</div></aside>';
    }

    /* ---- 统计脚本（只在允许的页面输出） ---- */
    var ANALYTICS = '';
    if (C.analytics.provider === 'baidu' && C.analytics.id) {
      ANALYTICS = '<script>var _hmt=_hmt||[];(function(){var hm=document.createElement("script");' +
        'hm.src="https://hm.baidu.com/hm.js?' + encodeURIComponent(C.analytics.id) + '";' +
        'var s=document.getElementsByTagName("script")[0];s.parentNode.insertBefore(hm,s);})();</script>';
    } else if (C.analytics.provider === 'umami' && C.analytics.id) {
      ANALYTICS = '<script async src="' + esc(C.analytics.id) + '" data-website-id=""></script>';
    }

    /* ---------------- 文章解析 ---------------- */
    var postCatName = {};
    C.postCategories.forEach(function (c) { postCatName[c.id] = c.name; });
    var posts = [];
    Object.keys(file).forEach(function (p) {
      if (!/^posts\/[^/]+\.md$/.test(p)) return;
      var base = p.replace(/^posts\//, '').replace(/\.md$/, '');
      if (base.charAt(0) === '_' || /模板/.test(base)) return;
      var parsed = MD.parse(text(p));
      var m = parsed.meta;
      var slug = base;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
        rep.errors.push('文章文件名「' + base + '.md」不合规：只能用小写英文、数字和连字符，例如 2026-11-05-rg-35xx-plus.md。');
        return;
      }
      var cat = m.category || 'guide';
      if (!postCatName[cat]) {
        rep.warnings.push('文章「' + (m.title || slug) + '」的 category「' + cat + '」不在 postCategories 里，已按 guide 处理。');
        cat = 'guide';
      }
      var tagNames = String(m.tags || '').split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean);
      var tags = [];
      tagNames.forEach(function (n) {
        if (C.postTags[n]) tags.push({ name: n, slug: C.postTags[n] });
        else rep.warnings.push('文章「' + (m.title || slug) + '」用了标签字典里没有的「' + n + '」，已忽略。要加标签请到 admin.html 的标签页签里新增。');
      });
      posts.push({
        slug: slug,
        title: m.title || slug,
        date: m.date || '',
        summary: m.summary || '',
        cover: m.cover || '',
        cat: cat,
        catName: postCatName[cat],
        tags: tags,
        draft: /^true$|^1$|^是$/.test(String(m.draft || '')),
        ads: !/^false$|^0$|^否$/.test(String(m.ads == null ? 'true' : m.ads)),
        md: parsed.body
      });
      if (!m.date) rep.warnings.push('文章「' + (m.title || slug) + '」没写 date（日期），列表排序会不准。');
    });
    posts = posts.filter(function (p) {
      if (p.draft) { rep.warnings.push('文章「' + p.title + '」标了 draft: true（草稿），这次没有生成。'); return false; }
      return true;
    });
    posts.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.slug).localeCompare(String(a.slug)); });
    rep.stats.posts = posts.length;
    rep.stats.sites = V.sites.length;

    /* ---------------- 公共渲染 ---------------- */
    var YEAR = String(new Date().getFullYear());

    function pickChipHref(u, root) {
      return /^https?:/i.test(u) ? u : root + u.replace(/^\.?\//, '');
    }

    function buildTabs(root, curCat) {
      var h = '<nav class="tabs" aria-label="分类导航">';
      V.categories.forEach(function (c) {
        if (!c.showTab) return;
        if (!V.sites.filter(function (s) { return s.cat === c.id; }).length) return;
        var id = String(c.dataCat).split(' ')[0];
        var href = root ? root + 'index.html#g-' + id : '#g-' + id;
        var cur = curCat && curCat === c.id ? ' aria-current="page"' : '';
        h += '<a class="tab sel" href="' + esc(href) + '" data-scroll="' + esc(id) + '"' + cur + '>' + esc(c.tab) + '</a>';
      });
      /* 类目之后接「文章」：上面 11 个是站外站点清单（点进去还是在本站分类页，
         但内容是别家的站），这个是站内原创阅读区。两者性质不同，所以中间加一道竖线，
         并给文章页签一个实心底，避免被当成第 12 个类目。 */
      h += '<span class="tabs__sep" aria-hidden="true"></span>' +
        '<a class="tab tab--blog" href="' + root + 'blog/" aria-label="文章专区">文章</a>';
      return h + '</nav>';
    }
    /* 站外快捷入口：站长自用的高频网站，点了就离开本站。
       和上面的类目标签刻意拉开：这里是实心按钮 + 外链箭头，那里是无框文字链。 */
    function quickBarHtml() {
      var list = C.quickLinks || [];
      if (!list.length) return '';
      var h = '<nav class="quickbar px-frame" aria-labelledby="quick-links-title">' +
        '<h2 class="label-tab quickbar__title" id="quick-links-title">站外快捷入口<span class="quickbar__hint">点了离开本站</span></h2>' +
        '<div class="quickbar__list">';
      list.forEach(function (q) {
        h += '<a class="qlink sel" href="' + esc(q.url) + '" target="_blank" rel="noopener">' +
          '<span class="qlink__ico orb--' + esc(q.orb || 'teal') + '" aria-hidden="true">' + esc(firstChar(q.name)) + '</span>' +
          '<span class="qlink__name">' + esc(q.name) + '</span>' +
          '<span class="qlink__out" aria-hidden="true">↗</span></a>';
      });
      return h + '</div></nav>';
    }

    function iconBlock(site, cat, root, opts) {
      var icoCls = 'site-card__ico ' + iconClasses(site);
      var ch = esc(firstChar(site.name));
      var src = '';
      /* 第三方资源站只用首字方块：不抓对方的 favicon（v1.3 决策 3） */
      if (!(opts && opts.noIcon) && !site.owner_pick) {
        /* 成品（浏览器缩好的）优先，其次站长上传的原图，最后自动抓取的原图 */
        var hasIcon = file['src/site-icons/' + site.id + '.png'] ||
          file['src/site-icons-custom/' + site.id + '.png'] ||
          file['src/site-icons-raw/' + site.id + '.png'];
        if (hasIcon) src = root + 'assets/site-icons/' + site.id + '.png?v=' + VERSION;
        else if (site.icon && /[.\/]/.test(site.icon)) src = /^(https?:|data:|\/)/i.test(site.icon) ? site.icon : root + site.icon.replace(/^\.?\//, '');
      }
      if (!src) return '<span class="' + icoCls + '" aria-hidden="true"><b>' + ch + '</b></span>';
      return '<span class="' + icoCls + '" aria-hidden="true">' +
        '<img src="' + esc(src) + '" alt="" width="16" height="16" loading="lazy" decoding="async" onerror="this.remove()"><b>' + ch + '</b></span>';
    }

    function badge(site) {
      var items = [];
      /* 第三方资源站必须显示「第三方」文字徽标（v1.3 决策 3），不能被外链的 ↗ 盖掉 */
      if (site.owner_pick) {
        items.push('<span class="px-badge px-badge--third site-card__badge">' +
          '<span class="site-card__badge-txt">第三方</span></span>');
      } else {
        var tag = 'external';
        for (var i = 0; i < TAG_PRIORITY.length; i++) {
          if ((site.tags || []).indexOf(TAG_PRIORITY[i]) > -1) { tag = TAG_PRIORITY[i]; break; }
        }
        var b = TAG_BADGE[tag];
        var cls = 'px-badge ' + b.cls + ' site-card__badge' + (b.min ? ' site-card__badge--min' : '');
        /* P2-1：最常见的「外链」只留 ↗ 图标，文字降级为 sr-only（B站/友链/推广仍显示文字） */
        items.push('<span class="' + cls + '"><span aria-hidden="true">' + b.icon + '</span>' +
          '<span class="site-card__badge-txt' + (b.min ? ' sr-only' : '') + '">' + b.text + '</span></span>');
      }
      /* v1.3 第九节：语言和可访问性各挂一个小徽标，是「这站怎么用」的提示，
         和上面「这站是什么」的徽标并存，不互相替代。zh-partial / unknown 不出徽标，
         unknown 只参与排序。 */
      if (site.lang === 'en' || site.lang === 'ja') {
        var langTxt = site.lang === 'ja' ? '日文' : '英文';
        items.push('<span class="px-badge px-badge--lang site-card__badge" aria-label="' + langTxt + '网站">' +
          '<span aria-hidden="true">' + langTxt + '</span></span>');
      }
      if (site.access === 'proxy') {
        items.push('<span class="px-badge px-badge--proxy site-card__badge" aria-label="国内访问可能需要加速">' +
          '<span aria-hidden="true">需加速</span></span>');
      }
      return '<span class="site-card__badges">' + items.join('') + '</span>';
    }

    function siteCard(site, cat, root) {
      var isRes = !!site.owner_pick;
      var sponsored = (site.tags || []).indexOf('sponsor') > -1;
      /* 2026-11-03（v1.3 决策 3）：第三方资源站一律 nofollow + external，
         并挂 is-owner-pick，自检和样式都靠这个类定位。 */
      var rel = isRes ? 'nofollow noopener external'
        : (sponsored ? 'sponsored nofollow noopener' : 'noopener');
      var extra = sponsored ? ' data-promo="1"' : '';
      /* v1.3 第八节：最近访问靠这两个属性记下点了哪个站，名额和名字都在 HTML 里，
         不必再为 JS 单独发一份数据。 */
      extra += ' data-sid="' + esc(site.id) + '" data-name="' + esc(site.name) + '"';
      /* 2026-11-03：分类页可以按子分类筛选，卡片带上归属，JS 只做显隐，不发第二次请求 */
      if (site.sub) extra += ' data-sub="' + esc(site.sub) + '"';
      var track = ' data-track="' + esc(site.cat) + '/' + esc(site.id) + '"';
      /* P3-2：语义类只增不替，.sel 原样保留 */
      var cls = 'site-card sel is-external' + (sponsored ? ' site-card--promo' : '') +
        (isRes ? ' is-owner-pick' : '');
      /* 打 data-editor-pick；核验日期有值才渲染 <time>，没有就不编 */
      if (isRes) extra += ' data-editor-pick="true"';
      var t = site.verified ? '<time class="site-card__time" datetime="' + esc(site.verified) + '">核验 ' + esc(site.verified) + '</time>' : '';
      /* title：名字放不下时会省略号，悬停能看全，读屏也能读到完整名字 */
      var tip = esc(site.name) + ' — ' + esc(site.desc);
      return '<a class="' + cls + '" href="' + esc(site.url) + '" target="_blank" rel="' + rel + '" title="' + tip + '"' + extra + track + '>' +
        iconBlock(site, cat, root) +
        '<span class="site-card__name">' + esc(site.name) + '</span>' +
        badge(site) +
        '<span class="site-card__desc">' + esc(site.desc) + t + '</span></a>';
    }

    /* 2026-11-03（v1.3 第九节）：组内排序。
       中文且国内可直连的排最前，其次是可访问性还没实测的，再次是英文站，需加速的垫底。
       中文站不足的组也自然按这个序，不会出现「英文站打头」。
       第三方资源站（owner_pick）优先级最高——永远最后，不能被语言排序顶上来。 */
    function accessRank(s) {
      if (s.access === 'proxy') return 3;
      if (s.lang === 'en' || s.lang === 'ja') return 2;
      if (s.access === 'unknown') return 1;
      return 0;
    }
    function byGroupOrder(subs) {
      return function (a, b) {
        var pa = a.owner_pick ? 1 : 0, pb = b.owner_pick ? 1 : 0;
        if (pa !== pb) return pa - pb;
        /* 有子分组的类目先按分组顺序排，保证 sub-head 不会散落在中间 */
        var sa = a.sub ? subs.indexOf(a.sub) : -1, sb = b.sub ? subs.indexOf(b.sub) : -1;
        if (sa !== sb) return sa - sb;
        var ra = accessRank(a), rb = accessRank(b);
        if (ra !== rb) return ra - rb;
        return (a.order || 0) - (b.order || 0);
      };
    }

    /* 二级标题：同一类目内按 sub 分组（目前只有掌机用：硬件 / 系统 / 串流）。
       小标题直接插进 .site-grid，靠 CSS 的 grid-column:1/-1 占满一整行；
       类目没配 subs 时原样输出，不多一个 DOM 节点。 */
    function sitesGridHtml(list, cat, root) {
      var subs = cat.subs || [];
      list = list.slice().sort(byGroupOrder(subs));
      if (!subs.length) return list.map(function (s) { return siteCard(s, cat, root); }).join('\n');
      var counts = {};
      list.forEach(function (s) { var k = s.sub || ''; counts[k] = (counts[k] || 0) + 1; });
      var out = [], last = null;
      list.forEach(function (s) {
        var k = s.sub || '';
        if (k !== last) {
          last = k;
          if (k) {
            /* 「更多资源」多一句免责说明（v1.3 R1 的示例输出） */
            var note = (k === MORE_SUB) ? '<span class="sub-head__note ui">第三方站点，与本站无关</span>' : '';
            out.push('<h3 class="sub-head" data-sub="' + esc(k) + '"><span class="sub-head__name">' + esc(k) + '</span>' + note +
              '<span class="sub-head__count">' + counts[k] + ' 个</span></h3>');
          }
        }
        out.push(siteCard(s, cat, root));
      });
      return out.join('\n');
    }

    /* 首页分组：只显示 home:true 的条目；组头给「全部 N 个 ›」 */
    function siteSections(root) {
      var outHtml = [];
      cats.forEach(function (c) {
        var all = V.sites.filter(function (s) { return s.cat === c.id; });
        if (!all.length) return;
        var list = all.filter(function (s) { return s.home; });
        if (!list.length) list = all;
        /* 2026-11-03 R1：第三方资源站永远排在本组最末，绝不能占第一位。
           CSS 的 order 是双保险；DOM 顺序决定手机端「前 4 条」和高亮。
           第九节的 lang / access 排序在 byGroupOrder 里一起处理。 */
        list = list.slice().sort(byGroupOrder(c.subs || []));
        /* 用 details 做折叠；「查看全部」放在 summary 外面，避免 summary 里嵌 <a>。
           HTML 全部带 open：默认全展开，也只有全展开，关 JS 时才不会丢链接。
           site.js 只负责还原「用户自己收起过」的分组。 */
        var h = '<section class="site-group" data-cat="' + esc(c.id) + '">';
        h += '<a class="group-head__all" href="' + root + 'c/' + esc(c.id) + '/">' +
          (list.length < all.length ? '查看全部 ›' : '分类页 ›') + '</a>';
        h += '<details open>';
        h += '<summary class="group-head" id="g-' + esc(c.id) + '">';
        h += '<span class="px-orb px-orb--sm orb--' + esc(c.orb) + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon) + '"/></svg></span>';
        h += '<span class="group-head__name">' + esc(c.name) + '</span>';
        h += '<span class="group-head__count">' +
          (list.length < all.length ? '本页 ' + list.length + ' · 共 ' + all.length : '共 ' + all.length + ' 个') +
          '</span>';
        h += '</summary>';
        /* 2026-11-03（5.15）：这一组自己的三级切换条。
           首页有 12 组，各切各的：chip 条带 data-sub-group，网格带 data-sub-scope，
           JS 只在同一个 group 内显隐，不会串到别的类目。 */
        h += catSubFilterHtml(c, list, 'cat-subs--group');
        h += '<div class="site-grid" data-sub-scope="' + esc(c.id) + '">';
        h += sitesGridHtml(list, c, root);
        outHtml.push(h + '</div></details></section>');
      });
      return outHtml.join('\n');
    }

    /* 2026-11-03（v1.3 第九节）：四格里也有英文站，点进去前就该知道。
       按 url 反查站点，英文站挂一个「英」角标；中文站和 zh-partial 不加，免得整排花花绿绿。
       查不到对应站点的（外链到本站没收录的页面）按中文处理，不猜。 */
    function chipSite(url) {
      var key = String(url).toLowerCase().replace(/\/+$/, '');
      return siteByUrl[key];
    }
    /* 2026-11-03（5.14）：排头小格。每张卡只画前 4 条——后台可以排更多，
       多出来的排在后面，站长把前面的挪走才露出来（别一次性全铺开）。
       type：demo 演示 / rec 推荐 外观一样；promo 推广 显示「推广」两个字并加 nofollow。 */
    var CHIP_SHOW_LIMIT = 4;
    /* 每个类目收了多少站点，首页卡头上直接写出来（见 catCardHtml）。 */
    var catCountMap = {};
    V.sites.forEach(function (s) { catCountMap[s.cat] = (catCountMap[s.cat] || 0) + 1; });
    function catCount(id) { return catCountMap[id] || 0; }

    /* 2026-11-04（方案 B）：首页不再画这 48 格，改到分类页顶部当「本类常用」。
       理由：首页那 48 格和下面「站点导航」是同一批站，等于说两遍；
       但后台「卡片排头」还得有个地方看得见，否则站长改了没反应。 */
    function chipAnchors(c, root) {
      var out = (c.chips || []).slice(0, CHIP_SHOW_LIMIT).map(function (ch, k) {
        var ext = /^https?:/i.test(ch.url);
        /* 排头引用了站点就按 id 找（名字、网址都跟着站点走），
           没引用就退回按网址反查——两种都能判断是不是英文站。 */
        var cs = ch.siteId ? siteById[ch.siteId] : chipSite(ch.url);
        var foreign = cs && (cs.lang === 'en' || cs.lang === 'ja');
        var mark = foreign
          ? '<span class="chip__mark" aria-hidden="true">' + (cs.lang === 'ja' ? '日' : '英') + '</span>' : '';
        /* 名字长的（Mod Organizer 2）在窄卡片里会显示成省略号，鼠标停上去能看到全名 */
        var tip = ' title="' + esc(ch.label) + (foreign ? ' — ' + (cs.lang === 'ja' ? '日文网站' : '英文网站') : '') + '"';
        var isPromo = ch.type === 'promo';
        var promo = isPromo ? '<span class="chip__promo">推广</span>' : '';
        /* 推广位加 nofollow；演示和推荐不加 */
        var rel = ext ? (isPromo ? ' target="_blank" rel="nofollow noopener"' : ' target="_blank" rel="noopener"') : '';
        /* 2026-11-03（5.16）：chip 底色统一，站点色收成名字前面一个小方块。
           上一版把整块 chip 刷成站点图标色，12 张卡 48 个格子六种色一起铺开，
           远看是一片彩色纸屑，反而找不到重点。现在 chip 一律浅底描边，
           只有 6px 色块跟下面列表的图标同色——识别还在，噪声没了。 */
        var chipTone = '';
        if (cs) {
          var icoCls = cs._ico || '';
          var mBase = /orb--([a-z]+)/.exec(icoCls);
          var mTone = /tone-(\d)/.exec(icoCls);
          if (mTone) chipTone = (mBase ? ' orb--' + mBase[1] : '') + ' tone-' + mTone[1];
        }
        /* 2026-11-03：色点还在，另外把 tone / orb 也挂到 chip 本身，
           让 CSS 能用同一个 --tone-c 给底色加 14% 淡染（只染一层，不成块）。 */
        var cls = 'chip' + (isPromo ? ' chip--promo' : '') + (chipTone ? ' ' + chipTone.trim() : '');
        var dot = chipTone ? '<span class="chip__dot' + chipTone + '" aria-hidden="true"></span>' : '';
        return '<a class="' + cls + '" href="' + esc(pickChipHref(ch.url, root)) + '"' + rel + tip + '>' +
          dot + '<span class="chip__txt">' + esc(ch.label) + '</span>' + mark + promo + '</a>';
      });
      return out.join('');
    }

    function catCardHtml(c, root) {
      var chips = chipAnchors(c, root);
      return '<section class="cat-card px-frame sel" data-cat="' + esc(c.dataCat) + '" aria-labelledby="c-' + esc(c.id) + '">' +
        '<div class="cat-card__head">' +
          '<span class="px-orb cat-card__orb orb--' + esc(c.orb) + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon) + '"/></svg></span>' +
          '<h2 class="cat-card__title" id="c-' + esc(c.id) + '"><a class="sel" href="' + root + 'c/' + esc(c.id) + '/">' + esc(c.name) + '</a></h2>' +
          /* 2026-11-03：卡头右侧补一句「22 个站」。
             6 张卡变宽之后，标题只占左边一小截、右边全是空的，
             加一个数字既填住了空、也回答了「这一类里到底有多少东西」。 */
          '<span class="cat-card__count ui">' + catCount(c.id) + ' 个站</span>' +
        '</div>' +
        '<div class="chips">' + chips + '</div></section>';
    }

    /* 分类页顶部那排「本类常用」：就是原来首页卡里的四个排头，
       换到这里既不跟下面的站点表重复太多（只 4 条），也让后台的排头编辑有意义。 */
    function catChipsHtml(c, root) {
      var body = chipAnchors(c, root);
      if (!body) return '';
      return '<div class="cat-chips"><span class="cat-chips__label ui">本类常用</span>' + body + '</div>';
    }

    /* 2026-11-04（方案 B）：首页不再用「卡 + 2×2 chip」，改成一条 6 格横排。
       理由：那 48 个 chip 跟下面「站点导航」列的是同一批站，等于同样的东西说两遍，
       而且把首屏推到了 500px 以下。现在一格就是「图标 + 类目名 + 数字」，点进去就是全表。 */
    function catPillHtml(c, root) {
      return '<a class="cat-pill px-frame sel" href="' + root + 'c/' + esc(c.id) + '/" data-cat="' + esc(c.dataCat) + '">' +
        '<span class="px-orb px-orb--sm orb--' + esc(c.orb) + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon) + '"/></svg></span>' +
        '<span class="cat-pill__name">' + esc(c.name) + '</span>' +
        '<span class="cat-pill__num ui">' + catCount(c.id) + '</span></a>';
    }

    /* 所有类目用同一张卡：类目名 + 像素图标 + 四格重点网站。
       类目之间是并列关系，所以排列也一视同仁，不再有「主推大卡 / 次级标签」之分。
       2026-11-03（5.15）：12 张卡全部平铺。顶栏页签就是这 12 个类目，
       卡片必须和它一一对应——原来前 8 张进主栅格、后 4 张塞进「更多分类（4）」，
       页面上一看只有 8 个类目，就跟导航对不上了。 */
    function catCardsHtml(root) {
      return cards.map(function (c) { return catCardHtml(c, root); }).join('\n');
    }

    /* 2026-11-03：分类页顶部的子分类切换（参照 toolsdar 那种点 chip 换列表的做法）。
       只有这一类真的分了 ≥2 个子分组才出这一排，没分组的类目不留空行。
       计数直接数站点，站长加站后不用再手改。
       2026-11-03（5.15）：同一个函数也给首页的每个分组用，靠 data-sub-group /
       data-sub-scope 这对属性划分作用域，分类页和首页共用一套 JS。 */
    function catSubFilterHtml(cat, list, extraCls) {
      var subs = cat.subs || [];
      if (!subs.length) return '';
      var counts = {};
      list.forEach(function (s) { var k = s.sub || ''; counts[k] = (counts[k] || 0) + 1; });
      var used = subs.filter(function (k) { return counts[k]; });
      if (used.length < 2) return '';
      var h = '<nav class="filter-row cat-subs' + (extraCls ? ' ' + extraCls : '') +
        '" data-sub-group="' + esc(cat.id) + '" aria-label="' + esc(cat.name) + '的子类筛选">' +
        '<button class="chip chip--teal" type="button" data-sub-filter="" aria-pressed="true">全部 ' +
        '<span class="ui">' + list.length + '</span></button>';
      used.forEach(function (k) {
        h += '<button class="chip chip--yellow" type="button" data-sub-filter="' + esc(k) + '" aria-pressed="false">' +
          esc(k) + ' <span class="ui">' + counts[k] + '</span></button>';
      });
      return h + '</nav>';
    }

    function catSheetHtml(root) {
      return V.categories.filter(function (c) {
        return V.sites.some(function (s) { return s.cat === c.id; });
      }).map(function (c) {
        return '<a class="sheet__item sel" href="' + root + 'c/' + esc(c.id) + '/">' +
          '<span class="px-orb px-orb--sm orb--' + esc(c.orb) + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon) + '"/></svg></span>' +
          esc(c.name) + '</a>';
      }).join('');
    }

    function postCard(p, root, opts) {
      var cover = root + 'assets/' + (p.cover ? 'posts-images/' + p.cover.replace(/^images\//, '') : 'img/covers/' + p.cat + '.png');
      var h = '<a class="post-card px-frame sel" href="' + root + 'blog/' + esc(p.slug) + '/">';
      h += '<img class="post-card__thumb" src="' + esc(cover) + '" alt="" width="96" height="54" loading="lazy" decoding="async">';
      h += '<span class="post-card__body">';
      h += '<span class="post-card__date ui">' + esc(p.date || '') + ' · ' + esc(p.catName) + '</span>';
      h += '<span class="post-card__title">' + esc(p.title) + '</span>';
      if (!(opts && opts.noSummary)) h += '<span class="post-card__summary">' + esc(p.summary || '') + '</span>';
      h += '</span></a>';
      return h;
    }

    function sidePost(p, root) {
      var cover = root + 'assets/' + (p.cover ? 'posts-images/' + p.cover.replace(/^images\//, '') : 'img/covers/' + p.cat + '.png');
      return '<a class="side-post px-frame sel" href="' + root + 'blog/' + esc(p.slug) + '/">' +
        '<img class="side-post__thumb" src="' + esc(cover) + '" alt="" width="48" height="48" loading="lazy" decoding="async">' +
        '<span class="side-post__body"><span class="side-post__title">' + esc(p.title) + '</span>' +
        '<span class="side-post__date">' + esc(p.date || '') + '</span></span></a>';
    }

    function relatedPosts(p, n) {
      var scored = posts.filter(function (q) { return q.slug !== p.slug; }).map(function (q) {
        var score = (q.cat === p.cat) ? 2 : 0;
        p.tags.forEach(function (t) {
          if (q.tags.some(function (x) { return x.slug === t.slug; })) score += 1;
        });
        return { p: q, score: score };
      });
      scored.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return String(b.p.date).localeCompare(String(a.p.date));
      });
      var list = scored.filter(function (x) { return x.score > 0; }).map(function (x) { return x.p; });
      if (list.length < n) {
        posts.forEach(function (q) {
          if (list.length >= n) return;
          if (q.slug === p.slug) return;
          if (list.indexOf(q) > -1) return;
          list.push(q);
        });
      }
      return list.slice(0, n);
    }

    function icpHtml() {
      if (!C.icp) return '<span class="pagefoot__icp">ICP 备案号待填写</span>';
      return '<a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener nofollow">' + esc(C.icp) + '</a>';
    }
    /* 推广位：一条 sponsor 都没有时，图例里的「广告」和弹窗都是死代码——
       与其让审计脚本永远报「有 modal 没触发标记」，不如直接按数据输出。
       以后给某个站打上 sponsor 标签，这两段会自动回来。 */
    var HAS_PROMO = V.sites.some(function (s) { return (s.tags || []).indexOf('sponsor') > -1; });

    /* 2026-11-03（5.16 A5）：首页图例只画页面上真有的徽标。
       以前外链 / B站 / 推广 / 友链四个位置写死在模板里，
       可实际一条推广、一个友链都没有，图例上却还挂着这两个 —— 死图例，
       看图例的人会以为站里有这两种标记。现在按首页真实站点统计，谁有实例才画谁。 */
    var LEGEND_BADGES = (function () {
      var homeSites = V.sites.filter(function (s) { return s.home; });
      var kinds = ['external', 'bilibili', 'sponsor', 'friend'];
      var parts = [];
      kinds.forEach(function (k) {
        var has = homeSites.some(function (s) {
          if (s.owner_pick) return false;   /* 资源站挂的是「第三方」徽标，不算这一类 */
          return (s.tags || []).indexOf(k) > -1;
        });
        if (!has) return;
        var b = TAG_BADGE[k];
        parts.push('      <span class="px-badge ' + b.cls + '"><span aria-hidden="true">' + b.icon + '</span> ' + b.text + '</span>');
      });
      return parts.join('\n');
    })();
    var PROMO_MODAL = HAS_PROMO ? [
      '<dialog class="px-modal" id="promo-modal" aria-labelledby="promo-title">',
      '  <div class="px-modal__box px-frame">',
      '    <div class="px-modal__title"><span id="promo-title">推广链接提示</span><button class="px-modal__close" type="button" data-modal-close aria-label="关闭">关闭</button></div>',
      '    <div class="px-modal__body">',
      '      <p class="body-text">接下来打开的是带推广标记的第三方网站，本站可能从中获得收益。链接内容由对方网站负责，与本站无关。</p>',
      '    </div>',
      '    <div class="px-modal__actions">',
      '      <button class="px-btn px-frame" type="button" data-modal-close>取消</button>',
      '      <a class="px-btn px-frame px-btn--primary" id="promo-go" href="#">继续前往</a>',
      '    </div>',
      '  </div>',
      '</dialog>'
    ].join('\n') : '';

    function psbHtml() {
      if (!C.psb) return '';
      var code = C.psbCode || '';
      var link = /^https?:\/\//.test(code) ? code : 'https://beian.gov.cn/';
      var icon = '<svg class="psb-ico" aria-hidden="true" focusable="false" viewBox="0 0 12 12" width="14" height="14">' +
        '<path fill="currentColor" d="M3 0h6v1H3zM2 1h8v1H2zM1 2h10v1H1zM1 3h2v1H1zM9 3h2v1H9zM1 4h2v1H1zM9 4h2v1H9zM1 5h2v1H1zM9 5h2v1H9zM2 6h2v1H2zM8 6h2v1H8zM2 7h8v1H2zM3 8h6v1H3zM4 9h4v1H4zM5 10h2v1H5z"/></svg>';
      return '<a class="pagefoot__psb" href="' + esc(link) + '" target="_blank" rel="noopener">' + icon + esc(C.psb) + '</a>';
    }

    /* 页脚的「站长自选」入口已随 /picks/ 一起删除，变量名保留，模板不用改 */
    var PICKS_LINK = '';
    var FOOT_MAIL = C.contactEmail
      /* 页脚邮箱做成可点的链接，但 href 由 site.js 在运行时补，静态 HTML 里不出现 mailto */
      ? '<span class="pagefoot__mail">联系：' + mailHtml(C.contactEmail, { tag: 'a' }) + '</span>'
      : '';

    function spriteFrom(svgText, names) {
      var arr = [];
      names.forEach(function (n) {
        var re = new RegExp('<symbol id="pi-' + n + '"[\\s\\S]*?</symbol>');
        var m = re.exec(svgText);
        if (m) arr.push(m[0]);
      });
      if (!arr.length) return '';
      return '<!-- SPRITE:START 由 tools/build.js 按页面实际用到的图标裁剪，换成外部 sprite.svg 时替换这一段即可 -->' +
        '<svg class="pxi-sprite" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">' + arr.join('') + '</svg>' +
        '<!-- SPRITE:END -->';
    }

    function crumbJsonLd(items) {
      var list = items.map(function (it, i) {
        var o = { '@type': 'ListItem', position: i + 1, name: it.name };
        if (it.url) o.item = it.url;
        return o;
      });
      return '<script type="application/ld+json">' + JSON.stringify({
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list
      }) + '</script>';
    }

    /* 首页结构化数据：告诉搜索引擎「这是个站内可搜的导航站」，搜索框走 /?q= */
    function websiteJsonLd() {
      var home = C.domain ? C.domain + '/' : '';
      var o = {
        '@context': 'https://schema.org', '@type': 'WebSite',
        name: C.siteName,
        url: home || undefined,
        description: C.description || undefined,
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: (home || '/') + '?q={search_term_string}' },
          'query-input': 'required name=search_term_string'
        }
      };
      return '<script type="application/ld+json">' + JSON.stringify(o) + '</script>';
    }

    var allText = [];
    function page(tplName, vars, path, meta) {
      meta = meta || {};
      var root = rootFor(path);
      var v = {
        ROOT: root,
        DEFAULT_THEME: C.defaultTheme,
        DEFAULT_PALETTE: C.defaultPalette,
        SITE_NAME: esc(C.siteName),
        /* 2026-11-03（5.16 B2）：站点自己的正式域名，写进 head。
           分享图工具页靠它印页脚网址 —— 本地预览时 canonical 和 location.host
           都是本地地址，印上去等于把 127.0.0.1 发到群里，所以单独给一份权威值。 */
        SITE_DOMAIN: (C.domain && !/example\.(com|org)/i.test(C.domain))
          ? '<meta name="site-domain" content="' + esc(C.domain) + '">' : '',
        TABS: meta.noTabs ? '' : buildTabs(root, meta.cat),
        ICP: icpHtml(), PSB: psbHtml(), YEAR: YEAR,
        PICKS_LINK: PICKS_LINK.replace(/\{\{ROOT\}\}/g, root),
        FOOT_MAIL: FOOT_MAIL,
        LEGEND_BADGES: LEGEND_BADGES, PROMO_MODAL: PROMO_MODAL,
        CAT_SHEET: catSheetHtml(root),
        VERSION: VERSION,
        ANALYTICS: meta.noAnalytics ? '' : ANALYTICS,
        EXTRA_HEAD: meta.extraHead || '',
        EXTRA_BODY: meta.extraBody || '',
        BODY_CLASS: meta.bodyClass || '',
        AN_PROVIDER: (meta.noAnalytics ? '' : C.analytics.provider),
        /* 空属性没有意义还会被审计当成脏 HTML，空的就不输出 */
        ATTR_ROOT: root ? ' data-root="' + esc(root) + '"' : '',
        ATTR_ANALYTICS: (meta.noAnalytics || !C.analytics.provider) ? '' : ' data-analytics="' + esc(C.analytics.provider) + '"',
        /* 2026-11-03（5.16 B1）：未上线保护。config.live 是 false 时，
           全站每页都带 noindex,nofollow —— 站点还在搭，别让搜索引擎先收进去。
           这一处是唯一的 head 拼接点，模板里不各写一遍；
           开了 live 之后，除了本来就该 noindex 的页面（比如 404），其余标签自动消失。 */
        ROBOTS: (!C.live) ? '<meta name="robots" content="noindex, nofollow">'
          : (meta.noindex ? '<meta name="robots" content="noindex, follow">' : '')
      };
      Object.keys(vars || {}).forEach(function (k) { v[k] = vars[k]; });

      var content = render(tpl[tplName], v);
      var used = {};
      content.replace(/#pi-([a-z0-9-]+)/g, function (_, n) { used[n] = 1; });
      (content + v.EXTRA_BODY).replace(/#pi-([a-z0-9-]+)/g, function (_, n) { used[n] = 1; });
      var spriteNames = Object.keys(used);
      if (spriteNames.indexOf('pc') < 0) spriteNames.push('pc');

      var dir = urlPath(path);
      var canonical = C.domain ? C.domain + dir : '';
      var full = render(tpl.base, Object.assign({}, v, {
        CONTENT: content,
        SPRITE: spriteFrom(iconsSvg, spriteNames),
        TITLE: esc(meta.title || C.siteName),
        DESC: esc(meta.desc || C.description),
        CANONICAL_TAG: (meta.noindex || !canonical) ? '' : '<link rel="canonical" href="' + esc(canonical) + '">',
        OG_TITLE: esc(meta.ogTitle || meta.title || C.siteName),
        OG_DESC: esc(meta.desc || C.description),
        OG_IMAGE: ogImage,
        OG_TYPE: meta.ogType || 'website',
        OG_URL: esc(canonical || dir)
      }));
      var leftover = (full.match(/\{\{[A-Z][A-Z0-9_]*\}\}/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; });
      if (leftover.length) {
        rep.errors.push(path + ' 里还有没替换的模板占位符：' + leftover.join(' ') +
          '。多半是某个函数把占位符当普通文字拼进去了，或者 page() 漏传了这个字段。');
      }
      out(path, full);
      allText.push(full);
      return full;
    }

    /* ============ 新手页 /start/（v1.3 第六节） ============ */
    var siteById = {};
    V.sites.forEach(function (s) { siteById[s.id] = s; });
    var BILI = 'https://search.bilibili.com/all?keyword=';
    var CNS = [];
    var cnRaw = text('consoles.json');
    if (cnRaw == null) {
      rep.warnings.push('缺少 consoles.json，新手页的机种段落没有生成。');
    } else {
      try {
        CNS = (JSON.parse(cnRaw).consoles || []);
      } catch (e) {
        rep.errors.push('consoles.json 不是合法的 JSON：' + e.message);
      }
    }

    /* 一个小条目：外链站点，图标取它所属类目的 orb 和 icon */
    function tileHtml(site, label) {
      var c = catById[site.cat] || {};
      return '<a class="mini-tile px-frame sel" href="' + esc(site.url) + '" target="_blank" rel="noopener">' +
        '<span class="px-orb px-orb--xs orb--' + esc(c.orb || 'teal') + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon || 'link') + '"/></svg></span>' +
        '<span>' + esc(site.name) + '</span><span class="ui">' + esc(label || '') + '</span></a>';
    }

    var consoleSections = CNS.map(function (cn) {
      var emus = (cn.emulators || []).map(function (id) {
        var s = siteById[id];
        if (!s) { rep.warnings.push('consoles.json 里「' + cn.name + '」引用了不存在的站点 id：' + id); return ''; }
        return tileHtml(s, '模拟器 ↗');
      }).join('');
      var bili = '<a class="mini-tile px-frame sel" href="' + esc(BILI + encodeURIComponent(cn.guide || (cn.name + ' 模拟器 教程'))) +
        '" target="_blank" rel="noopener">' +
        '<span class="px-orb px-orb--xs orb--' + esc(cn.orb || 'sky') + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-play"/></svg></span>' +
        '<span>B 站中文教程</span><span class="ui">↗</span></a>';
      var hh = '<a class="mini-tile px-frame sel" href="' + esc(rootFor('start/index.html')) + 'tools/handheld/">' +
        '<span class="px-orb px-orb--xs orb--mint"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-gb"/></svg></span>' +
        '<span>哪些掌机能跑</span><span class="ui">对比 ↗</span></a>';
      return '<article class="console-block" id="' + esc(cn.id) + '">' +
        '<h3 class="console-block__head"><span class="px-orb px-orb--sm orb--' + esc(cn.orb || 'sky') + '">' +
        '<svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-arcade"/></svg></span>' +
        esc(cn.name) + ' <span class="ui">' + esc(cn.years || '') + '</span></h3>' +
        '<p class="console-block__intro">' + esc(cn.intro || '') + '</p>' +
        '<div class="console-block__links">' + emus + bili + hh + '</div></article>';
    }).join('\n');

    /* 八个机种格：2026-11-04（方案 B）从首页搬到「复古掌机」分类页顶部。
       这些格子点进去是模拟器官网和教程，不是能直接玩的游戏，放在首页容易被误解；
       找机种的人本来就在复古掌机这一类里。 */
    function consoleTilesHtml(root) {
      return CNS.map(function (cn) {
        return '<a class="console-tile px-frame sel" href="' + esc(root) + 'start/#' + esc(cn.id) + '">' +
          '<span class="px-orb px-orb--sm orb--' + esc(cn.orb || 'sky') + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-arcade"/></svg></span>' +
          '<span class="console-tile__name">' + esc(cn.name.split(' ')[0]) + '</span></a>';
      }).join('\n');
    }

    /* 首屏路线按钮：首页和 /start/ 共用一套，只是相对路径不同 */
    var ROUTES = [
      { id: 'retro', t: '我想玩老游戏', d: '按机种挑模拟器', href: 'start/#retro' },
      { id: 'handheld', t: '我想买掌机', d: '先定用途再挑机器', href: 'tools/handheld/' },
      { id: 'deals', t: '我想省钱买正版', d: '史低、周免、会免', href: 'start/#deals' },
      { id: 'all', t: '新手从这里开始', d: '三条路一次看完', href: 'start/' }
    ];
    function routeHtml(root, cls) {
      return ROUTES.map(function (r) {
        return '<a class="' + (cls || 'start-route px-frame sel') + (r.id === 'all' ? ' start-route--accent' : '') +
          '" href="' + esc(root + r.href) + '">' +
          '<span class="start-route__title">' + esc(r.t) + '</span>' +
          '<span class="start-route__desc ui">' + esc(r.d) + '</span></a>';
      }).join('\n');
    }

    function linkRow(ids) {
      return '<div class="console-block__links">' + ids.map(function (id) {
        var s = siteById[id];
        return s ? tileHtml(s, '↗') : '';
      }).join('') + '</div>';
    }

    page('start', {
      START_ROUTES: routeHtml(rootFor('start/index.html')),
      CONSOLE_SECTIONS: consoleSections,
      HANDHELD_LINKS: linkRow(['steam-deck', 'anbernic', 'muos', 'rocknix', 'knulli', 'bili-handheld']),
      DEALS_LINKS: linkRow(['steam', 'epic-', 'sonkwo', 'isthereanydeal', 'steamdb', 'epic-free'])
    }, 'start/index.html', {
      title: '新手从这里开始 · ' + C.siteName,
      desc: '玩老游戏、买掌机、省钱买正版三条路线：按机种选模拟器、挑开源掌机、查史低和周免，每一步都链到站内已收站点。',
      extraHead: crumbJsonLd([{ name: '首页', url: C.domain + '/' }, { name: '新手从这里开始', url: C.domain + '/start/' }])
    });

    /* ============ 首页 ============ */
    var sideTools = '<div class="side-tools">';
    TOOLS.forEach(function (t) {
      sideTools += '<a class="tool-card tool-card--mini px-frame sel" href="tools/' + t.id + '/">' +
        '<span class="px-orb orb--' + t.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + t.icon + '"/></svg></span>' +
        '<span class="tool-card__body"><span class="tool-card__title">' + esc(t.short) + '</span>' +
        '<span class="tool-card__desc">' + esc(t.brief || t.desc) + '</span></span></a>';
    });
    sideTools += '<a class="side-tools__more" href="tools/">八个工具一起看 ›</a></div>';
    // 随机发现：取复古专区第一条（关 JS 时的默认），JS 打开后随机换
    /* 随机发现池：资源站不进（v1.3 决策 3 的「不进推荐位」） */
    var foundPool = V.sites.filter(function (s) { return s.home && !s.owner_pick && (s.tags || []).indexOf('sponsor') < 0; });
    /* 兜底链接必须和 data-pool 第一项一致，否则关 JS 时显示 A、开 JS 换 B，两套数据源对不上 */
    var foundDefault = foundPool[0];
    if (foundDefault) {
      sideTools += '<div class="found" id="random-find" data-pool="' + esc(foundPool.slice(0, 40).map(function (s) { return s.name + '|' + s.url; }).join(',')) + '">' +
        '<span class="found__label ui">随机发现</span>' +
        '<a class="found__link sel" href="' + esc(foundDefault.url) + '" target="_blank" rel="noopener">' + esc(foundDefault.name) + '</a>' +
        '</div>';
    }
    var sideNotice = C.notice ? '<p class="side-notice px-frame">' + esc(C.notice) + '</p>' : '';
    var newsPost = posts.filter(function (p) { return p.cat === 'news'; })[0];
    if (newsPost) {
      sideNotice += '<a class="side-news px-frame sel" href="blog/' + esc(newsPost.slug) + '/">' +
        '<span class="ui side-news__label">最新新机</span><span class="side-news__title">' + esc(newsPost.title) + '</span></a>';
    }

    /* 首屏推荐位：2026-11-04 站长要求「留一部分以后接广告做推荐用」。
       现在是 4 个等宽格，有置顶站就填置顶站；空着的格子保留虚线位，
       以后换成广告图只要替换里面的内容，布局不用再动。 */
    var pinSites = V.sites.filter(function (s) { return s.pin; });
    function recSlotsHtml() {
      var SLOTS = 4;
      var out = [];
      for (var i = 0; i < SLOTS; i++) {
        var s = pinSites[i];
        if (!s) {
          out.push('<span class="rec-slot rec-slot--empty" aria-hidden="true">推荐位</span>');
          continue;
        }
        var c = catById[s.cat] || {};
        var promo = s.pinPromo ? '<span class="rec-slot__promo">推广</span>' : '';
        var rel = s.pinPromo ? ' target="_blank" rel="nofollow noopener"' : ' target="_blank" rel="noopener"';
        out.push('<a class="rec-slot px-frame sel" href="' + esc(s.url) + '"' + rel +
          ' title="' + esc(s.name) + ' — ' + esc(s.desc) + '">' +
          '<span class="px-orb px-orb--xs orb--' + esc(c.orb || 'teal') + '">' +
          '<svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon || 'doc') + '"/></svg></span>' +
          '<span class="rec-slot__name">' + esc(s.name) + '</span>' + promo + '</a>');
      }
      return '<div class="rec-row" aria-label="推荐位">' +
        '<span class="rec-row__label ui">推荐</span>' + out.join('') + '</div>';
    }

    /* 本周新增：只认 sites.json 里的 added 字段（YYYY-MM-DD），7 天内算数。
       老站点没写 added 就不参与，宁可不显示也不猜。 */
    function newLineHtml() {
      var cutoff = Date.now() - 7 * 24 * 3600 * 1000;
      var list = V.sites.filter(function (s) {
        if (!s.added) return false;
        var t = Date.parse(s.added + 'T00:00:00');
        return !isNaN(t) && t >= cutoff;
      });
      if (!list.length) return '';
      return '<p class="home-hero__new">本周新增 <b>' + list.length + '</b> 个站 · ' +
        '<a href="#site-list-title">往下看是哪些</a></p>';
    }

    page('home', {
      /* 方案 B：6 个类目压成一条横排，48 个 chip 不再在首页重复一遍 */
      CAT_PILLS: cards.map(function (c) { return catPillHtml(c, ''); }).join('\n'),
      CAT_TOTAL: String(cards.length),
      TAGLINE: esc(C.tagline),
      SUBLINE: esc(C.subline),
      /* 「本周新增」：靠 sites.json 里的 added（YYYY-MM-DD）算，7 天内才算数。
         没有 added 字段的老站点不参与——总比按文件时间瞎猜准。 */
      NEW_LINE: newLineHtml(),
      /* 2026-11-03：首页不再渲染那四颗路线按钮（/start/ 页仍用 ROUTES）。
         「我想玩老游戏」读起来像点进去就能玩，备案口径上不吃。 */
      CONSOLE_TILES: '',
      REC_SLOTS: recSlotsHtml(),
      QUICK_LINKS: quickBarHtml(),
      SITE_SECTIONS: siteSections(''),
      /* 图例说「全站 N 个」，所以给总数，不是首页可见数 */
      SITE_COUNT: String(V.sites.length),
      LATEST_POSTS: posts.slice(0, 3).map(function (p) { return sidePost(p, ''); }).join('\n') ||
        '<p class="spec-note">还没有文章。写好第一篇后重新生成，这里会自动出现。</p>',
      SIDE_TOOLS: sideTools,
      SIDE_NOTICE: sideNotice,
      SIDE_AD: adSlot('home-side'),
      AD_HOME_END: adSlot('home-end')
    }, 'index.html', {
      /* 定位改成「怀旧领头」后，标题里的「单机玩家从买到玩」和首屏定位句不再一致 */
      title: C.siteName + (C.siteNameCN ? ' · ' + C.siteNameCN : '') + ' · 怀旧游戏导航',
      desc: C.description,
      extraHead: websiteJsonLd(),
      /* 最近访问要能滤掉已下架的站，这里内联一份在架 id。
         只放 id，不放名字和地址（约 2KB），也不能塞进 localStorage 之外的地方 */
      extraBody: '<script>window.SITE_IDS=' + JSON.stringify(V.sites.map(function (s) { return s.id; })) + ';</script>'
    });

    /* ============ 分类落地页 ============ */
    var toolById = {};
    TOOLS.forEach(function (t) { toolById[t.id] = t; });

    /* 2026-11-03（5.16 A5）：这一类没有相关工具 / 没有相关文章时，整块不输出。
       以前固定渲染「标题 + 空容器 + 一句说明」，
       12 个分类里 10 个的工具段、10 个的文章段都空着，页面上就是 20 个空区块。
       现在按数据决定渲不渲染 —— 是真的不输出，不是拿 CSS 藏起来。 */
    function catRelBlock(id, title, innerHtml) {
      if (!innerHtml) return '';
      return '  <section class="cat-rel" aria-labelledby="' + id + '">\n' +
        '    <h2 class="label-tab" id="' + id + '">' + title + '</h2>\n' +
        '    ' + innerHtml + '\n' +
        '  </section>';
    }

    cats.forEach(function (c) {
      var list = V.sites.filter(function (s) { return s.cat === c.id; });
      var root = '../../';
      var relTools = (c.tools || []).map(function (id) { return toolById[id]; }).filter(Boolean).slice(0, 2);
      var relPosts = posts.filter(function (p) { return (c.postCats || []).indexOf(p.cat) > -1; }).slice(0, 4);
      if (!relPosts.length) {
        relPosts = posts.filter(function (p) { return p.cat !== 'site'; }).slice(0, 2);
      }
      var intro = c.intro || ('这里收录与「' + c.name + '」相关的第三方站点，按常用程度排序。本站只提供导航，内容由各自站点负责。');
      if (!c.intro) rep.warnings.push('分类「' + c.name + '」还没有写 intro（分类介绍），页面上先用了一句通用描述。');
      page('category', {
        CAT_NAME: esc(c.name),
        CAT_ID: esc(c.id),
        CAT_INTRO: esc(intro),
        CAT_SCOPE: c.scope ? '<p class="cat-scope">' + esc(c.scope) + '</p>' : '',
        CAT_SITE_COUNT: String(list.length),
        /* 机种格只在「复古掌机」这一类出现（方案 B：从首页搬过来）。
           站长的原话：这些格子点进去是模拟器官网，不是能直接玩的游戏，
           所以放在这一类的顶上当「按机种找模拟器」的入口，而不是首屏。 */
        CAT_CHIPS: catChipsHtml(c, root),
      CAT_CONSOLE_TILES: c.id === 'retro'
          ? '<section class="cat-consoles">' +
            '<p class="spec-note">按机种找模拟器：点进去是「新手从这里开始」里对应的模拟器、教程和掌机对比。</p>' +
            '<div class="console-tiles" aria-label="按机种找模拟器">' + consoleTilesHtml(root) + '</div>' +
            '</section>'
          : '',
        CAT_SUBS: catSubFilterHtml(c, list),
        CAT_SITES: sitesGridHtml(list, c, root),
        CAT_TOOLS_BLOCK: relTools.length ? catRelBlock('cat-tools', '相关工具',
          '<div class="mini-grid">\n      ' + relTools.map(function (t) {
            return '<a class="mini-tile px-frame sel" href="' + root + 'tools/' + t.id + '/">' +
              '<span class="px-orb px-orb--sm orb--' + t.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + t.icon + '"/></svg></span>' +
              '<span class="ui">' + esc(t.short) + '</span></a>';
          }).join('\n      ') + '\n    </div>') : '',
        CAT_POSTS_BLOCK: relPosts.length ? catRelBlock('cat-posts', '相关文章',
          '<div class="post-list post-list--compact">\n      ' +
          relPosts.map(function (p) { return postCard(p, root); }).join('\n      ') +
          '\n    </div>') : '',
        AD_CAT: adSlot('cat-intro')
      }, 'c/' + c.id + '/index.html', {
        cat: c.id,
        title: c.name + '导航 · ' + C.siteName,
        desc: String(intro).slice(0, 80),
        extraHead: crumbJsonLd([
          { name: '首页', url: C.domain + '/' }, { name: c.name, url: C.domain + urlPath('c/' + c.id + '/index.html') }
        ])
      });
    });

    /* 2026-11-03：/picks/ 独立页连同模板一起删除（v1.3 决策 5），资源站改挂「更多资源」 */

    /* ============ 文章列表 / 分类 / 标签 ============ */
    function pagerHtml(cur, total, base, root) {
      if (total <= 1) return '';
      var h = '';
      if (cur > 1) h += '<a class="px-btn px-frame" href="' + root + base + (cur === 2 ? '' : 'page/' + (cur - 1) + '/') + '">‹ 上一页</a>';
      h += '<span class="pager__now ui">' + cur + ' / ' + total + '</span>';
      if (cur < total) h += '<a class="px-btn px-frame" href="' + root + base + 'page/' + (cur + 1) + '/">下一页 ›</a>';
      return h;
    }
    function filterRow(activeCat, root) {
      var h = '<a class="chip ' + (!activeCat ? 'chip--teal' : '') + '" href="' + root + 'blog/">全部</a>';
      C.postCategories.forEach(function (c) {
        var n = posts.filter(function (p) { return p.cat === c.id; }).length;
        /* 2026-11-03：0 篇的分类不再出现在筛选条里。
           原来「游戏推荐 0」这种空分类每页都挂一个，看着像没做完。 */
        if (!n && activeCat !== c.id) return;
        h += '<a class="chip ' + (activeCat === c.id ? 'chip--teal' : 'chip--yellow') + '" href="' + root + 'blog/c/' + c.id + '/">' + esc(c.name) + ' <span class="ui">' + n + '</span></a>';
      });
      return h;
    }
    function emitList(opts) {
      var list = opts.list, per = 12;
      var totalPages = Math.max(1, Math.ceil(list.length / per));
      for (var pg = 1; pg <= totalPages; pg++) {
        var chunk = list.slice((pg - 1) * per, pg * per);
        var path = pg === 1 ? opts.base + 'index.html' : opts.base + 'page/' + pg + '/index.html';
        var root = rootFor(path);
        /* 2026-11-03：list.html 的模板自己已经渲染了「首页 ›」这一节，
           传进来的 crumbs 又以「首页」开头，结果页面变成「首页 › 首页 › 文章」。
           这里统一把开头那个「首页」去掉，模板只管后面几段。 */
        var crumbList = opts.crumbs.filter(function (c, i) { return !(i === 0 && c.name === '首页'); });
        var crumb = crumbList.map(function (c, i) {
          var last = i === crumbList.length - 1;
          if (last) return '<span aria-current="page">' + esc(c.name) + '</span>';
          return '<a href="' + root + c.href + '">' + esc(c.name) + '</a>';
        }).join(' <span aria-hidden="true">›</span> ');
        page('list', {
          LIST_TITLE: esc(opts.title),
          LIST_CRUMB: crumb,
          POST_COUNT: String(list.length),
          LIST_FILTER: filterRow(opts.cat, root),
          POST_ITEMS: chunk.map(function (p) { return postCard(p, root); }).join('\n') || '<p class="spec-note">这个分类下还没有文章。</p>',
          PAGER: pagerHtml(pg, totalPages, opts.base, root)
        }, path, {
          title: opts.title + ' · ' + C.siteName,
          desc: opts.desc,
          noindex: opts.noindex || false,
          extraHead: crumbJsonLd(opts.ld)
        });
      }
    }

    emitList({
      list: posts, base: 'blog/', cat: '', title: '文章',
      crumbs: [{ name: '首页', href: 'index.html' }, { name: '文章' }],
      desc: listDesc('存档点的', posts),
      ld: [{ name: '首页', url: C.domain + '/' }, { name: '文章', url: C.domain + '/blog/' }]
    });

    /* 列表页的 description：至少说清「多少篇、最近写了什么」，
       别只丢一个分类名（10 个字），搜索结果里等于没写。 */
    function listDesc(lead, list) {
      var s = lead + '共 ' + list.length + ' 篇';
      if (list[0]) s += '，最新一篇「' + list[0].title + '」';
      s += '。';
      return s.length > 118 ? s.slice(0, 117) + '…' : s;
    }

    C.postCategories.forEach(function (pc) {
      var list = posts.filter(function (p) { return p.cat === pc.id; });
      emitList({
        list: list, base: 'blog/c/' + pc.id + '/', cat: pc.id, title: pc.name,
        crumbs: [{ name: '首页', href: 'index.html' }, { name: '文章', href: 'blog/' }, { name: pc.name }],
        desc: listDesc('「' + pc.name + '」分类的', list),
        /* 2026-11-03：只有 0–1 篇的文章分类页是薄页，别让搜索引擎收。 */
        noindex: list.length < 2,
        ld: [{ name: '首页', url: C.domain + '/' }, { name: '文章', url: C.domain + '/blog/' }, { name: pc.name, url: C.domain + '/blog/c/' + pc.id + '/' }]
      });
    });

    var tagSlugs = {};
    posts.forEach(function (p) { p.tags.forEach(function (t) { (tagSlugs[t.slug] = tagSlugs[t.slug] || { name: t.name, list: [] }).list.push(p); }); });
    Object.keys(tagSlugs).sort().forEach(function (slug) {
      var t = tagSlugs[slug];
      var thin = t.list.length < 2;
      emitList({
        list: t.list, base: 'blog/tag/' + slug + '/', cat: '', title: '标签：' + t.name,
        crumbs: [{ name: '首页', href: 'index.html' }, { name: '文章', href: 'blog/' }, { name: t.name }],
        desc: listDesc('标签「' + t.name + '」下的', t.list),
        noindex: thin,
        ld: [{ name: '首页', url: C.domain + '/' }, { name: '文章', url: C.domain + '/blog/' }, { name: t.name, url: C.domain + '/blog/tag/' + slug + '/' }]
      });
    });

    /* ============ 文章页 ============ */
    posts.forEach(function (p, idx) {
      var root = '../../';
      var isNews = p.cat === 'news' || p.cat === 'site';
      var bodyMd = p.md;
      if (isNews && /```products/.test(bodyMd)) {
        rep.errors.push('文章「' + p.title + '」是 ' + p.catName + ' 分类，不允许放推广框（```products）。请删掉，或改到其他分类。');
      }
      if (p.cat === 'news') {
        var bad = ['最强', '吊打', '推荐购买', '值得买', '必买'].filter(function (w) { return String(p.md).indexOf(w) > -1; });
        if (bad.length) rep.warnings.push('新机资讯「' + p.title + '」里出现了评价性用词：' + bad.join('、') + '。新机资讯只写客观信息。');
      }
      var body = MD.toHtml(bodyMd, { imagePrefix: '../../assets/posts-images/', products: p.ads && !isNews });
      var mins = readingMinutes(bodyMd);
      var cover = p.cover ? ('../../assets/posts-images/' + p.cover.replace(/^images\//, '')) : ('../../assets/img/covers/' + p.cat + '.png');
      var rel = relatedPosts(p, 3);
      var relCats = cats.filter(function (c) { return (c.postCats || []).indexOf(p.cat) > -1; }).slice(0, 2);
      var catLinks = relCats.map(function (c) {
        return '<a class="mini-tile px-frame sel" href="' + root + 'c/' + c.id + '/">' +
          '<span class="px-orb px-orb--sm orb--' + c.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + c.icon + '"/></svg></span>' +
          '<span class="ui">' + esc(c.name) + '导航</span></a>';
      }).join('');
      var ld = { '@context': 'https://schema.org', '@type': 'Article', headline: p.title, datePublished: p.date, dateModified: p.date, image: [C.domain + cover.replace(/^\.\.\/\.\.\//, '/')], author: { '@type': 'Organization', name: C.siteName }, publisher: { '@type': 'Organization', name: C.siteName }, mainEntityOfPage: C.domain + '/blog/' + p.slug + '/' };
      page('post', {
        POST_TITLE: esc(p.title),
        POST_CAT: p.cat, POST_CAT_NAME: esc(p.catName),
        POST_DATE: esc(p.date),
        POST_MINS: String(mins),
        POST_TAGS: p.tags.map(function (t) { return '<a href="' + root + 'blog/tag/' + t.slug + '/">#' + esc(t.name) + '</a>'; }).join(' ') || '—',
        POST_COVER: cover,
        POST_BODY: body,
        POST_AD: (p.ads && p.cat !== 'site') ? adSlot('post-end') : '',
        POST_NAV: (function () {
          var older = posts[idx + 1], newer = posts[idx - 1], h = '';
          if (newer) h += '<a class="px-frame sel" href="' + root + 'blog/' + newer.slug + '/"><span class="dir">‹ 上一篇</span><span class="to">' + esc(newer.title) + '</span></a>';
          if (older) h += '<a class="px-frame sel" href="' + root + 'blog/' + older.slug + '/"><span class="dir">下一篇 ›</span><span class="to">' + esc(older.title) + '</span></a>';
          return h;
        })(),
        POST_RELATED: rel.map(function (q) { return postCard(q, root, { noSummary: true }); }).join('\n') || '<p class="spec-note">还没有相关文章。</p>',
        POST_LINKS: catLinks + '<a class="mini-tile px-frame sel" href="' + root + 'tools/"><span class="px-orb px-orb--sm orb--mint"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-calc"/></svg></span><span class="ui">全部工具</span></a>'
      }, 'blog/' + p.slug + '/index.html', {
        title: p.title + ' · ' + C.siteName,
        desc: p.summary || C.description.slice(0, 80),
        ogTitle: p.title, ogType: 'article',
        extraHead: '<script type="application/ld+json">' + JSON.stringify(ld) + '</script>' +
          crumbJsonLd([
            { name: '首页', url: C.domain + '/' }, { name: '文章', url: C.domain + '/blog/' },
            { name: p.catName, url: C.domain + '/blog/c/' + p.cat + '/' }, { name: p.title, url: C.domain + '/blog/' + p.slug + '/' }
          ])
      });
    });

    /* ============ 附属页 ============ */
    PAGES.forEach(function (pg) {
      var raw = text('pages/' + pg.file);
      if (raw == null) { rep.warnings.push('缺少 pages/' + pg.file + '，附属页「' + pg.title + '」没有生成。'); return; }
      var parsed = MD.parse(raw);
      var date = parsed.meta.date || '';
      var contact = '';
      if (pg.mail && C.contactEmail) {
        contact = '<section class="px-frame panel contact-box" aria-label="联系方式">' +
          '<h2 class="label-tab">联系方式</h2>' +
          '<p class="body-text">侵权通知、收录申请、问题反馈都请发到：' + mailHtml(C.contactEmail, { copy: true }) + '</p>' +
          '<p class="spec-note">为了防垃圾邮件，邮箱分成两段显示，中间的 [at] 就是 @；直接点「复制邮箱」最省事。</p>' +
          '</section>';
      }
      page('page', {
        PAGE_TITLE: esc(parsed.meta.title || pg.title),
        PAGE_KICKER: pg.kicker,
        PAGE_DATE: esc(date || '—'),
        PAGE_BODY: MD.toHtml(parsed.body),
        PAGE_CONTACT: contact
      }, pg.slug + '/index.html', {
        title: (parsed.meta.title || pg.title) + ' · ' + C.siteName,
        desc: parsed.meta.summary || (C.siteName + ' · ' + pg.title),
        extraHead: crumbJsonLd([{ name: '首页', url: C.domain + '/' }, { name: parsed.meta.title || pg.title, url: C.domain + '/' + pg.slug + '/' }])
      });
    });

    /* ============ 工具 ============ */
    var toolCards = TOOLS.map(function (t) {
      return '<a class="tool-card tool-card--big px-frame sel" href="../tools/' + t.id + '/">' +
        '<span class="px-orb orb--' + t.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + t.icon + '"/></svg></span>' +
        '<span class="tool-card__body"><span class="tool-card__title">' + esc(t.title) + '</span>' +
        '<span class="tool-card__desc">' + esc(t.desc) + '</span>' +
        '<span class="tool-card__go" aria-hidden="true">打开 ›</span></span></a>';
    }).join('\n');
    page('tools', { TOOL_CARDS: toolCards }, 'tools/index.html', {
      title: '装机工具 · ' + C.siteName,
      desc: '装机预算分配、配置单生成、电源功耗估算、掌机对比、硬件天梯、屏幕计算，全部本地运行。',
      extraHead: crumbJsonLd([{ name: '首页', url: C.domain + '/' }, { name: '工具', url: C.domain + '/tools/' }])
    });

    var hwScript = '<script>window.HW_DATA=' + JSON.stringify(HW) + ';window.HH_DATA=' + JSON.stringify(HH) + ';</script>';
    TOOLS.forEach(function (t) {
      var bodyTpl = text('src/tools/' + t.id + '.html');
      if (bodyTpl == null) { rep.warnings.push('缺少工具页面片段 src/tools/' + t.id + '.html，工具「' + t.title + '」没有生成。'); return; }
      var relTools = TOOLS.filter(function (x) { return x.id !== t.id; }).slice(0, 3).map(function (x) {
        return '<a class="mini-tile px-frame sel" href="../' + x.id + '/">' +
          '<span class="px-orb px-orb--sm orb--' + x.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + x.icon + '"/></svg></span>' +
          '<span class="ui">' + esc(x.short) + '</span></a>';
      }).join('');
      page('tool', {
        TOOL_TITLE: esc(t.title),
        TOOL_KICKER: t.kicker,
        TOOL_DESC: esc(t.desc),
        TOOL_BODY: render(bodyTpl, { ROOT: '../../' }),
        TOOL_NOTE: esc(t.note),
        TOOL_RELATED: relTools + '<a class="mini-tile px-frame sel" href="../../c/hardware/"><span class="px-orb px-orb--sm orb--sky"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-bag"/></svg></span><span class="ui">装机导航</span></a>',
        AD_TOOL: adSlot('tool-below')
      }, 'tools/' + t.id + '/index.html', {
        title: t.title + ' · ' + C.siteName,
        desc: t.desc,
        extraBody: (t.id === 'budget' || t.id === 'build' || t.id === 'psu' || t.id === 'tier') ? hwScript : (t.id === 'handheld' ? hwScript : hwScript),
        extraHead: crumbJsonLd([{ name: '首页', url: C.domain + '/' }, { name: '工具', url: C.domain + '/tools/' }, { name: t.title, url: C.domain + '/tools/' + t.id + '/' }])
      });
    });

    /* ============ 404（全部用根路径，放在服务器上多级目录也不会丢样式） ============ */
    page('404', { SITE_ROOT: '/', ROOT: '/' }, '404.html', {
      title: '页面不存在 · ' + C.siteName,
      desc: '这个地址没有对应的页面，可能是链接写错了或者内容已经下线。回到首页或按分类找站。',
      noindex: true, noTabs: true, noCanonical: true
    });

    /* ============ 跳转页 ============ */
    var redirects = {};
    Object.keys(BUILTIN_REDIRECTS).forEach(function (k) { redirects[k] = BUILTIN_REDIRECTS[k]; });
    Object.keys(C.redirects).forEach(function (k) { redirects[k] = C.redirects[k]; });
    Object.keys(redirects).forEach(function (from) {
      var to = redirects[from];
      var fromPath = from.replace(/^\/+|\/+$/g, '');
      var up = '';
      for (var i = 0; i < fromPath.split('/').length; i++) up += '../';

      /* R9：站内跳转写相对地址，本地双击预览也能跳对；地址一律以 / 结尾 */
      var isExt = /^https?:/.test(to);
      var target = to.replace(/^\/+/, '').replace(/#.*$/, '');
      if (target && !/\/$/.test(target) && !/\.html$/.test(target)) target += '/';
      var href = isExt ? to : (target === '' ? up : up + target);

      /* R9：canonical 只在填了真实域名时输出，且不带 # 片段 */
      var canon = '';
      if (isExt) {
        canon = '<link rel="canonical" href="' + esc(to) + '">';
      } else if (C.domain && !/example\.com/.test(C.domain)) {
        canon = '<link rel="canonical" href="' +
          esc(String(C.domain).replace(/\/+$/, '') + '/' + target.replace(/index\.html$/, '')) + '">';
      }

      out(fromPath + '/index.html',
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
        '<meta http-equiv="refresh" content="0; url=' + esc(href) + '">' +
        canon +
        '<meta name="robots" content="noindex">' +
        '<title>页面已移动</title></head><body>' +
        '<p>这个地址已经换成 <a href="' + esc(href) + '">新的地址</a>，正在跳转…</p></body></html>');
    });

    /* ============ robots / sitemap / rss / 搜索索引 ============ */
    /* 2026-11-03（5.16 A1）：domain 允许留空。以前这里写死 'https://example.com' 兜底，
       结果分享图、canonical、站点地图里全印着假域名——那张配置单分享图是要发到群里的，
       等于把假网址发出去。现在没域名就是没域名：robots 不写 Sitemap 行（指向哪都得是真网址），
       sitemap.xml / rss.xml 里的地址只能是相对路径，站长把 domain 填进后台后自动变绝对。 */
    var domain = C.domain || '';
    /* 2026-11-03 R2：/picks/ 已删除，复核清单也移出发布目录，那条 Disallow 不再需要。
       2026-11-03（5.16 B1）：现在 robots 里唯一可能的 Disallow 是「未上线封站」——
       config.live 为 false 时直接封掉，等站长把开关打开才放行。 */
    out('robots.txt', 'User-agent: *\n' + (C.live ? 'Allow: /\n' : 'Disallow: /\n') +
      (domain ? '\nSitemap: ' + domain + '/sitemap.xml\n' : ''));

    var urls = [{ loc: '/', mod: posts[0] ? posts[0].date : today(), pri: '1.0' }];
    cats.forEach(function (c) { if (V.sites.some(function (s) { return s.cat === c.id; })) urls.push({ loc: '/c/' + c.id + '/', mod: today(), pri: '0.8' }); });
    PAGES.forEach(function (pg) { if (get('pages/' + pg.file) != null) urls.push({ loc: '/' + pg.slug + '/', mod: today(), pri: '0.4' }); });
    urls.push({ loc: '/blog/', mod: posts[0] ? posts[0].date : today(), pri: '0.7' });
    /* 新手页是首屏四条路线的主要落点，优先级排在分类页之后、工具之前 */
    urls.push({ loc: '/start/', mod: today(), pri: '0.7' });
    urls.push({ loc: '/tools/', mod: today(), pri: '0.6' });
    C.postCategories.forEach(function (pc) {
      if (posts.some(function (p) { return p.cat === pc.id; })) urls.push({ loc: '/blog/c/' + pc.id + '/', mod: today(), pri: '0.5' });
    });
    Object.keys(tagSlugs).forEach(function (slug) {
      if (tagSlugs[slug].list.length >= 2) urls.push({ loc: '/blog/tag/' + slug + '/', mod: today(), pri: '0.4' });
    });
    posts.forEach(function (p) { urls.push({ loc: '/blog/' + p.slug + '/', mod: p.date || today(), pri: '0.6' }); });
    TOOLS.forEach(function (t) { urls.push({ loc: '/tools/' + t.id + '/', mod: today(), pri: '0.5' }); });
    out('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map(function (u) {
        return '  <url><loc>' + domain + u.loc + '</loc><lastmod>' + u.mod + '</lastmod><priority>' + u.pri + '</priority></url>';
      }).join('\n') + '\n</urlset>\n');

    var rss = '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>\n' +
      '<title>' + esc(C.siteName) + '</title>\n<link>' + domain + '/</link>\n' +
      '<description>' + esc(C.description) + '</description>\n<language>zh-CN</language>\n' +
      '<lastBuildDate>' + new Date().toUTCString() + '</lastBuildDate>\n' +
      posts.slice(0, 20).map(function (p) {
        return '<item><title>' + esc(p.title) + '</title><link>' + domain + '/blog/' + p.slug + '/</link>' +
          '<guid>' + domain + '/blog/' + p.slug + '/</guid>' +
          '<pubDate>' + (p.date ? new Date(p.date + 'T08:00:00+08:00').toUTCString() : new Date().toUTCString()) + '</pubDate>' +
          '<description>' + esc(p.summary || '') + '</description></item>';
      }).join('\n') + '\n</channel></rss>\n';
    out('rss.xml', rss);

    /* 搜索索引：站点 + 文章 + 工具（不含站长自选） */
    var idx = {
      /* p:1 = 第三方资源站，搜索结果里会标「第三方」（v1.3 R1） */
      sites: V.sites.map(function (s) {
        var o = { n: s.name, u: s.url, c: s.cat, d: s.desc };
        if (s.owner_pick) o.p = 1;
        return o;
      }),
      posts: posts.map(function (p) { return { t: p.title, u: 'blog/' + p.slug + '/', s: p.summary, c: p.cat }; }),
      tools: TOOLS.map(function (t) { return { t: t.title, u: 'tools/' + t.id + '/', d: t.desc }; })
    };
    var idxJson = JSON.stringify(idx);
    if (idxJson.length > 30 * 1024) rep.warnings.push('search-index.json 有 ' + Math.round(idxJson.length / 1024) + 'KB，超过了 30KB 的预算，搜索会变慢。');
    out('search-index.json', idxJson);

    /* ============ 静态资源 ============ */
    function copyText(from, to) {
      var v = get(from);
      if (v == null) { rep.warnings.push('缺少资源文件 ' + from + '。'); return; }
      out(to, toText(v));
    }
    copyText('src/css/components.css', 'assets/css/components.css');
    copyText('src/css/palettes.css', 'assets/css/palettes.css');
    copyText('src/css/site.css', 'assets/css/site.css');
    copyText('src/js/sfx.js', 'assets/js/sfx.js');
    copyText('src/js/site.js', 'assets/js/site.js');
    TOOLS.forEach(function (t) {
      var js = text('src/js/tools/' + t.id + '.js');
      if (js == null) { rep.warnings.push('缺少 src/js/tools/' + t.id + '.js，工具页会是静态的。'); return; }
      out('assets/js/tools/' + t.id + '.js', js);
    });

    var fontBytes = get('src/fonts/fusion-pixel-12px-zh_hans-subset.woff2');
    if (fontBytes) {
      var b64 = base64(fontBytes);
      out('assets/css/font-face.css', '@font-face{font-family:"FusionPixel";src:url(data:font/woff2;base64,' + b64 +
        ') format("woff2");font-display:swap;font-weight:normal;font-style:normal;}\n');
    } else {
      rep.warnings.push('缺少字体文件 src/fonts/fusion-pixel-12px-zh_hans-subset.woff2，页面会退回系统字体。');
      out('assets/css/font-face.css', '');
    }

    Object.keys(file).forEach(function (p) {
      if (/^src\/img\//.test(p)) {
        /* 原图 JPG 只给抠图脚本用，不进 dist */
        if (/^src\/img\/logo\//.test(p)) return;
        var to = 'assets/img/' + p.replace(/^src\/img\//, '');
        if (isBin(file[p])) outBin(to, file[p]); else out(to, toText(file[p]));
      } else if (/^src\/fonts\//.test(p) && !/\.woff2?$/i.test(p)) {
        var to2 = p.replace(/^src\/fonts\//, 'assets/fonts/');
        if (isBin(file[p])) outBin(to2, file[p]); else out(to2, toText(file[p]));
      } else if (/^src\/site-icons\/([a-z0-9-]+)\.png$/.test(p)) {
        outBin('assets/site-icons/' + p.split('/').pop(), file[p]);
        rep.icons.push({ file: p });
      } else if (/^src\/site-icons-(custom|raw)\/([a-z0-9-]+)\.png$/.test(p)) {
        /* 成品目录里没有这个 id 时兜底：Node 侧没有 canvas，只能直接复制原 png。
           浏览器里跑过「生成网站.html」的话，成品已经在 src/site-icons/ 里了。 */
        var m2 = /^src\/site-icons-(custom|raw)\/([a-z0-9-]+)\.png$/.exec(p);
        var bid = m2[2];
        if (!file['src/site-icons/' + bid + '.png']) {
          outBin('assets/site-icons/' + bid + '.png', file[p]);
          rep.icons.push({ file: p, fallback: true });
        }
      } else if (/^posts\/images\//.test(p)) {
        if (isBin(file[p])) outBin('assets/posts-images/' + p.replace(/^posts\/images\//, ''), file[p]);
      }
    });

    /* ============ 链接复核清单 ============ */
    var csv = ['分类,站名,网址,语言,首页,核验'];
    cats.forEach(function (c) {
      V.sites.filter(function (s) { return s.cat === c.id; }).forEach(function (s) {
        rep.links.push(s);
        csv.push([c.name, s.name, s.url, s.lang || '', s.home ? '是' : '否(备用)', s.verified || '']
          .map(function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }).join(','));
      });
    });
    /* 2026-11-03 R8：复核清单是给站长自己看的，不再写进发布目录。
       生成器只负责产出，落盘位置由 build.cjs / 浏览器端决定（项目里的 docs/reports/） */
    rep.csv = '\ufeff' + csv.join('\n') + '\n';

    /* ============ 强制检查（不让违规内容悄悄进产物） ============ */
    outputs.forEach(function (o) {
      if (!o.text) return;
      if (C.ads.enabled === false && /class="ad-slot"/.test(o.text)) {
        rep.errors.push(o.path + ' 里出现了广告位，但 ads.enabled 是 false。');
      }
    });
    /* 禁收域名：link3.cc（含成人向整合包）和 massgrave（激活脚本），任何页面都不许出现 */
    ['link3.cc', 'massgrave'].forEach(function (d) {
      outputs.forEach(function (o) {
        if (o.text && o.text.indexOf(d) > -1) rep.errors.push(o.path + ' 里出现了禁收域名 ' + d + '。');
      });
    });
    if (!C.ads.enabled) {
      ['about/index.html', 'disclaimer/index.html', 'privacy/index.html', 'rules/index.html', 'changelog/index.html', '404.html']
        .forEach(function (p) {
          var f = outputs.filter(function (o) { return o.path === p; })[0];
          if (f && f.text && /ad-slot/.test(f.text)) rep.errors.push(p + ' 是不允许放广告的页面，但里面有广告位。');
        });
    }

    /* ============ 第三方资源站（2026-11-03 起按 v1.3 第二节检查） ============
       可以收录，但必须：只挂 platform / retro 的「更多资源」、排组末、带 nofollow、
       不进四格、不标 sponsor、简介写明与本站无关、附近不放广告位。 */
    var RES_DOMAINS = ['gamer520.com', 'danyoucangshu.xyz', 'youxi360.net'];
    var resCount = 0;
    V.sites.forEach(function (s) {
      var hit = RES_DOMAINS.some(function (d) { return (s.url || '').indexOf(d) > -1; });
      if (!hit) return;
      resCount++;
      if (!s.owner_pick) rep.errors.push('「' + s.name + '」是第三方资源站，必须标 owner_pick（否则不会带 nofollow 和「第三方」徽标）。');
      if (['games', 'retro'].indexOf(s.cat) < 0) {
        rep.errors.push('「' + s.name + '」是第三方资源站，只能放在单机游戏 / 复古与掌机的「' + MORE_SUB + '」里，现在是「' + s.cat + '」。');
      }
      if (s.sub !== MORE_SUB) {
        rep.errors.push('「' + s.name + '」的二级标题必须是「' + MORE_SUB + '」，现在是「' + (s.sub || '空') + '」。');
      }
      if ((s.tags || []).indexOf('sponsor') > -1) {
        rep.errors.push('「' + s.name + '」是第三方资源站，不能标 sponsor（推广位）。');
      }
      if (!s.desc || s.desc.indexOf('第三方') < 0) {
        rep.warnings.push('「' + s.name + '」的简介里最好写明「第三方站点，与本站无关」，这是免责的一部分。');
      }
    });
    if (resCount) {
      rep.warnings.push('收录了 ' + resCount + ' 个第三方资源站：不参与推广位、不进四格、排在组末，简介写明与本站无关。站长已知悉并承担相应责任。');
    }
    if (C.showResources === false) {
      rep.warnings.push('showResources 是 false：三条第三方资源站已隐藏，广告联盟审核前可以一直保持这个状态。');
    }

    /* 推广条目数量：首页不超过 6 条 */
    var homeSponsor = V.sites.filter(function (s) { return s.home && s.tags.indexOf('sponsor') > -1; }).length;
    if (homeSponsor > 6) rep.warnings.push('首页有 ' + homeSponsor + ' 条推广（sponsor）条目，超过 6 条了，建议减少。');

    /* ============ 缺字检测 ============ */
    var charset = text('src/fonts/charset.txt') || '';
    if (charset) {
      var have = {};
      Array.from(charset).forEach(function (ch) { have[ch] = 1; });
      var missing = {};
      allText.forEach(function (html) {
        var plain = html.replace(/<script[\s\S]*?<\/script>/g, ' ')
          .replace(/<style[\s\S]*?<\/style>/g, ' ')
          .replace(/<[^>]+>/g, ' ');
        Array.from(plain).forEach(function (ch) {
          var cp = ch.codePointAt(0);
          if (cp < 128) return;
          if (/[\s\u2000-\u206f\uff00-\uffef]/.test(ch)) return;
          if (!have[ch]) missing[ch] = (missing[ch] || 0) + 1;
        });
      });
      rep.missingChars = Object.keys(missing).sort(function (a, b) { return missing[b] - missing[a]; });
      if (rep.missingChars.length) {
        rep.warnings.push('字体子集里缺 ' + rep.missingChars.length + ' 个字（会用系统字体显示）：' + rep.missingChars.slice(0, 40).join('') + (rep.missingChars.length > 40 ? '…' : ''));
      }
    }

    /* ============ 内部链接补 index.html ============
       链接写成 c/platform/ 这种目录形式，线上 Nginx 会自动返回该目录的 index.html，
       但本地双击打开 dist/index.html（file:// 协议）时浏览器不会自动加载，
       只会显示一个文件列表——用户点了就像「页面没了」。
       统一补上 index.html，本地和线上都能开。
       注意 canonical / sitemap / OG 仍用干净路径（urlPath），不受这里影响。 */
    var htmlOutputs = {};
    outputs.forEach(function (o) {
      if (typeof o.text === 'string' && /\.html$/.test(o.path)) htmlOutputs[o.path] = 1;
    });

    function resolveInDist(fromPath, url) {
      var stack = fromPath.split('/');
      stack.pop();                        // 去掉文件名，留下所在目录
      url.split('/').forEach(function (s) {
        if (s === '..') stack.pop();
        else if (s !== '.' && s !== '') stack.push(s);
      });
      return stack.join('/');
    }

    outputs.forEach(function (o) {
      if (typeof o.text !== 'string' || !/\.html$/.test(o.path)) return;
      o.text = o.text.replace(/\b(href|action)="([^"#?]*)([^"]*)"/g, function (m, attr, url, tail) {
        if (!url) return m;
        if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return m;      // http: / mailto: / data:
        if (url.charAt(0) === '/' || url.charAt(0) === '#') return m;
        if (/\.(?:html|css|js|mjs|png|svg|jpg|jpeg|webp|gif|ico|woff2?|xml|txt|json|pdf|zip)$/i.test(url)) return m;
        var abs = resolveInDist(o.path, url);
        var isDir = !abs || /\/$/.test(url) || !!htmlOutputs[abs + '/index.html'];
        if (!isDir) return m;
        if (!/\/$/.test(url)) url += '/';
        return attr + '="' + url + 'index.html' + tail + '"';
      });
    });

    rep.stats.files = outputs.length;
    rep.stats.cards = cards.length;
    rep.stats.homeSites = V.sites.filter(function (s) { return s.home; }).length;
    return { outputs: outputs, report: rep };
  }

  function base64(bytes) {
    var arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    var chunk = 0x8000, parts = [];
    for (var i = 0; i < arr.length; i += chunk) {
      parts.push(String.fromCharCode.apply(null, arr.subarray(i, i + chunk)));
    }
    var str = parts.join('');
    if (typeof btoa === 'function') return btoa(str);
    return Buffer.from(str, 'binary').toString('base64');
  }

  var API = { build: build, PAGES: PAGES, TOOLS: TOOLS };
  if (isNode) module.exports = API;
  global.SiteBuild = API;
})(typeof window !== 'undefined' ? window : globalThis);
