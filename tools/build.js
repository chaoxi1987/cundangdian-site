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

  /* 2026-11-15 20:06 SEO 关键词落地（站长点头方案）：集中管理搜索抓取用的
     <title> 与 meta description。只影响 head 文案，不改页面可见正文、不碰字体子集。
     - 首页 description 沿用 C.description（原文已含核心词，不覆盖）。
     - 图鉴内容页 /dex/ 不动：title 已含中文名+编号+图鉴，description 已很细。
     - 各入口用 || 兜底，将来新增分类/工具不至于没标题。
     - 2026-11-22：清掉 deals / community 两个死键（这两个类目早没了），补上一直缺的
       playonline（缺它时 /c/playonline/ 掉进「点名 + 导航 · 存档点」兜底，只有 12 字）。
       另外把 games / retro / hardware 三条 desc 补到 60 字以上 —— 原来 37~41 字，
       搜索结果页里显示不满一行。断言见 _verify/check.cjs 的「SEO 标题与描述够长」。 */
  /* 2026-11-22：文章分类页与标签页的 title 原来是 `名字 · 存档点` 拼的，只有 8~12 字，
     搜索结果里等于没说清这一页讲什么。这里给每个分类/标签配一句能站住脚的长标题与完整
     描述；没配到的仍然回落到 listDesc()，不会没标题、不会空。 */
  var POST_CAT_SEO = {
    news:      { t: '硬件观察：装机行情与硬件实测', d: '硬件观察：内存与固态的行情、CPU 与显卡的新消息，以及装机配置单和我们自己做过的硬件横评，按时间倒序排，每周都有更新。' },
    guide:     { t: '新手攻略：装系统、装机与上手教程', d: '新手攻略：电脑重装系统从备份到装好驱动、硬件组装十步、站内工具怎么用、老游戏怎么在 Win11 上跑起来，一篇一篇照着做就行。' },
    deals:     { t: '好价情报：史低清单与正版折扣', d: '好价情报：Steam 与 Epic 的史低清单、Switch 卡带与 eShop 区服折扣、每周免费领取，价格按北京时间标注，一切以商店页为准。' },
    site:      { t: '站务：收录规则与站点说明', d: '站务：这个导航站收什么站、不收什么站、同类站太多时怎么取舍、怎么推荐新站和报告失效的链接，以及每次改动背后的来龙去脉和判断依据。' },
    cartridge: { t: '卡带拾录：老游戏与游戏史', d: '卡带拾录：卡带时代的老游戏、当年销量背后的故事、被删掉的内容与后来的同人续作，写给玩过和没玩过的人，每篇都标了资料出处。' },
    'retro-news': { t: '掌机与复刻情报：开源掌机与老游戏复刻', d: '掌机与复刻情报：开源掌机新机、固件与选购观察，老游戏复刻、重制与模拟器怎么玩、值不值，以及每月一期的情报汇总；只写有正式来源的消息，不追传闻。' }
  };

  /* 新文章分区先有清楚的定位，再等真实稿件。空分类页不伪造文章，也不进 sitemap；
     有两篇以上后沿用现有规则自动转为可索引。 */
  var POST_CAT_META = {
    'retro-news': {
      intro: '开源掌机新机、固件与选购观察，老游戏复刻与重制，以及每月一期的情报汇总。按三条线收：看机器认「开源掌机」标签，动手玩认「模拟器」，复刻重制认「复古」；只写有正式来源的消息，不追传闻。',
      empty: '第一期正在整理。这里将收录开源掌机新品、老游戏复刻／重置和实用购买提醒；正式发布前不发猜测内容。',
      links: [
        { label: '先查掌机数据库', href: 'tools/handheld/' },
        { label: '看硬件观察', href: 'blog/c/news/' },
        { label: '回到全部文章', href: 'blog/' }
      ]
    }
  };
  var TAG_SEO = {
    announce:       { t: '站点公告与收录规则更新', d: '站点公告：这个导航站收什么站、不收什么站、收录标准怎么调整，下线与新增了哪些站点，以及需要提前告知大家的变动，都记在这一类里。' },
    build:          { t: '装机配置单与硬件选购', d: '装机相关文章：按预算配配置单、核对电源瓦数与型号档位、硬件组装十步、二手配件怎么挑怎么验，每篇都带可以直接照着抄的清单和价格区间。' },
    deal:           { t: 'Steam 史低与正版折扣', d: '折扣相关文章：Steam 与 Epic 的史低清单、Switch 卡带与区服折扣、每周免费领取，含价格核对时间与截止日期。' },
    genuine:        { t: '正版购买渠道与折扣', d: '正版相关文章：去哪买、什么时候买最划算、哪些渠道给的是激活码、哪些直接入账号，以及官网与第三方商店的差价怎么比、退款怎么办。' },
    newbie:         { t: '新手入门：模拟器、装机与装系统', d: '新手向文章：第一次装系统、第一次装机、第一次用模拟器，从下载镜像到装好驱动一步一步来，不假设你已经会了任何前置知识，照着做就行。' },
    nostalgia:      { t: '老游戏回忆与游戏史', d: '情怀相关文章：小时候玩过的那些老游戏、它们后来怎么样了、当年的卡带与主机长什么样，写给想回头看一眼那个年代的人，配当年的图和数据。' },
    site:           { t: '站点说明与更新记录', d: '站务相关文章：这个导航站为什么这么分类排序、收录标准是什么、每次改动背后的来龙去脉，想了解这个站本身怎么回事，看这一栏就够了。' },
    'game-history': { t: '游戏历史与老游戏背后的故事', d: '游戏史相关文章：主机大战怎么打的、当年的销量数据、被删掉的内容、后来的续作与同人作品，把老游戏放回它当年的处境里讲清楚，不吹不黑。' },
    cartridge:     { t: '卡带拾录：老游戏与游戏史', d: '卡带拾录相关文章：卡带时代的老游戏、被删掉的内容、开发废案与游戏史考据，逐篇说明资料出处和推测边界，不提供游戏本体或 ROM 下载。' },
    pokemon:       { t: '宝可梦系列考据与图鉴', d: '宝可梦相关文章：历代作品、开发废案、未采用设计与系列历史考据，附站内图鉴入口；区分公开资料与媒体推测，不提供游戏本体或 ROM 下载。' },
    'retro-game':   { t: '老游戏回顾与怀旧玩法', d: '老游戏相关文章：DOS 与卡带时代的名作、现在用什么模拟器玩、去哪找资料、怎么存档，以及它们在今天的机器上还能跑成什么样、要不要额外设置。' },
    handheld:       { t: '固件路线与硬件走向', d: '开源掌机相关文章：屏幕、芯片和体积这一年往哪走，以及 H700 机型上 Linux 固件、安卓、BaseOS 前端和游戏移植四条路线，各自的支持范围、成熟度和要付出的代价。' },
    budget:         { t: '预算装机与配件价格参考', d: '预算装机相关文章：不同价位怎么分配预算、内存显卡涨价时如何调整配置，以及电源和机箱这些容易超支的配件该留多少余量，价格与兼容口径分别说清。' },
    emu:           { t: '掌机模拟器与固件更新', d: '掌机模拟器相关文章：PS1、DS 与老主机模拟器的新版本、固件和前端变化，以及掌机运行能力与存档兼容性，只记正式发布内容，不提供游戏文件获取或安装步骤。' },
    retro:         { t: '复古掌机与老游戏复刻', d: '复古游戏相关文章：开源掌机的新品与系统变化、老游戏复刻重制和模拟器更新，以及同人项目的开发状态；说明来源与发售口径，不追传闻，不附游戏文件。' },
    compare:        { t: '硬件参数与兼容性对比', d: '硬件对比相关文章：把尺寸、功耗、接口和兼容条件放在同一张表里，逐项说明哪些能直接比较、哪些必须限定档位，避免只看型号名或单个参数就下结论。' },
    cpu:            { t: '桌面处理器行情与选购', d: 'CPU 相关文章：Intel 与 AMD 桌面处理器的券后价与史低记录、平台与内存搭配、各级别型号的规格差和选购建议，价格注明查询日期与渠道来源。' },
    gpu:            { t: '显卡品牌、用料与保修选购', d: '显卡相关文章：同一颗芯片不同品牌差在哪、用料和散热怎么看、保修政策怎么比，以及不同价位档次的取舍，帮你把多花的几百块花明白。' },
    buying:         { t: '掌机与配件选购：存储卡、外设与避坑', d: '选购相关文章：掌机存储卡怎么挑、容量与速度等级怎么看、扩容卡怎么验，以及 Switch 与开源掌机各该买哪种卡；先看设备再下单，买错不通用。' },
    chip:           { t: '掌机芯片档位与选购对照全解', d: '芯片相关文章：同一颗芯片的掌机为什么差价几百块，五档芯片各管哪一段、屏幕形态和摇杆按键的钱花在哪，附预算反查与下单前核对顺序，按掌机库记录价逐项对照，不写帧数也不承诺全库流畅。' },
  };

  var SEO_META = {
    home: { title: '存档点 - 游戏网站导航 | 单机游戏·掌机·史低·装机' },
    cats: {
      playonline: { title: '点开即玩导航 - 浏览器在线玩的经典游戏 - 存档点', desc: '不用装模拟器，浏览器打开就能玩的经典游戏、宝可梦同人游戏和网页小游戏：GBA 改版、红白机、DOS 老游戏、Flash 存档站都在这里，云游戏在「单机游戏」分类里。' },
      games:     { title: '单机游戏导航 - 游戏资讯与独立游戏网站推荐 - 存档点', desc: '单机游戏站点导航：游戏资讯评测、流程攻略与玩家社区、Galgame 资料站、独立游戏作品、Steam 史低与正版折扣、云玩与辅助工具入口，想玩的游戏站一次收齐。' },
      retro:     { title: '掌机复古导航 - 开源掌机与模拟器推荐 - 存档点', desc: '开源掌机与复古游戏导航。资讯社区看讨论，模拟器与游戏合集找资料，工具里放模拟器、串流和刷机，厂商官网单独一组，从买机到刷好系统一条线收齐。' },
      hardware:  { title: '硬件装机导航 - 电脑配置单与装机教程 - 存档点', desc: '电脑装机导航：按预算配齐零件、核对电源瓦数与型号档位、下载系统与驱动、跑分测画面、游戏工具，从选机到装好跑通，一条流程走完。' }
    },
    tools: {
      handheld: '掌机数据库_{N}台掌机参数对比 - 存档点',
      build:    '装机向导_配置单、电源瓦数与天梯 - 存档点',
      screen:   '屏幕参数计算器_PPI与点距计算 - 存档点',
      pad:      '手柄测试_按键摇杆扳机检测 - 存档点',
      key:      '键盘测试_按键与多键无冲检测 - 存档点',
      dex:      '宝可梦图鉴工具_九代1025只属性查询 - 存档点'
    }
  };

  var PAGES = [
    { slug: 'about', file: 'about.md', title: '关于本站', kicker: '关于', mail: true },
    { slug: 'disclaimer', file: 'disclaimer.md', title: '免责声明', kicker: '免责', mail: true },
    { slug: 'privacy', file: 'privacy.md', title: '隐私说明', kicker: '隐私', mail: true },
    { slug: 'rules', file: 'rules.md', title: '收录规则', kicker: '收录', mail: true },
    { slug: 'changelog', file: 'changelog.md', title: '更新日志', kicker: '更新', mail: false },
    /* 2026-11-05（MUSE 执行文件 3.5）：掌机模拟器总表。
       从「掌机复古 / 游戏工具」和新手页第 4 步链过来。 */
    { slug: 'emulators', file: 'emulators.md', title: '掌机模拟器总表', kicker: '模拟器', mail: false },
    /* 2026-11-07 第四轮第 4 节：二级页面「好站收藏」。
       内容是别家的 AI 好站，以后从 awesome-telegram（github.com/TGrpg/awesome-telegram）里挑，
       本站只放链接，不托管内容、不加顶级分类，入口放页脚。现在是「待更新」的空页。
       2026-12-01 站长：内容还没攒起来，先从页脚下线、页面 noindex 且不进 sitemap；
       等有 8–10 条核验过的再放出来（去掉 noindex、加回页脚即可）。 */
    { slug: 'favs', file: 'favs.md', title: '好站收藏', kicker: '收藏', mail: false, noindex: true }
  ];

  /* 工具：2026-11-05（MUSE 执行文件 3.1 / 5.5）起，工具定义放在 data/tools.json。
     这里只留占位数组，build() 里用数据文件把它填上。
     顺序：5 个主推在前，3 个顺手（屏幕 / 手柄 / 键盘测试）在最后，不主推、不升级。 */
  var TOOLS = [];
  /* 链出去的专业工具：别人的东西比自己重做靠谱，只放链接（MUSE 执行文件 3.3）。 */
  var PRO_TOOLS = [];

  /* 旧地址 → 新地址（自动生成跳转页，避免死链） */
  var BUILTIN_REDIRECTS = {
    'tools/build-check': 'tools/build',
    'tools/cpu': 'tools/build',
    'tools/gpu': 'tools/build',
    /* 2026-11-09：四个装机工具合并进 tools/build/「装机向导」，旧地址全部保留 */
    'tools/budget': 'tools/build',
    'tools/psu': 'tools/build',
    'tools/tier': 'tools/build',
    /* 2026-11-03 R9：原来指向 index.html#g-deals，canonical 带 # 不合法，改为首页 */
    'tools/deals': '',
    /* 2026-11-03 R1：游戏资源类目删除，旧地址跳到复古专区 */
    'c/resources': 'c/retro/',
    /* 2026-11-13 站长拍板（改版 v5）：主机史低页取消、任天堂史低取消（以后写成文章），
       首页只留 PC 一张卡。旧地址保留跳转，免得搜藏夹/搜索引擎死链。
       2026-12-16 站长重新拍板：任天堂折扣复活为固定聚合页 /week/ns/（日期稿越积越多、
       判重风险 + 用户需要固定入口），故移除 week/ns 跳转键、由下方生成真实页面；
       week/console 仍是跳转页。 */
    'week/console': 'week/'
  };
  /* 这些旧地址的分享链接常带参数（#b= / #p= / #t=）。meta refresh 不保留片段，
     给它们加一段脚本把原 hash 拼到新地址；关掉 JS 时仍有 2 秒后的 meta 跳转兜底。
     新页的四个引擎都能从同一条多段 hash 里读出自己那段，不用改段名。 */
  var KEEP_HASH_REDIRECTS = ['tools/budget', 'tools/psu', 'tools/tier'];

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
  function dayNum(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : NaN;
  }
  function recentSites(list, days, fromMonday) {
    var now = dayNum(today());
    var d = new Date(Number(today().slice(0, 4)), Number(today().slice(5, 7)) - 1, Number(today().slice(8, 10)));
    var start = now - days + 1;
    if (fromMonday) start = now - ((d.getDay() + 6) % 7);
    return (list || []).filter(function (s) {
      var n = dayNum(s.added);
      return isFinite(n) && n >= start && n <= now;
    }).sort(function (a, b) { return dayNum(b.added) - dayNum(a.added) || (a.order || 0) - (b.order || 0); });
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

  /* ---- 资源版本号（2026-11-15 方案 C）----------------------------------
     `?v=` 只挂在 CSS / JS / 字体 / 站点图标这些「会被浏览器缓存的静态资源」
     后面（见 src/templates/base.html、dex.css 注入、site-icons 注入）。
     老口径把 file 里所有输入（含 data/*.json、content/*.md、data/deal-covers/）
     一起算，结果每次史低采集写盘、甚至只是下载了一张新封面，1095 个 HTML
     的 `?v=` 就全变一遍 —— 看起来像整站都要重传，实际一个 CSS 字节都没改。

     现在只认 src/ 下这几类静态资源的路径 + 长度 + 首/中/尾字符。
     2026-12-08 补 src/tools/：模板里用到的类名决定 tpl-<模板>.css 子集内容，
     模板加了新类却不换 ?v=，回访用户会按 immutable 缓存抱旧子集样式。
     效果：数据轮（价格、文章、站点）不再牵动 `?v=`，线上旧页面带着旧的
     `?v=` 照样加载，日常只需上传真正变了的几个 HTML；改样式/脚本才必须
     整包覆盖，`?v=` 也确实会变。
     注意：build.cjs 与 check.cjs 读到的 src 范围不一样（后者会多读 backup/
     docs/ 等），所以口径必须按前缀白名单筛，不能拿 Object.keys(file) 全量算。
     单独导出给 check.cjs 做「数据变不动 / 样式变必动」的断言，避免两处算法走偏。 */
  var VER_ASSET = /^src\/(css|js|fonts|img|site-icons|site-icons-custom|site-icons-raw|tools)\//;
  function versionOf(file) {
    var seed = 0;
    Object.keys(file).filter(function (k) { return VER_ASSET.test(k); }).sort().forEach(function (k) {
      var v = file[k];
      var n = typeof v === 'string' ? v.length : (v && v.byteLength) || (v && v.length) || 0;
      seed = (seed * 31 + k.length + n) % 2147483647;
      if (typeof v === 'string' && n) {
        seed = (seed * 31 + v.charCodeAt(0) + v.charCodeAt(n >> 1) + v.charCodeAt(n - 1)) % 2147483647;
      }
    });
    return seed.toString(36).slice(0, 6) || 'v1';
  }

  /* ---------------- 主流程 ---------------- */
  function build(src) {
    if (DEP_ERROR) throw new Error(DEP_ERROR);
    var rep = {
      errors: [], warnings: [], infos: [], stats: {}, missingChars: [],
      links: [], icons: [], generatedAt: new Date().toISOString()
    };
    var outputs = [];
    /* 2026-11-14（清单 11.13 第 1 条）：所有新标签打开的外链统一补 noreferrer，
       不向第三方传递来源。放在唯一出口，避免二十来个生成点逐个改漏；
       只处理 HTML 文本，已带 noreferrer 的跳过，无 rel 的保持原样（现状 0 个）。 */
    function out(path, text) {
      if (/\.html$/i.test(path) && typeof text === 'string') {
        text = text.replace(/<a\b[^>]*>/g, function (tag) {
          if (tag.indexOf('target="_blank"') < 0) return tag;
          var m = /rel="([^"]*)"/.exec(tag);
          if (!m || /\bnoreferrer\b/.test(m[1])) return tag;
          return tag.replace(/rel="([^"]*)"/, 'rel="$1 noreferrer"');
        });
      }
      outputs.push({ path: path, text: text });
    }
    function outBin(path, bytes) { outputs.push({ path: path, bytes: bytes }); }

    var file = {};
    Object.keys(src).forEach(function (k) { file[k.replace(/\\/g, '/')] = src[k]; });
    function get(p) { return file[p]; }
    function text(p) { return file[p] == null ? null : toText(file[p]); }

    /* 2026-11-05：数据文件按 MUSE 执行文件第 5.5 节归位。
       config.json → data/config.json；sites.json → data/sites.json；
       分类拆出来单独放 data/categories.json（分类结构跟站点数据没关系，分开更好维护）；
       文章 posts/ → content/blog/。 */
    var cfgRaw = text('data/config.json'), sitesRaw = text('data/sites.json'), catsRaw = text('data/categories.json');
    if (cfgRaw == null) rep.errors.push('找不到 data/config.json，请确认选的是项目文件夹（里面有 data/config.json、data/sites.json、data/categories.json）。');
    if (sitesRaw == null) rep.errors.push('找不到 data/sites.json。');
    if (catsRaw == null) rep.errors.push('找不到 data/categories.json。');
    if (rep.errors.length) return { outputs: [], report: rep };

    var cfg, siteData, catsData;
    try { cfg = JSON.parse(cfgRaw); } catch (e) { rep.errors.push('data/config.json 不是合法的 JSON：' + e.message); }
    try { siteData = JSON.parse(sitesRaw); } catch (e) { rep.errors.push('data/sites.json 不是合法的 JSON：' + e.message + '（常见原因：少逗号、多逗号、引号用的是中文引号）'); }
    try { catsData = JSON.parse(catsRaw); } catch (e) { rep.errors.push('data/categories.json 不是合法的 JSON：' + e.message); }

    /* 工具定义：data/tools.json（2026-11-05 MUSE 执行文件 5.5）。
       结构 { version, tools:[…], pro:[…] }——tools 是站内工具，pro 是链出去的专业工具。 */
    var toolsRaw = text('data/tools.json');
    var toolsData = null;
    if (toolsRaw == null) {
      rep.warnings.push('找不到 data/tools.json，工具页不会生成。');
    } else {
      try { toolsData = JSON.parse(toolsRaw); }
      catch (e) { rep.errors.push('data/tools.json 不是合法的 JSON：' + e.message); }
    }
    if (rep.errors.length) return { outputs: [], report: rep };

    var cv = VAL.config(cfg), sv = VAL.sites(siteData, cv.value, catsData);
    cv.errors.forEach(function (m) { rep.errors.push(m); });
    cv.warnings.forEach(function (m) { rep.warnings.push(m); });
    sv.errors.forEach(function (m) { rep.errors.push(m); });
    sv.warnings.forEach(function (m) { rep.warnings.push(m); });
    if (rep.errors.length) return { outputs: [], report: rep };

    TOOLS = (toolsData && Array.isArray(toolsData.tools)) ? toolsData.tools : [];
    PRO_TOOLS = (toolsData && Array.isArray(toolsData.pro)) ? toolsData.pro : [];
    if (!TOOLS.length) rep.warnings.push('data/tools.json 里 tools 是空的，工具页不会生成。');

    /* 2026-11-15（站长拍板 C4）：图鉴登记为第 6 个工具，但它是 /dex/ 独立子站，
       既没有 src/tools/dex.html，也没有自己的工具 JS。注册表里带 standalone + url，
       下面凡是「按 id 拼 tools/<id>/」的地方一律走这两个函数，
       否则会生成 /tools/dex/ 死链或漏文件警告。
       toolPeerHref 用于「从某个工具页跳到另一个工具」，起点是 /tools/<id>/。 */
    function toolRootHref(t) { return t.url || ('tools/' + t.id + '/'); }
    function toolPeerHref(t) { return t.standalone ? '../../' + (t.url || '') : '../' + t.id + '/'; }
    function ordinaryTools() { return TOOLS.filter(function (t) { return !t.standalone; }); }

    /* ============ 宝可梦图鉴 /dex/：数据先读 ============
       数据来自 _verify/dex_fetch.py 抓的 data/dex/pokemon/*.json，一只一个文件。
       2026-11-11 挪到最前面读：首页工具条、工具页入口卡都要先知道收了多少只。 */
    var DEX_LIST = [];
    var DEX_SITEMAP = [];
    Object.keys(file).forEach(function (p) {
      if (!/^data\/dex\/pokemon\/\d{4}\.json$/.test(p)) return;
      try {
        DEX_LIST.push(JSON.parse(toText(file[p])));
      } catch (e) {
        rep.errors.push(p + ' 不是合法 JSON：' + e.message);
      }
    });
    DEX_LIST.sort(function (a, b) { return a.id - b.id; });

    /* ---- 世代分组（2026-11-11 站长选方案 A：各代并列，互不影响）----
       GEN 1 沿用 /dex/，151 条老链接一个不动；2 代起放 /dex/gen2/、/dex/gen3/。
       以后抓新一代，dex_fetch.py 抓完把这代的 status 改成 live 就会出整套页面。 */
    var DEX_BY_GEN = {};
    var DEX_GEN_INFO = {};
    (function () {
      var gd = file['data/dex/generations.json'] == null
        ? null : JSON.parse(toText(file['data/dex/generations.json']));
      ((gd && gd.items) || []).forEach(function (g) { DEX_GEN_INFO[g.gen] = g; });
      DEX_LIST.forEach(function (d) {
        if (!DEX_GEN_INFO[d.gen]) {
          rep.warnings.push('No.' + d.id + ' ' + d.name_zh + ' 属于第 ' + d.gen +
            ' 世代，但 generations.json 里没有这一代，页面不会生成。');
        }
        (DEX_BY_GEN[d.gen] = DEX_BY_GEN[d.gen] || []).push(d);
      });
    })();
    function dexDir(gen) { return gen === 1 ? 'dex/' : 'dex/gen' + gen + '/'; }
    function dexRegion(gen) { return (DEX_GEN_INFO[gen] || {}).region || ('第 ' + gen + ' 世代'); }
    var DEX_LIVE_GENS = Object.keys(DEX_BY_GEN).map(Number).sort(function (a, b) { return a - b; })
      .filter(function (g) { return (DEX_GEN_INFO[g] || {}).status === 'live'; });
    /* 抓一半就开 live 会出半套页面，这里拦一下：数量对不上就报警（不拦，方便试跑） */
    DEX_LIVE_GENS.forEach(function (g) {
      var r = String((DEX_GEN_INFO[g] || {}).range || '');
      var mm = r.match(/^(\d+)-(\d+)$/);
      if (!mm) return;
      var need = Number(mm[2]) - Number(mm[1]) + 1;
      if (DEX_BY_GEN[g].length < need) {
        rep.warnings.push('第 ' + g + ' 世代按 range ' + r + ' 应有 ' + need + ' 只，实际只有 ' +
          DEX_BY_GEN[g].length + ' 只。');
      }
    });
    /* 首页横卡、工具页入口卡的简介用，不要写成「关东 151 只」那种硬编码 */
    /* 2026-11-12（P1-0）：首页工具卡只留一行副标题。
       原来把九代只数一整串塞进 12px 小字（关东 151 只 · 城都 100 只 · …），
       手机上折成三行，正是评审说的「一进去全是小字」。逐代明细图鉴首页都有，这里不重复。 */
    var CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    function cnNum(n) { return n >= 0 && n <= 10 ? CN_NUM[n] : String(n); }
    function dexBrief() {
      return '全国图鉴 ' + DEX_LIST.length + ' 只 · ' + cnNum(DEX_LIVE_GENS.length) + '代全收';
    }
    /* /tools/ 的大卡简介只有 4 行（-webkit-line-clamp:4），六代逐条列会被裁成断头句。
       大卡只给总量 + 世代数，逐代只数留给首页横卡（手机端会折行显示）和图鉴首页。 */
    function dexBriefShort() {
      return '全国图鉴 ' + DEX_LIST.length + ' 只 · ' + DEX_LIVE_GENS.length + ' 个世代';
    }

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
    /* 2026-11-12：原来写「更多资源」，数据里叫「第三方资源」，
       于是下面那句「第三方站点，与本站无关」在线上从来没输出过。改成读数据里的真名字。 */
    var MORE_SUB = '第三方资源';
    var THIRD_SUB = '第三方资源';
    if (C.showResources === false) {
      var beforeHide = V.sites.length;
      V.sites = V.sites.filter(function (s) { return !s.owner_pick; });
      if (beforeHide !== V.sites.length) {
        rep.infos.push('showResources 是 false，' + (beforeHide - V.sites.length) + ' 条第三方资源站和「' + MORE_SUB + '」分组已隐藏。');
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
    ['base', 'home', 'blogindex', 'category', 'post', 'list', 'page', 'tool', 'tools', '404', 'start', 'week', 'deals', 'dexlist', 'dex'].forEach(function (n) {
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
    /* 2026-11-23：掌机库从 130 台扩到更多后，台数不再写死在代码与数据里。
       库子变了只要改 data/handhelds.json，文案里的 {N} 自动换成当前台数。 */
    var HH_N = (HH && Array.isArray(HH.handhelds)) ? HH.handhelds.length : 0;
    if (HH_N) {
      Object.keys(SEO_META.tools).forEach(function (k2) {
        SEO_META.tools[k2] = String(SEO_META.tools[k2]).replace('{N}', HH_N);
      });
      TOOLS.forEach(function (t2) {
        if (t2.brief) t2.brief = String(t2.brief).replace('{N}', HH_N);
        if (t2.desc) t2.desc = String(t2.desc).replace('{N}', HH_N);
      });
    }
    /* 本周史低是单独一页的空表。采集工具改 data/week-deals.json 的 name / price / url。
       空字符串就留空格子，页面上不写「待填」。文件被清空时仍画出 8 行空位。 */
    var weekFile = readJson('data/week-deals.json', { rows: [] });
    var weekList = [];
    var weekSrc = (weekFile && Array.isArray(weekFile.rows)) ? weekFile.rows : [];
    weekSrc.forEach(function (r, i) {
      if (!r || typeof r !== 'object' || weekList.length >= 40) return;
      var name = String(r.name || '').trim();
      var price = String(r.price || '').trim();
      var url = String(r.url || '').trim();
      if (url && !/^https?:\/\//i.test(url)) {
        rep.errors.push('data/week-deals.json 第 ' + (i + 1) + ' 条的 url 要以 http:// 或 https:// 开头。');
      }
      weekList.push({ name: name, price: price, url: url });
    });
    if (weekSrc.length > 40) rep.warnings.push('data/week-deals.json 超过 40 条，多出来的不显示。');
    if (!weekList.length) {
      for (var wi = 0; wi < 8; wi++) weekList.push({ name: '', price: '', url: '' });
    }
    /* 三个史低页的真实价格：由 _verify/deal_collect.py 采集后写 data/deals.json。
       某一条线没采到（任天堂 / PSN / Xbox 这轮没做）就保持空数组，
       页面照旧输出「待更新」占位行 —— 宁可空着，也不编价格。 */
    /* 2026-11-13（P3）：采来的「截止时间」只写了 月-日 时:分（采集脚本就是这种格式），
       过期了还挂在页面上，访客会照着去领早已结束的 0 元 —— 实测 /week/pc/ 上
       LISA 的截止时间是 11-10 14:59，页面却一直在推。
       所以渲染前先按截止时间过一遍，过期的直接不输出。
       写「见商店页」的（Steam / GOG）没有具体截止时间，不参与判断 ——
       那类页面的折扣本身就滚动更新，没法也不需要本地判到期。 */
    function dealDeadline(until, yearHint) {
      var m = /^(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})$/.exec(String(until || '').trim());
      if (!m) return null;
      var y = parseInt(String(yearHint || '').slice(0, 4), 10);
      if (!(y > 2000)) y = new Date().getFullYear();
      /* 跨年兜底：采集时间在 12 月、截止写 01-03，算到明年 */
      var mo = parseInt(m[1], 10), dy = parseInt(m[2], 10);
      var upd = parseInt(String(yearHint || '').slice(5, 7), 10);
      if (upd >= 11 && mo <= 2) y += 1;
      return new Date(y, mo - 1, dy, parseInt(m[3], 10), parseInt(m[4], 10), 0, 0);
    }
    /* 返回还没过期的那些；没截止时间的原样留着。 */
    function dealKept(rows, yearHint, now) {
      var t = (now === undefined ? Date.now() : now);
      return (rows || []).filter(function (r) {
        var dl = dealDeadline(r.until, yearHint);
        return !dl || dl.getTime() >= t;
      });
    }
    var dealExpired = [];
    var expiredNames = [];
    var dealFile = readJson('data/deals.json', { updated: '', sections: {} });
    var DEALS = {
      updated: String((dealFile && dealFile.updated) || ''),
      /* 只把「有来源失败」这个事实带到页面，不输出内部异常文本。 */
      sourceErrors: Array.isArray(dealFile && dealFile.errors) ? dealFile.errors.length : 0,
      sections: {}
    };
    var dealSections = (dealFile && dealFile.sections) || {};
    /* 每节最多输出多少行。原来统一 20 行，2026-11-13 接 ITAD 与 CreatorHub 后不够用：
       ITAD 一轮就能给 24 条第三方、卡带文案一次 53 条，被截掉等于白采。
       这里要和采集器 `_verify/deal_hub.py` 的 LIMITS 保持一致 ——
       两边不一致就会出现「采到 24 条、页面只有 20 条、验收报缺 4 条」这种假故障。 */
    var DEAL_CAP = { free: 12, steam: 40, third: 24, eshop: 20, cartridge: 60, ps: 20, xbox: 20 };
    Object.keys(dealSections).forEach(function (k) {
      var cap = DEAL_CAP[k] || 20;
      var arr = Array.isArray(dealSections[k]) ? dealSections[k] : [];
      var clean = [];
      arr.forEach(function (r, i) {
        if (!r || typeof r !== 'object' || clean.length >= cap) return;
        var name = String(r.name || '').trim();
        var url = String(r.url || '').trim();
        if (!name) return;
        /* 2026-11-13：卡带价来自 UP 的图文/视频文案，只有「哪个服多少钱」，
           没有落地页 —— 强行要求 https 会让整节报错（实测 53 条全被拦下，构建直接失败）。
           规则改为：可以没有链接，但**有就必须是 http(s)**，防止塞进 javascript: 之类的东西。 */
        if (url && !/^https?:\/\//i.test(url)) {
          rep.errors.push('data/deals.json 的 ' + k + ' 第 ' + (i + 1) + ' 条 url 要以 http:// 或 https:// 开头。');
          return;
        }
        clean.push({
          name: name,
          orig: String(r.orig || '').trim(),
          price: String(r.price || '').trim(),
          off: String(r.off || '').trim(),
          until: String(r.until || '').trim(),
          low: String(r.low || '').trim(),
          /* 2026-11-26：保留真实史低金额与来源标记，页面用同一套金额比较渲染，
             不再把「历史最低价」列写成只有「是 / —」的判定列。 */
          histLow: String(r.histLow || '').trim(),
          isLow: r.isLow === true,
          flag: String(r.flag || '').trim().toUpperCase(),
          url: url,
          src: String(r.src || '').trim(),
          /* 2026-11-13（站长拍板）：热度角标 + 中文名悬停要用的两个字段。
             heat 缺省空串（parseInt 后 NaN → 不出角标）；origName 是日服折扣
             主显中文时的日文原名（悬停 title 用），没映射就没有这个键。 */
          heat: (r.heat === undefined || r.heat === null) ? '' : r.heat,
          origName: String(r.origName || '').trim(),
          /* 2026-11-13 改版 v5：限免 hero 卡封面 —— 值是 cover 文件名（itad.link
             里的 deal uuid，采集器按这个名下载进 data/deal-covers/）。只收
             「文件名安全」的值（32 位十六进制串），防止把任意外部 URL 带进页面。 */
          cover: /^[0-9a-f]{32}$/.test(String(r.cover || '').trim()) ? String(r.cover).trim() : ''
        });
      });
      /* P3：过期的先剔掉（截止时间明确写了、而且已经过了）。
         剔掉的记进 rep.warnings，构建日志里看得见，不会悄悄少条数。 */
      var before = clean.length;
      var kept = dealKept(clean, DEALS.updated);
      if (kept.length !== before) {
        dealExpired.push(k + ' 剔掉 ' + (before - kept.length) + ' 条过期');
        clean.forEach(function (r) {
          var dl = dealDeadline(r.until, DEALS.updated);
          if (dl && dl.getTime() < Date.now()) expiredNames.push(r.name);
        });
      }
      DEALS.sections[k] = kept;
    });
    /* 本周史低那张简表（data/week-deals.json）只有 名字 / 现价 / 链接，没有截止时间，
       自己判不了过期。但同一款游戏如果在上面的三个清单里已经过了截止时间，
       简表里那条也一定是旧的 —— 按名字对一遍剔掉，别让 /week/ 继续推已结束的 0 元。 */
    if (expiredNames.length) {
      var wBefore = weekList.length;
      weekList = weekList.filter(function (r) {
        return !r.name || expiredNames.indexOf(r.name) < 0;
      });
      if (weekList.length !== wBefore) {
        dealExpired.push('本周简表 剔掉 ' + (wBefore - weekList.length) + ' 条（与上面同款）');
        if (!weekList.length) {
          for (var wj = 0; wj < 8; wj++) weekList.push({ name: '', price: '', url: '' });
        }
      }
    }
    if (dealExpired.length) {
      rep.warnings.push('史低有过期条目已自动剔除：' + dealExpired.join('；') + '（截止时间明确的才会判，写「见商店页」的不判）');
    }
    function dealRows(key) { return (key && DEALS.sections[key]) || []; }
    function dealCount(keys) {
      return (keys || []).reduce(function (n, k) { return n + dealRows(k).length; }, 0);
    }
    function dealPriceNum(value) {
      var m = /-?\d[\d,]*(?:\.\d+)?/.exec(String(value || '').replace(/,/g, ''));
      return m ? parseFloat(m[0]) : null;
    }
    function dealCutNum(off) {
      var m = /^-(\d+)%$/.exec(String(off || ''));
      return m ? parseInt(m[1], 10) : 0;
    }
    /* 史低展示只认同一货币下的金额比较。API 的 H/N 标记可能来自舍入或
       不同历史区间，不能覆盖「现价高于历史最低价」这个事实。 */
    function dealLowInfo(r) {
      var price = dealPriceNum(r.price), hist = dealPriceNum(r.histLow);
      if (price !== null && price <= 0) {
        return { kind: 'free', label: '0 元底价', amount: r.histLow || r.price || '' };
      }
      if (hist === null) return { kind: 'none', label: '—', amount: '' };
      var diff = price === null ? null : price - hist;
      if (diff !== null && diff <= 0.005) {
        return {
          kind: diff < -0.005 ? 'new' : 'match',
          label: diff < -0.005 ? '新史低' : '持平史低',
          amount: r.histLow
        };
      }
      if (diff !== null) {
        var unit = (/^[^\d-]+/.exec(String(r.price || '')) || [''])[0];
        return { kind: 'near', label: '距史低 ' + unit + diff.toFixed(2), amount: r.histLow };
      }
      return { kind: 'none', label: '—', amount: r.histLow };
    }
    function dealDataAttrs(r, key) {
      var info = dealLowInfo(r), price = dealPriceNum(r.price);
      return ' data-deal-key="' + esc(key) + '"' +
        ' data-name="' + esc(r.name || '') + '"' +
        ' data-orig-name="' + esc(r.origName || '') + '"' +
        ' data-store="' + esc(r.src || '') + '"' +
        ' data-price="' + (price === null ? '' : price) + '"' +
        ' data-cut="' + dealCutNum(r.off) + '"' +
        ' data-low-kind="' + info.kind + '"' +
        ' data-free="' + (price !== null && price <= 0 ? '1' : '0') + '"' +
        ' data-until="' + esc(r.until || '') + '"' +
        ' data-heat="' + (dealPriceNum(r.heat) || 0) + '"';
    }
    function dealEndingBadge(r) {
      if (!dealDeadline(r.until, DEALS.updated)) return '';
      return '<span class="deal-ending" data-deal-ending hidden>即将结束</span>';
    }
    function dealUntilLabel(r) {
      return r.until && r.until !== '见商店页' ? r.until + ' 截止' : '领取时限见商店页';
    }
    if (rep.errors.length) return { outputs: [], report: rep };

    /* ---- 资源版本号：口径见文件上部 versionOf()（2026-11-15 方案 C）---- */
    var VERSION = versionOf(file);

    /* ============ A5：site.css 按页拆块（2026-11-30） ============
       site.css 271KB 全站单体一份，手机首屏光样式就压约 70KB（gzip 后）。
       做法：沿「规则边界」把 site.css 切成连续小块（assets/css/site-cNN.css），
       每页只链自己用得上的块；块之间、块内规则都保持原文件顺序，页内链接也按
       原顺序输出 —— 级联结果与整份文件一致，视觉零变化。
       「用得上」的口径（宁多勿少：漏样式比多下载严重）：
       ① 选择器按逗号分组，任意一组的类名/ID 全部出现在本页标记里 → 用得上；
       ② 没有类名/ID 的（body、[attr]、:root）→ 每页都带；
       ③ 运行时 JS 会动态加的类（classList / className / 模板 class="…"）→ 当"每页都有"；
       ④ @keyframes / @font-face 等不可拆的整块 → 每页都带；
       ⑤ @media / @supports 里逐条拆，每条各自包回原查询条件（@media 可重复写，合并无副作用）。
       完整 site.css 照旧输出（check 断言要用，也留回滚余地），页面不再整份链接。 */
    var CSS_SPLIT = (function () {
      var css = text('src/css/site.css') || '';
      var tokRe = /\.([A-Za-z][\w-]*)|#([A-Za-z][\w-]*)/g;

      /* 运行时 JS 动态类（只扫 src/js/：模板和数据里的类都会原样出现在页面标记里） */
      var dyn = {};
      Object.keys(file).forEach(function (p) {
        if (!/^src\/js\/.*\.js$/.test(p)) return;
        var js = text(p) || '';
        function eat(s) { String(s || '').split(/\s+/).forEach(function (c) { if (c) dyn[c] = 1; }); }
        js.replace(/classList\.(?:add|remove|toggle|replace|contains)\(([^)]*)\)/g, function (_, args) {
          args.replace(/['"]([^'"]+)['"]/g, function (__, s) { eat(s); return ''; }); return '';
        });
        js.replace(/className\s*=\s*['"]([^'"]+)['"]/g, function (_, s) { eat(s); return ''; });
        js.replace(/class="([^"]+)"|class='([^']+)'/g, function (_, a, b) { eat(a || b); return ''; });
      });
      /* 2026-12-03：数据条件类必须常驻。deal-source-warn 只在某路来源采集失败时
         才出现在页面里；不钉住的话，采集有错的那天它只被 deals 模板认领、其余
         12 份 tpl-*.css 就少一条规则，下一轮没错了又加回来。每晚一涨一落，
         部署闸门会把这 12 个样式文件当成「改版轮」拦下，采集数据永远传不上去。
         钉进 dyn = 每份模板子集都带这条规则，输出与 sourceErrors 无关。 */
      dyn['deal-source-warn'] = 1;

      /* 选择器 → 逗号分组后的 token 列表（类名裸名；id 带 #） */
      function partsOf(sel) {
        return String(sel).split(',').map(function (p) {
          var toks = [], m; tokRe.lastIndex = 0;
          while ((m = tokRe.exec(p))) toks.push(m[1] || ('#' + m[2]));
          return toks;
        });
      }
      /* 跳过注释/字符串的扫描。site.css 的注释里会写 { }（记录删掉的旧规则），
         普通 indexOf 会数进注释里，把单元切进注释、产出非法 CSS。 */
      function skipCmtStr(s, i) {
        var n = s.length;
        if (s[i] === '/' && s[i + 1] === '*') { var e = s.indexOf('*/', i + 2); return e < 0 ? n : e + 2; }
        if (s[i] === '"' || s[i] === "'") {
          var q = s[i], j = i + 1;
          while (j < n && s[j] !== q) { if (s[j] === '\\') j++; j++; }
          return j + 1;
        }
        return -1;
      }
      function nextReal(s, from, ch) {
        var i = from, n = s.length;
        while (i < n) {
          var sk = skipCmtStr(s, i);
          if (sk > i) { i = sk; continue; }
          if (s[i] === ch) return i;
          i++;
        }
        return -1;
      }
      function findClose(s, from) {
        var i = from, depth = 0, n = s.length;
        while (i < n) {
          var sk = skipCmtStr(s, i);
          if (sk > i) { i = sk; continue; }
          if (s[i] === '{') depth++;
          else if (s[i] === '}') { depth--; if (depth === 0) return i; }
          i++;
        }
        return -1;
      }

      /* ---- 切单元 ---- */
      var units = [];
      function addUnit(t, parts) { units.push({ text: t, parts: parts }); }
      function scanBody(body, wrap) {
        var p2 = 0;
        function tail(left) {
          /* 尾巴只剩注释/空白就不产出空规则（空 @media 无意义，也免得拼回对比多噪声） */
          return left.replace(/\/\*[\s\S]*?\*\//g, '').trim() ? (wrap || '') + left + (wrap ? '}' : '') : '';
        }
        while (p2 < body.length) {
          var o = nextReal(body, p2, '{');
          if (o < 0) { var t1 = tail(body.slice(p2)); if (t1) addUnit(t1, []); break; }
          var sel = body.slice(p2, o).replace(/\/\*[\s\S]*?\*\//g, '').trim();
          var c = findClose(body, o);
          if (c < 0) { var t2 = tail(body.slice(p2)); if (t2) addUnit(t2, []); break; }
          var parts = /^@/.test(sel) ? [[]] : partsOf(sel);
          addUnit((wrap || '') + body.slice(p2, c + 1) + (wrap ? '}' : ''), parts);
          p2 = c + 1;
        }
      }
      var pos = 0;
      while (pos < css.length) {
        var open = nextReal(css, pos, '{');
        if (open < 0) break;
        var sel = css.slice(pos, open).replace(/\/\*[\s\S]*?\*\//g, '').trim();
        var close = findClose(css, open);
        if (close < 0) break;
        if (/^@(media|supports)\b/i.test(sel)) {
          /* 内部逐条拆，每条包回同样的查询头 */
          scanBody(css.slice(open + 1, close), sel + '{');
        } else {
          addUnit(css.slice(pos, close + 1), /^@/.test(sel) ? [[]] : partsOf(sel));
        }
        pos = close + 1;
      }

      /* ---- 2026-11-30 二次改进：按「模板」出整份子集文件 ----
         先试过把 site.css 切成 14 个连续小块、每页挑着链 —— 实测没用：各组规则
         在文件里犬牙交错，一个 18KB 小块里只要有 1 条规则用得上就得整块加载，
         结果每页还是全量，白多十几个请求。
         现在改成：每个模板一份 site.css 的「有序子集」（assets/css/tpl-<模板>.css），
         规则先后顺序与原文件逐条一致，页面只改链接文件名 —— 级联结果零变化，
         每页下载量 = 该模板真正用到的规则量。跨模板重复的规则各存一份（体积换安全）。 */
      function needsFor(html) {
        var pageToks = {}, m;
        var re1 = /class="([^"]*)"|class='([^']*)'/g;
        while ((m = re1.exec(html))) {
          String(m[1] || m[2] || '').split(/\s+/).forEach(function (c) { if (c) pageToks[c] = 1; });
        }
        var re2 = /id="([^"]*)"|id='([^']*)'/g;
        while ((m = re2.exec(html))) pageToks['#' + String(m[1] || m[2] || '').trim()] = 1;
        var need = {};
        for (var i = 0; i < units.length; i++) {
          var parts = units[i].parts;
          for (var j = 0; j < parts.length; j++) {
            var toks = parts[j], ok = true;
            if (!toks.length) { need[i] = 1; break; }
            for (var k = 0; k < toks.length; k++) {
              var t = toks[k];
              if (dyn[t] || pageToks[t]) continue;
              ok = false; break;
            }
            if (ok) { need[i] = 1; break; }
          }
        }
        return need;
      }
      /* 把 need 集（外加「谁都不认识」的兜底规则）渲染成一个样式文件，规则保持原顺序 */
      function render(need, extra) {
        var outText = '/* 由构建器从 src/css/site.css 生成的模板子集，不要手改；改样式请改 src/css/site.css。 */\n';
        for (var i = 0; i < units.length; i++) {
          if (need[i] || extra[i]) outText += units[i].text;
        }
        return outText;
      }
      /* 2026-12-03（第二轮）：史低数据条件类不能靠「出现没出现」决定子集。
         deal-hero--single（只有 1 个限免）、deal-hero__cover--letter（没有封面图）、
         deal-off--top/hi/mid/lo（折扣档）、deal-low__badge--new/match/near/free
         （史低徽章）都由当天的采集数据决定。某天缺席 → 该规则变成「谁都不认识」
         → 塞进全部 14 份子集；第二天回来 → 只剩 deals/week 需要。
         每晚一涨一落，部署闸门把样式当改版轮，采集数据永远传不上去。
         这里不塞进所有页面，只让 deals 与 week 两份子集固定带上全部 deal-* 规则：
         输出与数据无关，其他 12 份也不会被多塞。 */
      function needsForDeal() {
        var need = {};
        for (var i = 0; i < units.length; i++) {
          var parts = units[i].parts;
          for (var j = 0; j < parts.length; j++) {
            var toks = parts[j], ok = toks.length > 0;
            for (var k = 0; k < toks.length; k++) {
              if (toks[k].indexOf('deal-') !== 0) { ok = false; break; }
            }
            if (ok) { need[i] = 1; break; }
          }
        }
        return need;
      }
      return { unitCount: units.length, needsFor: needsFor, needsForDeal: needsForDeal, render: render };
    })();
    var TPL_NEEDS = {};   /* 模板名 -> { 单元号:1 }，页面生成时累积，最后统一出样式文件 */

    var ogImage = /^https?:/.test(C.ogImage) ? C.ogImage : ((C.domain || '') + '/' + C.ogImage.replace(/^\//, ''));

    /* ---- 自定义页面（2026-11-05 后台「新增页面」功能）：pages/custom/<slug>.md ----
       文件名就是网址（/<slug>/），front matter 只认「标题」和「摘要」。
       必须在任何 page() 调用之前扫好，因为页脚导航要用它。 */
    var customPages = [];
    Object.keys(file).forEach(function (p) {
      var m = /^pages\/custom\/([a-z0-9][a-z0-9-]*)\.md$/.exec(p);
      if (!m) return;
      var parsed = MD.parse(text(p));
      customPages.push({
        slug: m[1],
        title: parsed.meta.title || m[1],
        summary: parsed.meta.summary || '',
        body: parsed.body
      });
    });
    customPages.sort(function (a, b) { return a.slug < b.slug ? -1 : (a.slug > b.slug ? 1 : 0); });

    /* ---- 广告位（这一版只预留，enabled 为 false 时什么都不输出） ---- */
    function adSlot(id) {
      if (!C.ads.enabled) return '';
      var snip = C.ads.snippets[id];
      if (!snip) return '';
      return '<aside class="ad-slot" data-slot="' + esc(id) + '" aria-label="广告">' +
        '<span class="ad-slot__tag">广告</span><div class="ad-slot__body">' + snip + '</div></aside>';
    }

    /* ---- 统计脚本（只在允许的页面输出） ---- */
    /* 51LA 的页面访问统计与事件统计是两套开关。事件统计需在 51LA 后台
       先建一个标识为 outlink 的代码事件；这里只输出合法标识，避免拼坏第三方 SDK 配置。 */
    var laOutlinkEvent = C.analytics.provider === '51la' ? String(C.analytics.outlinkEventId || '').trim() : '';
    if (laOutlinkEvent && !/^[A-Za-z0-9_-]{1,64}$/.test(laOutlinkEvent)) {
      rep.errors.push('data/config.json 的 analytics.outlinkEventId 不合规：只能用字母、数字、下划线或连字符，最长 64 位。');
      laOutlinkEvent = '';
    }
    var ANALYTICS = '';
    if (C.analytics.provider === 'baidu' && C.analytics.id) {
      ANALYTICS = '<script>var _hmt=_hmt||[];(function(){var hm=document.createElement("script");' +
        'hm.src="https://hm.baidu.com/hm.js?' + encodeURIComponent(C.analytics.id) + '";' +
        'var s=document.getElementsByTagName("script")[0];s.parentNode.insertBefore(hm,s);})();</script>';
    } else if (C.analytics.provider === 'umami' && C.analytics.id) {
      ANALYTICS = '<script async src="' + esc(C.analytics.id) + '" data-website-id=""></script>';
    } else if (C.analytics.provider === '51la' && C.analytics.id) {
      /* 2026-11-22：接 51LA（站长注册）。官方代码是两条 script，第二条调 LA.init。
         id 与 ck 同值（51LA 后台给的 ck 就是站点 id）。
         用 https:// 而不是协议相对的 //，本地 file:// 预览时不会变成 file://sdk.51.la。
         这个脚本不加 ?v= —— 第三方外链加版本号会破坏它自己的 CDN 缓存。
         图鉴页不输出（meta.noAnalytics），见 dex 那两处 page() 调用。 */
      var laId = esc(C.analytics.id);
      ANALYTICS = '<script charset="UTF-8" id="LA_COLLECT" src="https://sdk.51.la/js-sdk-pro.min.js"><\/script>' +
        '<script>LA.init({id:"' + laId + '",ck:"' + laId + '"' +
        (laOutlinkEvent ? ',autoTrack:true' : '') + '});<\/script>';
    }

    /* ---------------- 文章解析 ---------------- */
    var postCatName = {};
    C.postCategories.forEach(function (c) { postCatName[c.id] = c.name; });
    var posts = [];
    Object.keys(file).forEach(function (p) {
      if (!/^content\/blog\/[^/]+\.md$/.test(p)) return;
      var base = p.replace(/^content\/blog\//, '').replace(/\.md$/, '');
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
        /* 2026-11-22：改过正文的日期；格式不对就忽略并警告，不让它进 sitemap */
        updated: /^\d{4}-\d{2}-\d{2}$/.test(String(m.updated || '')) ? String(m.updated) : (m.updated ? (rep.warnings.push('文章「' + (m.title || slug) + '」的「更新」日期不是 YYYY-MM-DD，已忽略。'), '') : ''),
        summary: m.summary || '',
        cover: m.cover || '',
        layout: m.layout || '',
        cat: cat,
        catName: postCatName[cat],
        tags: tags,
        draft: /^true$|^1$|^是$/.test(String(m.draft || '')),
        ads: !/^false$|^0$|^否$/.test(String(m.ads == null ? 'true' : m.ads)),
        /* 2026-11-05（MUSE 执行文件 5.1）：顺序号。填了的文章按顺序号排，没填的按日期排 */
        order: m.order == null || m.order === '' ? null : Number(m.order),
        md: parsed.body
      });
      if (!m.date) rep.warnings.push('文章「' + (m.title || slug) + '」没写 date（日期），列表排序会不准。');
    });
    posts = posts.filter(function (p) {
      if (p.draft) { rep.warnings.push('文章「' + p.title + '」标了 draft: true（草稿），这次没有生成。'); return false; }
      return true;
    });
    /* 2026-11-05（MUSE 执行文件 5.1）：填了「顺序」的文章按顺序号排，且排在前头；
       没填的按日期倒序跟在后面。 */
    posts.sort(function (a, b) {
      var oa = a.order, ob = b.order;
      if (oa != null && ob != null) {
        if (oa !== ob) return oa - ob;
      } else if (oa != null) {
        return -1;
      } else if (ob != null) {
        return 1;
      }
      return String(b.date).localeCompare(String(a.date)) || String(b.slug).localeCompare(String(b.slug));
    });
    rep.stats.posts = posts.length;
    rep.stats.sites = V.sites.length;

    /* ---------------- 公共渲染 ---------------- */
    var YEAR = String(new Date().getFullYear());

    function buildTabs(root, curCat, isHome) {
      var h = '<nav class="tabs" aria-label="分类导航">';
      /* 首页没有「当前类目」，但页签必须有一个亮着（第 11 条：一次只能一个选中）。
         这里先算出第一个真的会渲染出来的类目，首页就亮它；site.js 的滚动监听会接管。 */
      var firstId = null;
      V.categories.forEach(function (c) {
        if (firstId || !c.showTab) return;
        if (!V.sites.filter(function (s) { return s.cat === c.id; }).length) return;
        firstId = String(c.dataCat).split(' ')[0];
      });
      /* 2026-11-12（P1-1）：首页 / 工具页 / 新手页不属于任何分类，
         以前 curCat 为空就退回 firstId，结果这几页全亮「单机游戏」。
         传 '__none__' 表示「这一页没有当前类目」，一个都不亮；
         首页带 #g-xxx 进来时仍由 site.js 按锚点点亮对应页签。 */
      var noCat = curCat === '__none__';
      V.categories.forEach(function (c) {
        if (!c.showTab) return;
        if (!V.sites.filter(function (s) { return s.cat === c.id; }).length) return;
        var id = String(c.dataCat).split(' ')[0];
        var href = root ? root + 'index.html#g-' + id : '#g-' + id;
        /* 2026-11-05（修正文件第 11 条）：原来 5 个页签全带 sel，
           站长看不出「现在在哪一类」。sel 只给当前这一类，其余保持普通态；
           首页由 site.js 的滚动监听标出正在看的那一组。 */
        var cur = noCat ? '' : (curCat ? (curCat === c.id ? ' aria-current="page"' : '') : (id === firstId ? ' aria-current="page"' : ''));
        /* 2026-11-11：页签前面补一个像素图标，用站里现成的那套（src/img/icons.svg）。
           底色沿用该类目自己的 orb 色，和分类页标题、工具卡保持同源。
           图标默认只在芥末黄皮肤显示（见 site.css 末尾），其它三套外观完全不变。 */
        var ico = '<span class="px-orb px-orb--sm tab__ico orb--' + esc(c.orb || 'teal') + '">' +
          '<svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon || 'bag') + '"/></svg></span>';
        h += '<a class="tab' + (cur ? ' tab--cur sel' : '') + '" href="' + esc(href) + '" data-scroll="' + esc(id) + '"' + cur + '>' + ico + esc(c.tab) + '</a>';
      });
      /* 2026-11-09 方案 A：删掉原来硬插在折扣类后面的「史低」页签。
         它和「游戏史低」名字撞车，指向的又是一页还没采到价格的空表；
         本周清单改从「游戏史低」分类页的三张卡进入，等有真实价格再考虑加回一级导航。 */
      /* 2026-11-18（站长）：顶栏补「日常休闲」页签，当时只在首页出现。
         2026-12-10（站长）：内页顶栏也要有，和首页导航保持一致——
         内页没有休闲区，链接指回首页的 #g-leisure。
         2026-11-28：不能再用 curCat==='__none__' 判断首页，因为工具页、文章页、
         图鉴页等也属于「无分类页」。由 page() 显式传入 isHome，避免跨页坏锚点。 */
      var leisureHref = isHome ? '#g-leisure' : root + 'index.html#g-leisure';
      h += '<a class="tab tab--leisure" href="' + esc(leisureHref) + '" data-scroll="leisure">' +
        '<span class="px-orb px-orb--sm tab__ico orb--grape"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-cup"/></svg></span>' +
        '日常休闲</a>';
      /* 类目之后接「文章」：上面 5 个是站外站点清单（点进去还是在本站分类页，
         但内容是别家的站），这个是站内原创阅读区。两者性质不同，中间加一道竖线。
         底色不再常驻，只有在文章区时才由 [aria-current] 高亮。 */
      var bcur = curCat === 'blog' ? ' aria-current="page"' : '';
      h += '<span class="tabs__sep" aria-hidden="true"></span>' +
        '<a class="tab tab--blog" href="' + root + 'blog/" aria-label="读档区"' + bcur + '>' +
        '<span class="px-orb px-orb--sm tab__ico orb--mint"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-doc"/></svg></span>' +
        '读档</a>';
      return h + '</nav>';
    }
    /* 便捷工具：站长自用的高频网站，点了就离开本站。
       2026-11-05（修正文件第 17 条）：标题从「站外快捷入口」改成「便捷工具」。
       2026-11-07 第五轮第 3 条：不为了凑满去加站，也不画占位框——只画真链接，
       其余留白；以后在后台加多少，flex 自动换行排开。
       2026-11-07 追加：标题挪到框外（跟「官方购买地址」「本周史低」那些区块一致），
       有框的那一格里只放链接。 */
    function quickBarHtml() {
      var list = C.quickLinks || [];
      if (!list.length) return '';
      var seenUrl = {};
      list = list.filter(function (q) {
        var key = String(q.url || '').replace(/\/+$/, '').toLowerCase();
        if (!key || seenUrl[key]) return false;
        seenUrl[key] = true;
        return true;
      });
      var h = '<section class="quickbar" aria-labelledby="quick-links-title">' +
        /* 本栏以站外快捷入口为主，标题统一叫「便捷工具」。 */
        '<h2 class="label-tab quickbar__title" id="quick-links-title">便捷工具</h2>' +
        '<div class="quickbar__list px-frame">';
      list.forEach(function (q) {
        /* 统计标识跟显示名解耦：改名不会把历史点击切成两段。后台新增入口没填 track 时，
           从网址主机名生成稳定兜底，不把中文或整条 URL 塞进 data-track。 */
        var track = String(q.track || '').toLowerCase();
        if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(track)) {
          var host = String(q.url || '').replace(/^https?:\/\//i, '').split('/')[0]
            .replace(/^www\./i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          track = 'quick/' + (host || 'entry');
        }
        h += '<a class="qlink sel" href="' + esc(q.url) + '" target="_blank" rel="noopener" data-track="' + esc(track) + '">' +
          '<span class="qlink__ico orb--' + esc(q.orb || 'teal') + '" aria-hidden="true">' + esc(firstChar(q.name)) + '</span>' +
          '<span class="qlink__text"><span class="qlink__name">' + esc(q.name) + '</span>' +
          (q.desc ? '<span class="qlink__desc">' + esc(q.desc) + '</span>' : '') + '</span></a>';
      });
      return h + '</div></section>';
    }

    function iconBlock(site, cat, root, opts) {
      var icoCls = 'site-card__ico ' + iconClasses(site);
      var ch = esc(firstChar(site.displayName || site.name));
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
      /* 2026-11-05 第二轮第 13 条：每张卡后面那个蓝色 ↗ 全部删掉——
         点它和点整张卡都是跳外站，没有单独作用，留着只让卡片显得乱，手机上更挤。
         第 7 条：资源站标签改成「第三方资源 · 与本站无关」，放卡片右上角。
         第 16 条：火热 / 推荐 / 英文 / 第三方，顺序按 火热 → 推荐 → 英文 → 第三方。
         2026-11-27：手机两列卡恢复紧凑徽标，data-short 只给窄屏短文案；
         完整文案仍在桌面和 aria-label / title 里，不靠图标猜含义。 */
      var T = site.tags || [];
      var primary = [];
      if (site.owner_pick) {
        primary.push('<span class="px-badge px-badge--third site-card__badge" data-short="第三方" aria-label="第三方资源站" title="第三方资源站">' +
          '<span class="site-card__badge-txt">第三方资源站</span></span>');
      } else if (T.indexOf('hot') > -1) {
        primary.push('<span class="px-badge px-badge--hot site-card__badge" data-short="热" aria-label="火热" title="火热">' +
          '<span class="site-card__badge-txt">火热</span></span>');
      } else if (T.indexOf('sponsor') > -1) {
        primary.push('<span class="px-badge px-badge--promo site-card__badge" data-short="广" aria-label="推广" title="推广">' +
          '<span class="site-card__badge-txt">推广</span></span>');
      } else if (T.indexOf('free') > -1) {
        primary.push('<span class="px-badge px-badge--new site-card__badge" data-short="免费" aria-label="免费" title="免费">' +
          '<span class="site-card__badge-txt">免费</span></span>');
      } else if (site.pin) {
        primary.push('<span class="px-badge px-badge--pick site-card__badge" data-short="荐" aria-label="推荐" title="推荐">' +
          '<span class="site-card__badge-txt">推荐</span></span>');
      }
      var added = dayNum(site.added), now = dayNum(today());
      if (isFinite(added) && added <= now && now - added < 14) {
        primary.push('<span class="px-badge px-badge--new site-card__badge" data-short="新" aria-label="最近新收" title="最近新收">' +
          '<span class="site-card__badge-txt">新</span></span>');
      }
      if (site.risk) {
        primary.push('<span class="px-badge px-badge--warn site-card__badge" data-short="提示" aria-label="提示：' + esc(site.risk) + '" title="提示：' + esc(site.risk) + '">' +
          '<span class="site-card__badge-txt">提示</span></span>');
      }
      /* 主标记最多两个：火热 / 推广 / 免费 / 推荐 / 新 / 提示，避免卡片标签继续堆叠。 */
      items = primary.slice(0, 2);
      /* v1.3 第九节：语言和可访问性各挂一个小徽标，是「这站怎么用」的提示，
         和上面「这站是什么」的徽标并存，不互相替代。zh-partial / unknown 不出徽标，
         unknown 只参与排序。2026-11-27 补西语，pokesurvivor 官网不再误标英文。 */
      var langTxt = site.lang === 'ja' ? '日文' : (site.lang === 'es' ? '西语' : (site.lang === 'en' ? '英文' : ''));
      if (langTxt) {
        var langShort = site.lang === 'ja' ? '日' : (site.lang === 'es' ? '西' : '英');
        items.push('<span class="px-badge px-badge--lang site-card__badge" data-short="' + langShort + '" aria-label="' + langTxt + '网站" title="' + langTxt + '网站">' +
          '<span class="site-card__badge-txt" aria-hidden="true">' + langTxt + '</span></span>');
      }
      if (site.access === 'proxy') {
        items.push('<span class="px-badge px-badge--proxy site-card__badge" data-short="需加速" aria-label="国内访问可能需要加速" title="国内访问可能需要加速">' +
          '<span class="site-card__badge-txt" aria-hidden="true">需加速</span></span>');
      }
      /* 2026-11-15（V2 第 1 档 / 清单第 2 条）：核验月份只留在后台数据里，
         用户可见页面不再挂「N 月核验」角标。字段保留（后台还要用），这里不输出。 */
      return '<span class="site-card__badges">' + items.join('') + '</span>';
    }

    /* opts.noBadge 仅用于明确不想显示任何标签的紧凑入口。
       第三方卡面保留中性短标，完整免责说明放在组级，避免每站重复长句。 */
    function siteCard(site, cat, root, opts) {
      var isRes = !!site.owner_pick;
      var label = site.displayName || site.name;
      var sponsored = (site.tags || []).indexOf('sponsor') > -1;
      /* 2026-11-03（v1.3 决策 3）：第三方资源站一律 nofollow + external，
         并挂 is-owner-pick，自检和样式都靠这个类定位。 */
      var rel = isRes ? 'nofollow noopener external'
        : (sponsored ? 'sponsored nofollow noopener' : 'noopener');
      var extra = sponsored ? ' data-promo="1"' : '';
      /* v1.3 第八节：最近访问靠这两个属性记下点了哪个站，名额和名字都在 HTML 里，
         不必再为 JS 单独发一份数据。 */
      extra += ' data-sid="' + esc(site.id) + '" data-name="' + esc(label) + '"';
      /* 2026-11-03：分类页可以按子分类筛选，卡片带上归属，JS 只做显隐，不发第二次请求 */
      if (site.sub) extra += ' data-sub="' + esc(site.sub) + '"';
      var track = ' data-track="' + esc(site.cat) + '/' + esc(site.id) + '"';
      /* 2026-11-15 V2 视觉：推荐卡常态淡黄高亮。预览图靠 JS 找 .px-badge--pick
         给卡片加类，落地改成生成时直接挂 is-pick，关 JS 也生效。
         判定顺序与 badge() 一致：第三方 > 火热 > 推荐 > 推广。 */
      var isPick = !isRes && !sponsored && (site.tags || []).indexOf('hot') < 0 && !!site.pin;
      /* P3-2：语义类只增不替，.sel 原样保留 */
      var cls = 'site-card sel is-external' + (sponsored ? ' site-card--promo' : '') +
        (isRes ? ' is-owner-pick' : '') + (isPick ? ' is-pick' : '');
      /* 打 data-editor-pick；核验日期已挪到右上角角标（见 badge()），描述里不再拼 */
      if (isRes) extra += ' data-editor-pick="true"';
      /* title：名字放不下时会省略号，悬停能看全，读屏也能读到完整名字 */
      var tip = esc(site.name) + (site.displayName ? '（' + esc(label) + '）' : '') + ' — ' + esc(site.seo || site.desc);
      return '<a class="' + cls + '" href="' + esc(site.url) + '" target="_blank" rel="' + rel + '" title="' + tip + '"' + extra + track + '>' +
        iconBlock(site, cat, root) +
        '<span class="site-card__name">' + esc(label) + '</span>' +
        ((opts && opts.noBadge) ? '<span class="site-card__badges"></span>' : badge(site)) +
        '<span class="site-card__desc">' + esc(site.desc) + '</span></a>';
    }

    /* 2026-12-01：二级组头上的「延伸页」（宝可梦专区 / 模拟器总表）不再做成标题行里的小链接，
       改成一张正经站点卡塞进该组网格——站长说小链接「总是放在莫名其妙的位置」。
       卡片沿用站点卡尺寸，靠左侧色带 +「站内」徽标跟外链站点区分；href 仍是站内页。 */
    function hubCard(link, root, sub) {
      var href = root + String(link.href || '').replace(/^\/+/, '') + '/';
      var label = link.label || '专题';
      var iconName = link.icon ? 'pi-' + String(link.icon).replace(/^pi-/, '') : '';
      var ico = iconName
        ? '<span class="site-card__ico" aria-hidden="true"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#' + esc(iconName) + '"/></svg></span>'
        : '<span class="site-card__ico sh-2 tone-1" aria-hidden="true"><b>' + esc(firstChar(label)) + '</b></span>';
      return '<a class="site-card site-card--hub sel" href="' + esc(href) + '"' +
        (sub ? ' data-sub="' + esc(sub) + '"' : '') +
        ' data-track="hub/' + esc(link.href || '') + '">' +
        ico +
        '<span class="site-card__name">' + esc(label) + '</span>' +
        '<span class="site-card__badges"><span class="px-badge px-badge--lang site-card__badge" data-short="站内" aria-label="本站页面" title="本站页面">' +
          '<span class="site-card__badge-txt">站内</span></span></span>' +
        '<span class="site-card__desc">' + esc(link.desc || '') + '</span></a>';
    }

    /* 2026-11-03（v1.3 第九节）：组内排序。
       中文且国内可直连的排最前，其次是可访问性还没实测的，再次是英文站，需加速的垫底。
       中文站不足的组也自然按这个序，不会出现「英文站打头」。
       第三方资源站（owner_pick）优先级最高——永远最后，不能被语言排序顶上来。 */
    function accessRank(s) {
      if (s.access === 'proxy') return 3;
      if (s.lang === 'en' || s.lang === 'ja' || s.lang === 'es') return 2;
      if (s.access === 'unknown') return 1;
      return 0;
    }
    /* 2026-11-05：subs 里除了字符串，还可以写 { name, links:[站点id…] }——
       「社区」这种「链过去、不重复计数」的分组用得上：它自己没有站点，
       只放几个指向别类目的入口。 */
    function subNames(subs) {
      return (subs || []).map(function (x) {
        return typeof x === 'string' ? x : ((x && x.name) || '');
      }).filter(Boolean);
    }
    function subDef(subs, name) {
      return (subs || []).filter(function (x) {
        return (typeof x === 'string' ? x : (x && x.name)) === name;
      })[0];
    }
    function byGroupOrder(subs) {
      var names = subNames(subs);
      return function (a, b) {
        var pa = a.owner_pick ? 1 : 0, pb = b.owner_pick ? 1 : 0;
        if (pa !== pb) return pa - pb;
        /* 有子分组的类目先按分组顺序排，保证 sub-head 不会散落在中间 */
        var sa = a.sub ? names.indexOf(a.sub) : -1, sb = b.sub ? names.indexOf(b.sub) : -1;
        if (sa !== sb) return sa - sb;
        /* 2026-12-10：个别站在组内置底（不按语言/顺序插队），只影响自己 */
        var ga = a.groupLast ? 1 : 0, gb = b.groupLast ? 1 : 0;
        if (ga !== gb) return ga - gb;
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
      var names = subNames(subs);
      list = list.slice().sort(byGroupOrder(subs));
      if (!names.length) return list.map(function (s) { return siteCard(s, cat, root); }).join('\n');
      /* 2026-11-05 第二轮第 11 条：B站那两个只是站内搜索页，不算真站点，
         永远排在各自二级的最后。*/
      function isBili(s) { return (s.tags || []).indexOf('bilibili') > -1; }
      list = list.slice().sort(function (a, b) {
        var x = isBili(a) ? 1 : 0, y = isBili(b) ? 1 : 0;
        return x - y;
      });
      var bySub = {};
      list.forEach(function (s) { var k = s.sub || ''; (bySub[k] = bySub[k] || []).push(s); });
      var out = [], seen = {};
      names.forEach(function (k) {
        var arr = bySub[k] || [];
        var def = subDef(subs, k);
        var links = (def && typeof def === 'object' && Array.isArray(def.links)) ? def.links : null;
        /* 空组不渲染（「游戏素材」「游戏直播」这类未来空组）；只有链接的组照常出标题 */
        if (!arr.length && !links) return;
        var isThird = k === MORE_SUB || (def && typeof def === 'object' && def.thirdParty === true);
        var note = isThird ? '<span class="sub-head__note ui">第三方站点，与本站无关</span>' : '';
        /* 2026-11-05（MUSE 执行文件 3.5）：二级分组可以带一个「延伸页」入口，
           比如「工具」带「掌机模拟器总表」。写在 categories.json 的 subs 里。
           2026-12-01：入口从标题行小链接改成组内专题卡（见 hubCard）。 */
        var subLink = (def && typeof def === 'object' && def.link) ? def.link : null;
        /* 在线玩 / 云端玩：不新开分类，链回本组已有的站。 */
        var playId = '';
        var playLabel = '';
        if (cat && cat.id === 'games' && k === '网页小游戏') { playId = 'sub-webgames'; playLabel = '在线玩'; }
        if (cat && cat.id === 'games' && k === '云玩与辅助') { playId = 'sub-cloud'; playLabel = '云端玩'; }
        var play = playId ? '<a class="sub-head__link ui" href="#' + playId + '">' + playLabel + '</a>' : '';
        /* 2026-11-15（V2 第 2 档）：条数后面不再对用户解释筛选口径。 */
        var subCount = arr.length || links.length;
        var subExtra = '';
        var subIntro = (def && typeof def === 'object' && def.intro) ? '<span class="sub-intro">' + esc(def.intro) + '</span>' : '';
        var head_ = '<h3 class="sub-head"' + (playId ? ' id="' + playId + '"' : '') + ' data-sub="' + esc(k) + '"><span class="sub-head__name">' + esc(k) + '</span>' + note + subIntro +
          play +
          '<span class="sub-head__count">' + subCount + ' 个' + subExtra + '</span></h3>';
        var cards = arr.map(function (s) {
          return siteCard(s, cat, root);
        });
        /* 延伸页排在本组第一张，和站点卡同尺寸（不再挂标题行） */
        if (subLink) cards.unshift(hubCard(subLink, root, k));
        out.push('<section class="sub-group' + (isThird ? ' sub-group--third' : '') +
          '" data-sub-group="' + esc(k) + '">' + head_);
        if (links) {
          out.push('<div class="sub-links">' + links.map(function (id) {
            var s = siteById[id];
            if (!s) return '';
            var cn = catById[s.cat] ? catById[s.cat].name : '';
            return '<a class="sub-link px-frame sel" href="' + root + 'c/' + esc(s.cat) + '/">' +
              esc(s.name) + '<span class="ui sub-link__cat">' + esc(cn) + '</span></a>';
          }).filter(Boolean).join('') + '</div>');
        }
        var previewLimit = def && typeof def === 'object' && def.preview ? def.preview : SUB_PREVIEW;
        var previewLabel = def && typeof def === 'object' && def.previewLabel ? def.previewLabel : '';
        out.push(subGridHtml(cards, previewLimit, previewLabel));
        out.push('</section>');
        seen[k] = true;
      });
      /* 站点里出现了 subs 没列的 sub，兜底追加，免得站点凭空消失 */
      Object.keys(bySub).forEach(function (k) {
        if (seen[k] || !bySub[k].length) return;
        out.push('<section class="sub-group" data-sub-group="' + esc(k) + '">' +
          '<h3 class="sub-head" data-sub="' + esc(k) + '"><span class="sub-head__name">' + esc(k) + '</span>' +
          '<span class="sub-head__count">' + bySub[k].length + ' 个</span></h3>' +
          subGridHtml(bySub[k].map(function (s) { return siteCard(s, cat, root); })) + '</section>');
      });
      return out.join('\n');
    }

    /* 2026-11-12（P0-7）：每组先露 12 个，第 13 个起收进 <details>。
       为什么用 details 而不是按钮 + JS：全站红线是「关 JS 也要能看到全部链接」，
       details 是原生折叠，禁脚本也能点开。展开后按钮沉到组底（CSS column-reverse）。
       12 个在分类页主栏（最大 4 列）下正好三整行，不剩半行豁口。 */
    var SUB_PREVIEW = 16;
    function subGridHtml(cards, previewLimit, previewLabel) {
      if (!cards.length) return '';
      previewLimit = Math.max(1, Number(previewLimit) || SUB_PREVIEW);
      var first = cards.slice(0, previewLimit);
      var rest = cards.slice(previewLimit);
      var h = '<div class="site-grid site-grid--wide">' + first.join('\n') + '</div>';
      if (!rest.length) return h;
      var openText = previewLabel
        ? previewLabel + '（' + rest.length + ' 个）'
        : '展开全部 ' + cards.length + ' 个';
      return h + '<details class="sub-more">' +
        '<summary class="sub-more__btn">' +
        '<span class="sub-more__open">' + esc(openText) + '</span>' +
        '<span class="sub-more__close">收起</span>' +
        '</summary>' +
        '<div class="site-grid site-grid--wide sub-more__grid">' + rest.join('\n') + '</div>' +
        '</details>';
    }

    /* 首页组内排序（修正文件第 15 / 16 条）：
       homeLead 里的站按名单置顶（游民星空打头、小黑盒打头都是这条），
       homeLast 里的站垫底（4399 那一批、SteamDB 这种），其余按 order。
       首页不再按二级分组，所以不走 byGroupOrder（那个是先把 sub 排成块）。 */
    function homeOrder(c) {
      var lead = c.homeLead || [], last = c.homeLast || [];
      function pos(arr, id) { return arr.indexOf(id); }
      return function (a, b) {
        var la = pos(lead, a.id), lb = pos(lead, b.id);
        if (la !== lb) {
          if (la < 0) return 1;
          if (lb < 0) return -1;
          return la - lb;
        }
        var ea = pos(last, a.id), eb = pos(last, b.id);
        var ha = ea > -1, hb = eb > -1;
        if (ha !== hb) return ha ? 1 : -1;
        if (ha && hb) return ea - eb;
        /* 第三轮第 9 条：B站那两个只是站内搜索页，永远排在本组最后 */
        var ba = (a.tags || []).indexOf('bilibili') > -1 ? 1 : 0;
        var bb = (b.tags || []).indexOf('bilibili') > -1 ? 1 : 0;
        if (ba !== bb) return ba - bb;
        var oa = a.order || 0, ob = b.order || 0;
        if (oa !== ob) return oa - ob;
        return String(a.id).localeCompare(String(b.id));
      };
    }

    /* 首页组内的二级导航：数字写成「本页 / 全类」。
       首页每个二级最多预览 4 张，点 chip 只筛当前页；分母是分类页的完整数量。
       附录（noFilter）不出按钮，也不计入「可筛选」分母。 */
    function homeSubChips(c, all, root, homeList) {
      var subs = c.subs || [];
      if (!subs.length) return '';
      var counts = {}, hidden = 0;
      all.forEach(function (s) {
        var d = subDef(subs, s.sub || '');
        if (d && d.noFilter) { hidden++; return; }
        var k = s.sub || '';
        counts[k] = (counts[k] || 0) + 1;
      });
      /* 首页 chip 只列真正露出了卡的二级，避免点出空组。 */
      var homeCounts = {};
      (homeList || []).forEach(function (s) {
        var d = subDef(subs, s.sub || '');
        if (d && d.noFilter) return;
        var k = s.sub || '';
        homeCounts[k] = (homeCounts[k] || 0) + 1;
      });
      var used = subNames(subs).filter(function (k) {
        var d = subDef(subs, k);
        return !(d && d.noFilter) && counts[k] && homeCounts[k];
      });
      if (used.length < 2) return '';
      var chipLabel = hidden ? '可筛选' : '全部';
      var pageTotal = used.reduce(function (n, k) { return n + homeCounts[k]; }, 0);
      var fullTotal = used.reduce(function (n, k) { return n + counts[k]; }, 0);
      function countSpan(page, full) {
        return '<span class="ui"><b>' + page + '</b><span class="sub-count__all"> / ' + full + '</span></span>';
      }
      var h = '<nav class="filter-row cat-subs cat-subs--group" data-sub-group="' + esc(c.id) +
        '" aria-label="' + esc(c.name) + '的子类筛选">' +
        '<span class="sub-count-key" aria-hidden="true">本页 / 全类</span>' +
        '<button class="chip chip--teal" type="button" data-sub-filter="" aria-pressed="true">' + chipLabel +
        countSpan(pageTotal, fullTotal) + '<span class="sr-only">，本页 ' + pageTotal + ' 个，全类 ' + fullTotal + ' 个</span></button>';
      used.forEach(function (k) {
        h += '<button class="chip chip--yellow" type="button" data-sub-filter="' + esc(k) + '" aria-pressed="false">' +
          esc(k) + countSpan(homeCounts[k], counts[k]) + '<span class="sr-only">，本页 ' + homeCounts[k] + ' 个，全类 ' + counts[k] + ' 个</span></button>';
      });
      return h + '</nav>';
    }

    /* 2026-11-21（站长第 3 条反馈）：首页每个二级都露 8 条。
       旧口径是「只渲染 home:true」，结果 4 个二级在首页 0 张卡
       （游戏辅助 / 云端游戏 / 模拟器与游戏合集 / 硬件游戏工具），
       游戏攻略站和附录只露 1 张 —— 站长看着像「这个类目是空的」。
       2026-11-21 晚（站长第二轮）：8 条铺开太满。首页 134 张
       （单机游戏一组 6 个二级 × 8 条 = 43 张，整页 8 行 × 5 列铺到底），
       站长原话「首页链接显示的太多了」，选「每二级 4 条」。
       与手机端 (max-width:640px) 的折叠口径一致（site.js 的 clip 阈值也是 4）。
       现在的口径：
         每个二级先收 home:true 的（按 homeOrder）；不足 4 条再按 order 往上补，
         够 4 条就停；超过 4 条的也只露前 4 条（不再「一条不砍」）。
       第三方资源总共只有 3 站 —— 物理上凑不到 4，有几条露几条。
       顺序仍然整组按 homeOrder 摊平，不按二级分块（保持 2026-11-05 第 10 条的样子）。 */
    var HOME_PER_SUB = 4;
    function homeList8(c, all) {
      var subs = c.subs || [];
      var names = subNames(subs);
      /* 兜底：站点用了 subs 里没声明的二级时也给它 HOME_PER_SUB 条，
         否则那些站永远上不了首页（分类页的 sitesGridHtml 同样有兜底分组）。 */
      var extra = [];
      all.forEach(function (s) {
        var k = s.sub || '';
        if (names.indexOf(k) < 0 && extra.indexOf(k) < 0) extra.push(k);
      });
      var keys = names.concat(extra);
      var cmp = homeOrder(c);
      var subCmp = byGroupOrder(subs);
      var leadCmp = homeOrder(c);
      function retroCmp(a, b) {
        var sa = names.indexOf(a.sub || ''), sb = names.indexOf(b.sub || '');
        return sa - sb || leadCmp(a, b) || subCmp(a, b);
      }
      var picked = {}, list = [];
      keys.forEach(function (k) {
        var def = subDef(subs, k);
        /* 首页每二级卡数由 homeLimit 决定，不设就用 HOME_PER_SUB(4)。
           掌机复古的工具/厂商设 homeLimit:2，首页少露几张；分类页与搜索仍完整。 */
        var lim = (def && def.homeLimit) || HOME_PER_SUB;
        /* noHome：站长明确不让上首页推荐卡（只进分类页与搜索）；不参与 home 补位 */
        var group = all.filter(function (s) { return (s.sub || '') === k && !s.noHome; });
        if (!group.length) return;
        var take;
        if (c.id === 'retro') {
          /* 掌机复古首页四格跟分类页同一套顺序：中文在前，英文在后；第三方按正常排序露出。 */
          take = group.slice().sort(retroCmp).slice(0, lim);
        } else {
          var home = group.filter(function (s) { return s.home; }).sort(cmp);
          take = home.slice(0, lim);
          if (take.length < lim) {
            var rest = group.filter(function (s) { return !s.home; }).sort(subCmp);
            take = take.concat(rest.slice(0, lim - take.length));
          }
        }
        take.forEach(function (s) {
          if (picked[s.id]) return;
          picked[s.id] = 1;
          list.push(s);
        });
      });
      /* 没有配 subs 的类目（现在四个类目都配了）保持老逻辑，不让人为漏配变空页 */
      if (!keys.length) {
        list = all.filter(function (s) { return s.home && !s.noHome; });
        if (!list.length) list = all.filter(function (s) { return !s.noHome; });
      }
      if (c.id === 'retro') return list.sort(retroCmp);
      return list.sort(cmp);
    }

    /* 2026-12-31：日常休闲条目的稳定 id（用于最近新收 data-sid 与最近访问白名单）。
       取域名去掉 www 后再把非字母数字压成连字符，比如 video.yaodaojiao.com → leisure-film-video-yaodaojiao-com。 */
    function leisureId(key, it) {
      var host = '';
      try { host = new URL(it.url).hostname; } catch (e) {}
      host = host.replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      return 'leisure-' + key + '-' + (host || 'site');
    }
    function leisureAdded() {
      var out = [];
      ['film', 'music'].forEach(function (key) {
        ((C.leisure || {})[key] || []).forEach(function (it) {
          if (!it || !it.url || !it.added) return;
          out.push({
            id: leisureId(key, it), name: it.name, displayName: it.name,
            desc: it.desc || '', url: it.url, cat: 'leisure', added: it.added
          });
        });
      });
      return out;
    }

    function newSitesHtml(root) {
      /* 2026-12-15（站长）：原来是「本周一至今」，周一凌晨整栏清空，周二常常一条都没有。
         改成最近 7 天滚动，天天都有参考价值，也不会每周一归零。 */
      /* 2026-12-31：休闲区填了 added 的条目也一起进最近新收（妖道角即当天新增）。 */
      var list = recentSites(V.sites.concat(leisureAdded()), 7, false).slice(0, 8);
      if (!list.length) return '';
      return '<section class="new-sites" data-cat="new-sites" aria-labelledby="new-sites-title">' +
        '<h2 class="new-sites__label" id="new-sites-title">最近新收</h2>' +
        '<nav class="new-sites__row" aria-label="最近 7 天收录的站点">' + list.map(function (s) {
          var label = s.displayName || s.name;
          var added = dayNum(s.added), now = dayNum(today());
          var isNew = isFinite(added) && added <= now && now - added < 14;
          return '<a class="new-sites__item" href="' + esc(s.url) + '" target="_blank" rel="noopener" data-track="' + esc(s.cat + '/' + s.id) + '" data-sid="' + esc(s.id) + '" data-name="' + esc(label) + '" title="' + esc(s.name + ' — ' + s.desc) + '">' +
            '<span class="new-sites__ico" aria-hidden="true">' + esc(firstChar(label)) + '</span>' +
            '<span>' + esc(label) + '</span>' +
            (isNew ? '<span class="new-sites__new" aria-label="最近新收">新</span>' : '') + '</a>';
        }).join('') + '</nav></section>';
    }

    /* 首页分组：按二级凑够 8 条（见上面的 homeList8）。
       2026-11-05（修正文件第 2 / 10 / 12 / 15 / 16 条）：
       - 组头不再折叠，点标题直接进分类页；「查看全部」从右上角挪到组末并放大
       - 组内不再插二级小标题，按 homeLead → order → homeLast 摊成一片，
         二级交给组头下面那排按钮
       - 计数只写「共 N 个」（第三轮第 6 条） */
    function siteSections(root) {
      var outHtml = [];
      cats.forEach(function (c) {
        var all = V.sites.filter(function (s) { return s.cat === c.id; });
        if (!all.length) return;
        var list = homeList8(c, all);
        /* 第 12 条：每组下面都要有「看全部」。整组都摆上首页时这个按钮看着多余，
           但保持「每组位置一致」比省一个按钮重要——站长找不到入口才是真问题。 */
        var more = true;
        var h = '<section class="site-group" data-cat="' + esc(c.id) + '">';
        h += '<a class="group-head" id="g-' + esc(c.id) + '" href="' + root + 'c/' + esc(c.id) + '/">';
        h += '<span class="px-orb px-orb--sm orb--' + esc(c.orb) + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon) + '"/></svg></span>';
        h += '<span class="group-head__name">' + esc(c.name) + '</span>';
        h += '<span class="group-head__count">' +
          '首页精选 ' + list.length + ' / 全类 ' + all.length +
          '</span>';
        h += '</a>';
        /* 2026-12-01（站长）：每组垫在筛选按钮上的「实用入口」小链接行整行撤掉——
           组头、实用入口、二级按钮三层小字堆在网格上方，点开即玩那组只有一条宝可梦，
           孤零零挂在按钮上面更显乱。宝可梦改挂顶栏；掌机数据库 / 装机向导在侧栏
           「站内工具」，模拟器总表在分类页「工具」子组头和 /start/，情报在文章分区。
           categories.json 的 homeTools 数据保留（后台还在编辑），这里只是不再渲染。 */
        h += homeSubChips(c, all, root, list);
        h += '<div class="site-grid" data-sub-scope="' + esc(c.id) + '">';
        h += list.map(function (s) { return siteCard(s, c, root); }).join('\n');
        h += '</div>';
        if (more) {
          h += '<a class="group-more px-btn px-frame sel" href="' + root + 'c/' + esc(c.id) + '/">' +
            '查看全部 ' + all.length + ' 个 · ' + esc(c.name) + ' ›</a>';
        }
        outHtml.push(h + '</section>');
      });
      return outHtml.join('\n');
    }

    /* 2026-11-05：整套「四格排头」代码（chipSite / catCount / chipAnchors /
       catCardHtml / catChipsHtml / catCardsHtml）已删除。
       原因：catCardsHtml 全项目没有任何地方调用，catChipsHtml 也没人用——
       首页 2026-11-04 改完之后再没渲染过这些格子，后台却还在编辑它们，
       站长改了没反应，才说「后台和新版网站对不上」。排头字段（chips）保留在
       sites.json 里不碍事，只是不再读。 */

    /* 2026-11-03：分类页顶部的子分类切换（参照 toolsdar 那种点 chip 换列表的做法）。
       只有这一类真的分了 ≥2 个子分组才出这一排，没分组的类目不留空行。
       计数直接数站点，站长加站后不用再手改。
       2026-11-03（5.15）：同一个函数也给首页的每个分组用，靠 data-sub-group /
       data-sub-scope 这对属性划分作用域，分类页和首页共用一套 JS。 */
    function catSubFilterHtml(cat, list, extraCls) {
      var subs = cat.subs || [];
      var names = subNames(subs);
      if (!names.length) return '';
      var counts = {};
      list.forEach(function (s) { var k = s.sub || ''; counts[k] = (counts[k] || 0) + 1; });
      var used = names.filter(function (k) {
        /* 第 3 条：附录（系统与刷机）不做筛选标签，它自己是一块 */
        var d = subDef(subs, k);
        return counts[k] && !(d && d.noFilter);
      });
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
      /* 2026-11-05：首页那排 6 个胶囊整排撤掉（跟顶栏页签重复），
         新手入口挪到这里和顶栏——手机上打开「分类」抽屉也能看到。 */
      var startItem = '<a class="sheet__item sel" href="' + root + 'start/">' +
        '<span class="px-orb px-orb--sm orb--mint" aria-hidden="true"><b>新</b></span>' +
        '新手入口</a>';
      var catItems = V.categories.filter(function (c) {
        return V.sites.some(function (s) { return s.cat === c.id; });
      }).map(function (c) {
        return '<a class="sheet__item sel" href="' + root + 'c/' + esc(c.id) + '/">' +
          '<span class="px-orb px-orb--sm orb--' + esc(c.orb) + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon) + '"/></svg></span>' +
          esc(c.name) + '</a>';
      }).join('');
      /* 2026-12-31：手机底栏「分类」抽屉补「日常休闲」——顶栏页签在手机端不显示，
         之前抽屉只有 5 个分类和全部工具，休闲区在手机上找不到入口。 */
      var leisureN = ((C.leisure || {}).film || []).length + ((C.leisure || {}).music || []).length;
      if (leisureN) {
        var leisureHref = (root ? root + 'index.html' : '') + '#g-leisure';
        catItems += '<a class="sheet__item sel" href="' + esc(leisureHref) + '">' +
          '<span class="px-orb px-orb--sm orb--grape"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-cup"/></svg></span>' +
          '日常休闲</a>';
      }
      return startItem + catItems;
    }

    function postCard(p, root, opts) {
      var cover = root + 'assets/' + (p.cover ? 'posts-images/' + p.cover.replace(/^images\//, '') : 'img/covers/' + p.cat + '.png');
      var h = '<a class="post-card px-frame sel" href="' + root + 'blog/' + esc(p.slug) + '">';
      h += '<img class="post-card__thumb" src="' + esc(cover) + '" alt="' + esc(p.title) + '" width="1200" height="675" loading="lazy" decoding="async">';
      h += '<span class="post-card__body">';
      h += '<span class="post-card__date ui">' + esc(p.date || '') + ' · ' + esc(p.catName) + '</span>';
      h += '<span class="post-card__title">' + esc(p.title) + '</span>';
      if (!(opts && opts.noSummary)) h += '<span class="post-card__summary">' + esc(p.summary || '') + '</span>';
      h += '</span></a>';
      return h;
    }

    /* 2026-11-22（存档槽）：存档编号 = 列表倒数第几篇（最早一篇是 01，往后加 1）；
       游玩时间 = 阅读时长（分钟）。文章列表、分类 / 标签页、文章页都从这里取，保证同一个数。
       注意：补发一篇日期更早的旧文，排在它后面的编号会整体后移一位。 */
    var SLOT_MAP = null;
    function slotInfo(p) {
      if (!SLOT_MAP) {
        SLOT_MAP = {};
        var n = posts.length;
        posts.forEach(function (q, i) {
          var no = n - i;
          SLOT_MAP[q.slug] = { no: (no < 10 ? '0' : '') + no, mins: readingMinutes(q.md) };
        });
      }
      return SLOT_MAP[p.slug] || { no: '--', mins: readingMinutes(p.md) };
    }
    function saveSlot(p, root, opts) {
      opts = opts || {};
      var info = slotInfo(p);
      var cv = coverOf(p);
      var src = /^https?:\/\//i.test(cv) ? cv : root + cv;
      /* 整张槽是 <a>，里面的标签只能写成文字，不能再套链接 */
      var tags = (p.tags || []).slice(0, 3).map(function (t) { return '#' + esc(t.name); }).join(' ');
      return '<a class="slot px-frame sel' + (opts.first ? ' is-first' : '') + '" href="' + root + 'blog/' + esc(p.slug) + '/"' +
        ' data-post-cat="' + esc(p.cat) + '">' +
        (opts.isNew ? '<span class="slot__new ui">NEW</span>' : '') +
        '<span class="slot__no ui"><small>存档</small><b>' + info.no + '</b></span>' +
        '<img class="slot__img" src="' + esc(src) + '" alt="" width="1200" height="675" loading="lazy" decoding="async">' +
        '<span class="slot__main">' +
        '<span class="slot__chap ui"><span class="slot__cat">' + esc(p.catName) + '</span>' +
        (opts.flag ? '<span class="slot__flag">' + esc(opts.flag) + '</span>' : '') +
        (tags ? '<span class="slot__tags">' + tags + '</span>' : '') + '</span>' +
        '<span class="slot__name">' + esc(p.title) + '</span>' +
        (p.summary ? '<span class="slot__sum">' + esc(p.summary) + '</span>' : '') +
        '</span>' +
        '<span class="slot__stat ui"><span class="slot__date">' + esc(p.date || '') + '</span>' +
        '<span class="slot__time">游玩时间 <em>' + info.mins + ' 分</em></span>' +
        '<span class="slot__go">读档 ▶</span></span>' +
        '</a>';
    }

    function sidePost(p, root) {
      var cover = root + 'assets/' + (p.cover ? 'posts-images/' + p.cover.replace(/^images\//, '') : 'img/covers/' + p.cat + '.png');
      return '<a class="side-post px-frame sel" href="' + root + 'blog/' + esc(p.slug) + '/">' +
        '<span class="side-post__thumb"><img class="side-post__img" src="' + esc(cover) + '" alt="' + esc(p.title) + '" width="48" height="48" loading="lazy" decoding="async"></span>' +
        '<span class="side-post__body"><span class="side-post__title">' + esc(p.title) + '</span>' +
        '<span class="side-post__summary">' + esc(p.summary || '') + '</span>' +
        '<span class="side-post__date">' + esc(p.date || '') + '</span></span></a>';
    }

    /* 2026-12-13：首页侧栏「关注存档点」。
       公众号二维码 + 小红书 + 微博是可点外链；百家号 / 头条号没有主页地址，
       不做「看着像按钮、点了没反应」的假按钮 —— 收成一行说明小字（站长定的 A 方案）。
       措辞纪律：不写「公众号发什么、小红书发什么」——各平台都发同款内容。 */
    function sideFollow(root) {
      root = root || '';
      function row(name, href) {
        var dot = '<span class="follow-row__name"><span class="follow-row__dot" aria-hidden="true"></span>' +
          esc(name) + '</span>';
        return '<a class="follow-row" href="' + esc(href) + '" target="_blank" rel="noopener">' + dot +
          '<span class="follow-row__go" aria-hidden="true">›</span></a>';
      }
      return '<div class="follow">' +
        '<div class="follow-qr">' +
        '<img src="' + root + 'assets/img/follow-qr.png?v=' + VERSION + '" alt="扫码关注公众号" ' +
        'width="120" height="120" loading="lazy" decoding="async">' +
        '<span class="follow-qr__tip">微信扫一扫关注公众号</span>' +
        '</div>' +
        row('小红书', 'https://www.rednote.com/user/profile/6804ce17000000000d00bf67') +
        row('微博', 'https://weibo.com/cundangdian') +
        '<p class="follow-note ui">百家号 / 头条号：老登像素迷</p>' +
        '</div>';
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

    /* 2026-12-03：NS 好价做成系列。六期清单是首页访问主力，但每期之间只有
       通用的「上一篇 / 下一篇」（那是按全部文章排的）。这里给一条系列清单：
       按整理日期列出全部期，当前期标「本期」，旧期直接跳。
       只按标题识别（NS / Switch + 好价 / 史低），不改 content/blog 源文件
       （有人在同时改文章）。标题格式不统一：11-16 是「NS / Switch 2 …」、
       11-27 是「Switch 黑五好价」，所以不能只认「NS 好价：」前缀。 */
    function isNsSeriesPost(q) {
      var t = String(q.title || '');
      return q.cat === 'deals' && /^(?:NS|Switch)/.test(t) && /(?:好价|史低)/.test(t);
    }
    function nsPosts() {
      return posts.filter(isNsSeriesPost);
    }
    function nsSeriesBlock(cur, root) {
      if (!isNsSeriesPost(cur)) return '';
      var list = nsPosts();
      if (list.length < 2) return '';
      var rows = list.map(function (q) {
        var short = String(q.title || '')
          .replace(/^(?:NS\s*好价|Switch\s*黑五好价)\s*[：:]\s*|^NS\s*\/\s*Switch\s*2\s+/, '')
          .replace(/（[^）]*）\s*$/, '')
          .trim();
        var md = String(q.date || '').slice(5);
        if (q.slug === cur.slug) {
          return '<li class="post-series__item post-series__item--now">' +
            '<time class="post-series__date ui" datetime="' + esc(q.date) + '">' + esc(md) + '</time>' +
            '<span class="post-series__title">' + esc(short) + '</span>' +
            '<span class="post-series__now ui">本期</span></li>';
        }
        return '<li class="post-series__item"><a href="' + root + 'blog/' + esc(q.slug) + '/">' +
          '<time class="post-series__date ui" datetime="' + esc(q.date) + '">' + esc(md) + '</time>' +
          '<span class="post-series__title">' + esc(short) + '</span></a></li>';
      });
      return '<section class="cat-rel post-series" aria-labelledby="post-series-h">' +
        '<div class="label-tab" id="post-series-h" role="presentation">NS 好价系列 · 共 ' + list.length + ' 期</div>' +
        '<ol class="post-series__list">' + rows.join('') + '</ol>' +
        '<p class="spec-note">价格有时效：只有最近一期是现价，旧期留作对比。' +
        '<a href="' + root + 'week/ns/?from=series">最新 Switch 史低汇总（长期更新） ›</a> · ' +
        '<a href="' + root + 'blog/c/deals/">全部好价文章 ›</a></p>' +
        '</section>';
    }

    function icpHtml() {
      if (!C.icp) return '<span class="pagefoot__icp">ICP 备案号待填写</span>';
      return '<a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener nofollow">' + esc(C.icp) + '</a>';
    }
    /* 页脚网址（2026-11-12 站长要求）：纯文本，不做 mailto 那种跳转。
       值只从 config.domain 取，取不到就不输出——不硬编码域名。 */
    function siteHostHtml() {
      var d = String(C.domain || '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
      if (!d || /example\.(com|org)/i.test(d)) return '';
      return '<span class="pagefoot__site">' + esc(d) + '</span>';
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

    /* 2026-11-23：公安备案。之前这里默认指向 beian.gov.cn —— 那个域名已经解析不出来，
       号填了也点不开。公安部 2021 年把备案查询统一迁到 beian.mps.gov.cn，
       默认链接改成新站，具体备案号页面由 psbCode 指定（带 ?code= 能直接查出本站）。
       图标换成平台上提供的那张官方 PNG（src/img/psb.png，36×40），不再用自画的 SVG 盾牌。 */
    var PSB_ICON = '<img class="psb-ico" src="{{ROOT}}assets/img/psb.png?v={{VERSION}}" alt="" width="18" height="20" loading="lazy" decoding="async">';
    function psbHtml(root) {
      if (!C.psb) return '';
      var code = C.psbCode || '';
      var link = /^https?:\/\//.test(code) ? code : 'https://beian.mps.gov.cn/';
      var icon = PSB_ICON.replace('{{ROOT}}', root || '').replace('{{VERSION}}', VERSION);
      return '<a class="pagefoot__psb" href="' + esc(link) + '" target="_blank" rel="noopener nofollow noreferrer">' + icon + esc(C.psb) + '</a>';
    }

    /* 页脚的「站长自选」入口已随 /picks/ 一起删除，变量名保留，模板不用改 */
    var PICKS_LINK = '';
    /* 2026-11-05 第二轮第 5 条：页脚邮箱只留纯文字，不做 mailto 跳转，也不写 [at]，
       访客自己复制去发。 */
    var FOOT_MAIL = C.contactEmail
      ? '<span class="pagefoot__mail">联系：' + esc(C.contactEmail) + '</span>'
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

    /* 2026-11-30（优化计划 B1）：首页补 Organization 品牌实体。
       logo 用站点头图 logo-header.png 的完整地址；域名没配就不输出 logo，
       缺数据不填假值。WebSite 里的 SearchAction 本来就有一行，这里不重复。 */
    function orgJsonLd() {
      var home = C.domain ? C.domain + '/' : '';
      var o = {
        '@context': 'https://schema.org', '@type': 'Organization',
        name: C.siteName,
        url: home || undefined
      };
      if (C.domain) o.logo = C.domain + '/assets/img/logo-header.png';
      return '<script type="application/ld+json">' + JSON.stringify(o) + '</script>';
    }

    var allText = [];
    function page(tplName, vars, path, meta) {
      meta = meta || {};
      var root = rootFor(path);
      /* 404 是特殊页：page('404', { ROOT:'/' }) 显式覆盖根路径，避免多级目录触发 404 时
         页脚备案图标 / 手机抽屉 / 搜索入口拼成相对路径。模板变量后合并，这里先算好。 */
      var effRoot = (vars && vars.ROOT != null) ? vars.ROOT : root;
      /* 元数据是字符串拼接的高发区：数据缺字段时很容易把 null / undefined
         一起拼进 description 和 OG。这里在构建期直接报错，避免坏值发布后才被发现。 */
      var metaFields = { title: meta.title, desc: meta.desc, ogTitle: meta.ogTitle };
      Object.keys(metaFields).forEach(function (k) {
        var value = metaFields[k];
        if (value != null && /\b(?:null|undefined)\b/i.test(String(value))) {
          rep.errors.push(path + ' 的 ' + k + ' 含有 null / undefined：' + String(value));
        }
      });
      var v = {
        ROOT: root,
        /* 手机底栏默认回全站搜索；图鉴列表 / 详情页会覆盖成图鉴搜索入口。 */
        DEX_SEARCH_HREF: effRoot + 'index.html#site-search',
        DEFAULT_THEME: C.defaultTheme,
        DEFAULT_PALETTE: C.defaultPalette,
        SITE_NAME: esc(C.siteName),
        /* 2026-11-03（5.16 B2）：站点自己的正式域名，写进 head。
           分享图工具页靠它印页脚网址 —— 本地预览时 canonical 和 location.host
           都是本地地址，印上去等于把 127.0.0.1 发到群里，所以单独给一份权威值。 */
        SITE_DOMAIN: (C.domain && !/example\.(com|org)/i.test(C.domain))
          ? '<meta name="site-domain" content="' + esc(C.domain) + '">' : '',
        TABS: meta.noTabs ? '' : buildTabs(root, meta.cat, meta.home === true),
        ICP: icpHtml(), FOOT_SITE: siteHostHtml(), PSB: psbHtml(effRoot), YEAR: YEAR,
        /* 2026-11-14（清单 11.13 第 22 条）：页脚补静态更新日期。
           取构建当天，不新增 config 字段（validate.js 是白名单式归一化，新字段会悄悄失效）。
           顶部 clockbox 是访客本地实时时钟，两者语义不同，站长 11-14 拍板保留。
           05:40 方案 R：站长反馈手机页脚占屏，改短为「更新于 MM-DD」并挪到版权之后，
           让 pagefoot__meta 保持 2 行（长版会把 © 挤到第 3 行）。 */
        UPDATED: '<span class="pagefoot__updated">更新于 ' + today().slice(5) + '</span>',
        PICKS_LINK: PICKS_LINK.replace(/\{\{ROOT\}\}/g, root),
        FOOT_MAIL: FOOT_MAIL,
        /* 2026-11-14：首页「站点导航」标题和「X 分类 Y 站」描述被站长要求挪到页脚。
           这是全站通用统计，放 page() 全局 v 里，base.html 页脚引用即可全页显示。 */
        SITE_STAT: (function () {
          /* 2026-11-15（站长拍板）：整站链接一起算，收录站点 + 日常休闲 = 238，
             只写总数，不再解释「另算」口径。
             2026-11-20（巡站报告）：原来写「4 个分类」，可顶栏明明有 5 个入口
             （4 个分类 + 日常休闲），访客数来数去对不上。改成「类目」，并把
             日常休闲算进去；一个分类都没配的时候不至于说出「1 个类目」。 */
          var lc = ((C.leisure || {}).film || []).length + ((C.leisure || {}).music || []).length;
          var catAll = cats.length + (lc ? 1 : 0);
          return catAll + ' 个类目 · ' + (V.sites.length + lc) + ' 个站';
        })(),
        /* 2026-11-05：后台新建的自定义页，追加到页脚导航末尾，不然没人找得到 */
        FOOT_EXTRA: customPages.map(function (pg) {
          return '<a href="' + root + pg.slug + '/">' + esc(pg.title) + '</a>';
        }).join(''),
        LEGEND_BADGES: LEGEND_BADGES,
      FRIEND_LINKS: friendLinksHtml(), PROMO_MODAL: PROMO_MODAL,
        /* 2026-11-05 第二轮第 9 条：子页面 logo 旁边给一个看得见的「‹ 返回首页」，
           光靠一张 logo 图访客不知道能点回主页。首页自己不出现。 */
        BACK_HOME: root ? '<a class="backhome px-btn px-frame sel" href="' + root + 'index.html">‹ 返回首页</a>' : '',
        CAT_SHEET: catSheetHtml(effRoot),
        VERSION: VERSION,
        ANALYTICS: meta.noAnalytics ? '' : ANALYTICS,
        EXTRA_HEAD: meta.extraHead || '',
        EXTRA_BODY: meta.extraBody || '',
        BODY_CLASS: meta.bodyClass || '',
        AN_PROVIDER: (meta.noAnalytics ? '' : C.analytics.provider),
        /* 空属性没有意义还会被审计当成脏 HTML，空的就不输出 */
        ATTR_ROOT: root ? ' data-root="' + esc(root) + '"' : '',
        ATTR_ANALYTICS: (meta.noAnalytics || !C.analytics.provider) ? '' : ' data-analytics="' + esc(C.analytics.provider) + '"',
        ATTR_ANALYTICS_EVENT: (meta.noAnalytics || !laOutlinkEvent) ? '' : ' data-la-event="' + esc(laOutlinkEvent) + '"',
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
      /* 2026-11-11：{{TABS}} 和 {{CAT_SHEET}} 在布局模板里，不在 content 里，
         以前不参与扫描 → 分类页的页签图标、手机「分类」抽屉的类目图标全是空的
         （页签是这次新加的，抽屉那个是早就存在的老问题：图标没进雪碧图就画不出来）。
         把这两块拼进扫描范围，缺的符号就会按需补上。 */
      var layoutIcons = (v.TABS || '') + (v.CAT_SHEET || '');
      content.replace(/#pi-([a-z0-9-]+)/g, function (_, n) { used[n] = 1; });
      (content + v.EXTRA_BODY + layoutIcons).replace(/#pi-([a-z0-9-]+)/g, function (_, n) { used[n] = 1; });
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
        /* 2026-11-21（SEO A3）：允许单页覆盖 og:image。
           文章页传自己的封面，其余页面继续用 config.ogImage。 */
        OG_IMAGE: (function () {
          if (!meta.ogImage) return ogImage;
          return /^https?:/.test(meta.ogImage) ? meta.ogImage
            : (C.domain ? C.domain + '/' + String(meta.ogImage).replace(/^\//, '') : meta.ogImage);
        })(),
        OG_TYPE: meta.ogType || 'website',
        OG_URL: esc(canonical || dir)
      }));
      /* A5：样式按模板出「有序子集」，每页只链自己模板那一份（口径见 CSS_SPLIT 大注释）。
         根路径取 v.ROOT —— 404 传 ROOT:'/' 覆盖了 rootFor() 的结果，必须跟着模板同一个值。 */
      var cssNeeds = CSS_SPLIT.needsFor(full);
      if (!TPL_NEEDS[tplName]) TPL_NEEDS[tplName] = {};
      Object.keys(cssNeeds).forEach(function (u) { TPL_NEEDS[tplName][u] = 1; });
      full = full.replace('<!--CSS-CHUNKS-->',
        '<link rel="stylesheet" href="' + (v.ROOT != null ? v.ROOT : root) + 'assets/css/tpl-' + tplName + '.css?v=' + VERSION + '">');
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
    /* 首屏路线按钮：2026-11-05（MUSE 执行文件第 6 节）改成两条主线——
       掌机六步、装机四步，都收在同一个 /start/ 页里。 */
    var ROUTES = [
      { id: 'handheld', t: '我想买掌机', d: '六步：选机到模拟器', href: 'start/#handheld' },
      { id: 'pc', t: '我想装电脑', d: '三步：预算到询价单', href: 'start/#pc' },
      { id: 'deals', t: '我想省钱买正版', d: '史低、周免、会免', href: 'start/#deals' }
      /* 2026-11-22 17:05：第 4 张「新手从这里开始 · 一次看完」链到的就是本页，删掉 */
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
      DEALS_LINKS: linkRow(['steam', 'epic-', 'sonkwo', 'isthereanydeal', 'steamdb-upcoming'])
    }, 'start/index.html', {
      cat: '__none__',
      title: '新手从这里开始 - 玩老游戏、买掌机、省钱买正版 · ' + C.siteName,
      desc: '玩老游戏、买掌机、省钱买正版三条路线：按机种选模拟器、挑开源掌机、查史低和周免，每一步都链到站内已经收录的站点，不用自己再搜一遍。',
      extraHead: crumbJsonLd([{ name: '首页', url: C.domain + '/' }, { name: '新手从这里开始', url: C.domain + '/start/' }])
    });

    /* ============ 首页 ============ */
    /* 2026-11-05 第二轮第 14 条：侧栏从「今日小工具」改叫「站内工具」，
       一张占一行的卡片改成两列小格子，只留图标 + 名字（说明缩成一行小字），
       同一块地方能放 12 到 16 个，以后加工具不用改结构。 */
    var sideTools = '<div class="side-tools side-tools--grid">';
    TOOLS.forEach(function (t) {
      sideTools += '<a class="tool-mini px-frame sel' + (t.standalone ? ' tool-mini--dex' : '') + '" href="' + esc(toolRootHref(t)) + '" title="' + esc(t.desc) + '">' +
        '<span class="px-orb px-orb--sm orb--' + t.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + t.icon + '"/></svg></span>' +
        '<span class="tool-mini__name">' + esc(t.short) + '</span></a>';
    });
    /* 2026-11-15（站长拍板 C4 + 工具行 A）：图鉴正式登记为第 6 个工具，
       侧栏变成 6 格 +「全部工具」= 7 格。两列 grid 里最后那格会落单，
       所以「全部工具」始终输出、由 CSS 通栏收尾；不再按工具数奇偶决定补不补。 */
    sideTools += '<a class="tool-mini px-frame sel tool-mini--more" href="tools/" title="查看全部工具">' +
      '<span class="px-orb px-orb--sm orb--sky"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-bag"/></svg></span>' +
      '<span class="tool-mini__name">全部工具</span></a>';
    sideTools += '</div>';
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
        '<span class="ui side-news__label">硬件观察</span><span class="side-news__title">' + esc(newsPost.title) + '</span></a>';
    }

    /* 首页滚动公告（全站公告横幅）：config.announce 留空就不输出。
       文本重复 16 次凑成一段，再复制一段（两段完全相同）→ 平移 -50% 即可无缝循环。
       重复量足够大，宽屏（≤约 3200px 视口）下一屏也铺得满、不留豁口。
       纯 CSS 动画，关 JS 也能看到文字（data-motion=off 时停在开头）。 */
    var announceBar = '';
    var announceText = (C.announce || '').trim();
    if (announceText) {
      var annItem = '<span class="announce-bar__item">' + esc(announceText) +
        '<span class="announce-bar__sep" aria-hidden="true"></span></span>';
      var annHalf = '';
      for (var annI = 0; annI < 16; annI++) annHalf += annItem;
      announceBar = '<div class="announce-bar" role="region" aria-label="站点公告">' +
        '<span class="announce-bar__tag ui">公告</span>' +
        '<div class="announce-bar__viewport"><div class="announce-bar__track">' + (annHalf + annHalf) + '</div></div>' +
        '</div>';
    }

    /* 首页推荐位固定 4 格。只吃 config.promos 里填了网址的条目。
       没填的格子是占位，写「预留」，不能点。不用置顶站去补。
       「推广」两个字只有这一条自己勾了才出现。 */
    var promos = (C.promos || []).filter(function (p) {
      return p && String(p.url || '').trim();
    }).slice(0, 4);
    function recSlotsHtml() {
      /* 2026-11-07 第五轮第 1 节第 5 条：一个推广都没填的时候，整行推荐位
         先在页面上藏起来（含 4 个「预留」空位），等以后有推广网站了再露出。
         有推广时只画填了的那几格，不再补空位。 */
      if (!promos.length) return '';
      var SLOTS = 4;
      var out = [];
      for (var i = 0; i < SLOTS; i++) {
        var p = promos[i];
        if (!p) break;
        var href = String(p.url || '').trim();
        var isExt = /^https?:/i.test(href);
        var rel = isExt ? ' target="_blank" rel="' + (p.promo ? 'nofollow ' : '') + 'noopener"' : '';
        var badge = p.promo ? '<span class="rec-slot__promo">推广</span>' : '';
        out.push('<a class="rec-slot px-frame sel" href="' + esc(href) + '"' + rel +
          ' title="' + esc(p.name || href) + (p.desc ? ' — ' + esc(p.desc) : '') + '">' +
          '<span class="px-orb px-orb--xs orb--' + esc(p.orb || 'mint') + '">' +
          '<svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(p.icon || 'star') + '"/></svg></span>' +
          '<span class="rec-slot__name">' + esc(p.name || href) + '</span>' + badge + '</a>');
      }
      return '<div class="rec-row" data-rec-rail aria-label="推荐位">' +
        '<span class="rec-row__tag ui">推荐位</span>' +
        '<div class="rec-rail" data-rec-scroll tabindex="0" role="region" aria-label="推荐位，左右键切换">' + out.join('') + '</div>' +
        '<div class="rec-controls" aria-label="推荐位翻页">' +
        '<button class="rec-controls__btn" type="button" data-rec-prev aria-label="上一张推荐卡" disabled>◀</button>' +
        '<output class="rec-controls__count ui" data-rec-count aria-live="polite">1 / ' + promos.length + '</output>' +
        '<button class="rec-controls__btn" type="button" data-rec-next aria-label="下一张推荐卡">▶</button>' +
        '</div></div>';
    }

    /* 本周史低单独一页。行来自 data/week-deals.json。空字段不写字。
       四个店是站内已有的站，排在名单下面。 */
    function weekShopsHtml() {
      var shopIds = ['steam', 'sonkwo', 'steamdb-upcoming', 'epic-'];
      return shopIds.map(function (id) {
        var s = siteById[id];
        if (!s) return '';
        return '<a class="week-shop px-frame sel" href="' + esc(s.url) + '" target="_blank" rel="noopener">' +
          esc(s.name) + '</a>';
      }).join('');
    }
    function weekDealsHtml() {
      var head = '<div class="week-row week-row--head">' +
        '<span class="week-row__name">游戏名</span>' +
        '<span class="week-row__price">现价</span>' +
        '<span class="week-row__go">链接</span></div>';
      var lis = weekList.map(function (r, i) {
        var go = r.url
          ? '<a class="week-row__go" data-field="url" href="' + esc(r.url) + '" target="_blank" rel="noopener">打开</a>'
          : '<span class="week-row__go" data-field="url"></span>';
        return '<li class="week-row" data-week-row="' + (i + 1) + '">' +
          '<span class="week-row__name" data-field="name">' + esc(r.name) + '</span>' +
          '<span class="week-row__price" data-field="price">' + esc(r.price) + '</span>' +
          go + '</li>';
      }).join('');
      return '<section class="week-deals" aria-label="本周史低">' +
        head +
        '<ol class="week-deals__rows">' + lis + '</ol>' +
        '<h2 class="week-deals__shops-title">商店</h2>' +
        '<div class="week-deals__shops">' + weekShopsHtml() + '</div>' +
        '</section>';
    }
    /* 首页那张「本周史低」卡：2026-11-13 站长拍板（改版 v5）后只剩 PC 一张
       （weekCardsHtml 按 DEAL_LIVE.map 输出，DEAL_PAGES 只留 pc，不用另改）；
       旧入口函数不再输出，留着会让首页出现两个史低入口。 */

    /* ============ 2026-11-07 第四轮第 2 节第 1 步：史低清单页 ============
       站长的要求：PC / 任天堂 / 主机各一页，三页格式必须一致。
       （2026-11-13 拍板后只剩 PC 一页，格式要求不变。）
       顶部 = 标题 + 更新时间 + 「本周最低价」一句话；
       每条游戏固定 7 个字段、顺序不改：游戏名、原价、现价、折扣、截止时间、是不是史低、来源链接；
       底部 = 官方购买地址 + 提示「去官方平台搜游戏名购买」。
       现在一条真实价格都没有：每条写「待更新」，来源只放官方商店首页；
       不编游戏名、价格、截止时间和「史低」标记——没有数据就留空。
       第 2 步（填真实价格）这一轮不做。 */
    var DEAL_PAGES = [
      {
        slug: 'pc',
        tab: 'PC 史低',
        kicker: '史低 · PC',
        title: 'PC 史低',
        /* 2026-11-22：<title> 原来只有「PC 史低 · 存档点」11 字、描述就是 intro 那 33 字。
           页面头部仍显示 d.title / d.intro，这两项只给 <title> 与 meta description 用。 */
        seoTitle: 'PC 史低 - Epic 免费、Steam 史低与第三方商店 · ' + C.siteName,
        seoDesc: '本周 PC 平台的折扣：Epic 免费领与限时免费、Steam 的历史低价、Fanatical 与 GreenManGaming 等'
          + '第三方商店的激活码折扣，含折后价、真实历史最低价与截止日期，按免费、史低、折扣和热度综合排序。',
        intro: 'Epic 免费 / 限免、Steam 史低和第三方商店，一页看完。',
        card: 'Epic 免费 · Steam 史低 · 第三方',
        keys: ['free', 'steam', 'third'],
        sections: [
          {
            key: 'free',
            name: '免费 / 限免',
            note: 'Epic 每周免费领、限时免费，加上 Steam 也有的 0 元领取；领到就是你的。Steam 的免费周末只能玩几天、领不到，不收。',
            src: { name: 'Epic 商店', url: 'https://store.epicgames.com/' }
          },
          {
            key: 'steam',
            name: 'Steam 史低',
            note: 'Steam 正在打折的游戏，综合折扣与热度排序。价格来自商店页。',
            src: { name: 'Steam 商店', url: 'https://store.steampowered.com/' }
          },
          {
            key: 'third',
            name: '其他 PC 商店',
            note: 'Steam 之外的主流 PC 商店折扣，每条都标了商店名，按热度和折扣排在前面。下面附官方入口。',
            src: { name: 'GOG', url: 'https://www.gog.com/' }
          }
        ],
        foot: [
          { name: 'Epic 商店', url: 'https://store.epicgames.com/' },
          { name: 'Steam 商店', url: 'https://store.steampowered.com/' },
          { name: '杉果游戏', url: 'https://www.sonkwo.com/' },
          { name: 'GOG', url: 'https://www.gog.com/' }
        ]
      }
    ];

    /* 2026-11-13 站长拍板（改版 v5）：任天堂史低页、主机史低页取消 —— 任天堂折扣
       以后写成文章，PS/Xbox 暂时不做（data/deals.json 里 eshop/cartridge 两节照常
       采集留着备用，只是不再出页面）。首页三卡因此自然只剩 PC 一张（weekCardsHtml
       按 DEAL_LIVE.map 输出，不用另改）。旧地址 week/ns、week/console 的跳转
       在 BUILTIN_REDIRECTS 里（:54-58）。 */

    /* 2026-11-12（P0-2）曾按「有没有采到数据」决定露出哪些入口，主机史低（PS + Xbox）
       因此从首页卡、页内导航和 sitemap 里整条下线。2026-11-13 站长看到首页史低从 3 张变 2 张，
       以为数据丢了，拍板改回「三个平台入口固定都在」：没采到价格的那张写「待更新」，
       点进去是空表 + 官方购买地址，不编游戏名、不编价格。
       入口时有时无，比「多一张待更新」更难认，所以这里不再过滤。 */
    var DEAL_LIVE = DEAL_PAGES.slice();
    /* 还没采到价格的平台：用来在 /week/ 页说明白「哪一页是待更新」，别让访客以为价格丢了。 */
    var DEAL_PENDING = DEAL_PAGES.filter(function (d) { return !dealCount(d.keys); });

    function dealRowHtml(src) {
      return '<tr class="deal-row">' +
        '<td class="deal-row__game" data-field="name">待更新</td>' +
        '<td class="deal-row__price" data-field="price">待更新</td>' +
        '<td class="deal-row__low" data-field="low">待更新</td>' +
        '<td data-field="until">待更新</td>' +
        '<td class="deal-row__src" data-field="src">' +
          '<a href="' + esc(src.url) + '" target="_blank" rel="noopener">' + esc(src.name) + '</a></td>' +
        '</tr>';
    }
    /* 有真实价格就逐条输出，没有就退回一行「待更新」。
       标题属性放完整游戏名：窄屏下表名会被省略号截断，鼠标停一下能看到全名。
       折扣按大小分四档上色（站长：折扣和价格一个颜色，看不出哪个折扣大；
       2026-11-13 改版拍板：不写「超值」字样，折扣大的直接加重底色）：
       ≥80% 橙底加重、≥70% 黄底、40–69% 青底、其余只写灰字。 */
    function dealTier(off) {
      var m = /^-(\d+)%$/.exec(off || '');
      if (!m) return 'lo';
      var n = parseInt(m[1], 10);
      return n >= 80 ? 'top' : (n >= 70 ? 'hi' : (n >= 40 ? 'mid' : 'lo'));
    }
    /* 2026-12-18：桌面端游戏名外链由 deals.js 复用来源列 href 补上，
       静态 HTML 不再重复输出一份商店 URL（否则 PC 页会越过 120KB 体积预算）。 */
    function dealRowsHtml(sec) {
      var rows = dealRows(sec.key);
      if (!rows.length) return dealRowHtml(sec.src);
      return rows.map(function (r, i) {
        /* 2026-11-13：UP 文案里的卡带价没有链接（视频里只有价格，没有落地页）。
           原来无条件输出 <a href="">，那种链接点了会跳回本页，比没有链接更糟。
           没有 url 就渲染成纯文本，名字照常显示。 */
        var srcText = esc(r.src || sec.src.name);
        var srcCell = (r.url && String(r.url).trim())
          ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + srcText + '</a>'
          : '<span class="deal-row__src-plain">' + srcText + '</span>';
        /* 2026-11-13（改版拍板）：站长后来定「不需要专门展示热门」——
            角标输出已删，heat 字段照常采集，仍驱动排序（deal_hub 的 score()）。
            2026-11-13（站长拍板中文名 A2）：日服折扣主显中文名时，悬停 title 放日文原名。 */
        var gameTitle = r.origName ? r.origName : r.name;
        var info = dealLowInfo(r);
        var lowCell = info.amount
          ? '<span class="deal-low__badge deal-low__badge--' + info.kind + '">' + esc(info.label) + '</span>' +
            '<span class="deal-low__price">史低 ' + esc(info.amount) + '</span>'
          : '<span class="deal-low__empty">—</span>';
        var origCell = r.orig && r.orig !== r.price
          ? '<span class="deal-row__orig" data-field="orig">原价 ' + esc(r.orig) + '</span>'
          : '';
        return '<tr class="deal-row"' + dealDataAttrs(r, sec.key + ':' + i) + '>' +
          '<td class="deal-row__game" data-field="name" title="' + esc(gameTitle) + '">' + esc(r.name) + '</td>' +
          '<td class="deal-row__price" data-field="price">' +
            '<span class="deal-price__main">' + esc(r.price || '—') + '</span>' +
            '<span class="deal-off deal-off--' + dealTier(r.off) + '" data-field="off">' +
            '<span class="deal-off__v">' + esc(r.off || '—') + '</span></span>' +
            origCell + '</td>' +
          '<td class="deal-row__low" data-field="low">' + lowCell + '</td>' +
          '<td class="deal-row__until" data-field="until">' + esc(r.until || '—') + dealEndingBadge(r) + '</td>' +
          '<td class="deal-row__src" data-field="src">' + srcCell + '</td>' +
          '</tr>';
      }).join('');
    }
    function dealTableHtml(sec) {
      var rows = dealRows(sec.key);
      /* 2026-11-12（P0-1）：这一列原来叫「史低」却整列是「—」，改叫「历史最低价」。
         2026-11-15：表头不再写「待接入」，表上方说明改成中性表述。 */
      var table = '<div class="deal-table-wrap deal-table-wrap--pc">' +
        '<table class="deal-table">' +
        '<caption class="sr-only">' + esc(sec.name) + '：游戏名、现价与折扣、史低差额、截止时间、来源</caption>' +
        '<thead><tr>' +
        '<th scope="col">游戏名</th><th scope="col">现价 / 折扣</th>' +
        '<th scope="col" class="deal-th-low">史低差额</th>' +
        '<th scope="col">截止时间</th><th scope="col">来源</th>' +
        '</tr></thead>' +
        '<tbody>' + dealRowsHtml(sec) + '</tbody>' +
        '</table></div>' +
        /* 窄屏表格是横向滚动的；不加这句，右边被切断会像「内容就这么多」。
           2026-11-30：手机卡不再由构建器重复输出，deals.js 从同一张静态表生成；
           无脚本或生成失败时保留完整表格，手机仍可横滑阅读。 */
        '<p class="deal-scroll-hint">左右滑动看完整表格</p>' +
        mcardHtml(sec);
      if (rows.length) {
        /* 有真实数据就直接摊开（details 只在空表时用来收纳占位行）。
           2026-11-21：三节原来各带一段几乎重复的「历史最低价…」列说明，
           已合并到页面顶部 dealHowtoHtml() 里只出现一次，这里只剩表格。 */
        return table;
      }
      /* 2026-11-09 方案 A：一条真实价格都没有时，别让访客一进来就看到 7 列「待更新」。
         空表收进原生 details（关 JS 也能点开），官方购买地址留在折叠区外、始终可见。 */
      return '<p class="deal-empty-note">这周暂无价格数据，先去下面的官方购买地址看实时价格。</p>' +
        '<details class="deal-fold"><summary>查看表格结构</summary>' +
        '<p class="deal-col-note">「历史最低价」没有价格历史时留空。</p>' +
        table + '</details>';
    }
    /* 2026-11-21 站长给了一份「读法块」要贴到 PC 史低页。
       放在三张表之前、限免大卡之后 —— 它是读整页的前置知识，不是某一节的说明。
       原来三张表各带一段几乎重复的列说明（「历史最低价没有价格历史时留空；
       0 元免费按底价标『是』。价格以商店页为准。」），合并到这里只出现一次。
       写法上刻意保持短句 + 粗体关键词：这页主体是表，文字再多就开始稀释。
       注意：文案里不能出现「核验 / 未标 / 待接入」等内部口径词，
       check.cjs:1697 的 BAN 列表会扫全站 HTML。 */
    function dealHowtoHtml() {
      var items = [
        '先分清<b>两类折扣</b>。老游戏（发售五年以上、原价一百以内）的 -85% 到 -90% 是常年价，一年反复出现；3A 大作（原价 200 以上）-50% 到 -60% 属于常规促销，<b>-70% 以下才算下探</b>。',
        '「历史最低价」列显示<b>真实历史金额</b>。现价不高于它才标「新史低／持平史低」；更高的如实显示「距史低差多少」。没有价格历史显示「—」，不代表贵。',
        '<b>看来源再下单</b>。Steam 直接入库、可退款（14 天内、游玩不足 2 小时）；Fanatical、GreenManGaming、GameBillet、GamesPlanet 多是激活码，注意区服；Microsoft Store 绑账号；Epic 的「免费领」和「打折买」是两条路，别混。',
        '截止时间按<b>北京时间</b>，一律以商店页为准；「见商店页」只表示本轮没拿到明确结束时间，<b>不代表永久有效</b>。',
        '大促窗口只有几个：<b>黑五在 11 月下旬、冬促在 12 月中下旬</b>。窗口之外，老游戏的 -90% 不一定值得等，大作可以再比较。'
      ];
      return '<section class="deal-howto" aria-label="怎么读这张表">' +
        '<h2 class="label-tab">怎么读这张表</h2>' +
        '<p class="deal-howto__summary">先看现价、史低差额和截止时间，下单前再核对商店页。</p>' +
        '<details class="deal-howto__more"><summary>展开 5 条读法</summary>' +
        '<ul class="deal-howto__list">' +
        items.map(function (t) { return '<li>' + t + '</li>'; }).join('') +
        '</ul>' +
        '<p class="deal-col-note">历史最低价没有价格历史时留空；0 元按底价显示。价格与截止时间以商店页为准。</p>' +
        '</details>' +
        '</section>';
    }
    /* 2026-11-30：手机卡曾是构建器按同一批数据再写一遍的静态 DOM，
       一条折扣在桌面表和手机卡里重复传输。现在只输出隐藏容器，deals.js
       从静态表格的行生成卡片；容器在所有卡片成功后才显示，失败则保留表格。 */
    function mcardHtml(sec) {
      if (!dealRows(sec.key).length) return '';
      return '<div class="deal-mcards" aria-label="' + esc(sec.name) + '（手机版列表）" hidden></div>';
    }
    /* 三页互相切换的小导航；当前页高亮。base 由调用页的相对深度决定。 */
    function dealNavHtml(cur, base) {
      /* 空字符串是合法值（/week/ 页就在三页的上一层），别用 || 把它吃掉。 */
      base = base === undefined ? '../' : base;
      return '<nav class="deal-nav" aria-label="史低清单">' + DEAL_LIVE.map(function (d) {
        var on = d.slug === cur;
        return '<a class="deal-nav__a' + (on ? ' sel' : '') + '" href="' + base + d.slug + '/index.html"' +
          (on ? ' aria-current="page"' : '') + '>' + esc(d.tab) + '</a>';
      }).join('') + '</nav>';
    }
    /* 2026-12-04（站长点头「关联 Epic 年底喜加一」）：PC 史低页顶部一条提示。
       只做入口，不进价格表——免费领是 0 元限时，史低是折后价，两套口径不能混。
       文章归 deals（好价情报），URL 由文件名生成。 */
    function dealEpicNoticeHtml() {
      /* 2026-12-15：活动已于 12-11 开跑，提示条改成"进行中"，不再写开始时间。
         原来那句"北京时间 12 月 11 日 0 点开始"留在这里只会让人以为还没开始。 */
      return '<p class="deal-notice">Epic 年底神秘喜加一 <b>已经开跑</b>，' +
        '每天一款、24 小时内领取；' +
        '<a href="../../blog/2026-12-04-epic-giveaway/">看时间表和领取步骤 ›</a></p>';
    }
    /* 2026-12-11 站长：Steam 冬促不做独立稿，提示条挂在 PC 史低页。
       时间只取 Steamworks 官方日历：2026-12-17 10:00 PT 至 2027-01-04 10:00 PT，
       折成北京时间是 12-18 02:00 至 2027-01-05 02:00，不写折扣力度和名单（官方没放）。
       提示条属临时内容，按结束时间自己撤：过了 1 月 5 日 02:00（北京时间）就不再渲染，
       不靠人工记得回来删。 */
    /* 2026-12-18：冬促提示条按时间自动切三态（未开始 / 进行中 / 已结束撤下），
       不再在开卖后还写「12 月 18 日开始」。窗口同样固定为官方日历。 */
    var DEAL_WINTER = {
      start: Date.UTC(2026, 11, 17, 18, 0),   // 2026-12-18 02:00 北京时间
      end: Date.UTC(2027, 0, 4, 18, 0)        // 2027-01-05 02:00 北京时间
    };
    function dealWinterPhase() {
      var t = Date.now();
      if (t >= DEAL_WINTER.end) return 'after';
      return t >= DEAL_WINTER.start ? 'live' : 'before';
    }
    function dealWinterNoticeHtml() {
      var phase = dealWinterPhase();
      if (phase === 'after') return '';
      var guide = '<a href="../../blog/2026-12-03-pc-deals-guide/index.html">买之前先看史低怎么判断 ›</a>';
      if (phase === 'live') {
        return '<p class="deal-notice">Steam 冬季特卖 <b>已开跑</b>，' +
          '<b>2027 年 1 月 5 日凌晨 2 点</b>结束（北京时间）；这页清单每天更新，' +
          guide + '</p>';
      }
      return '<p class="deal-notice">Steam 冬季特卖 <b>北京时间 12 月 18 日凌晨 2 点</b>开始，' +
        '<b>2027 年 1 月 5 日凌晨 2 点</b>结束；开卖后这页的清单每天换新。' +
        guide + '</p>';
    }
    /* 2026-12-18：冬促进行中才出现的速览统计 + 分区快捷跳转，全部从当前数据算，
       过了窗口自动撤下，不写死数字。 */
    function dealGlanceHtml() {
      if (dealWinterPhase() !== 'live') return '';
      var rows = dealRows('free').concat(dealRows('steam'), dealRows('third'));
      if (!rows.length) return '';
      var freeN = dealRows('free').length, newN = 0, matchN = 0, deepN = 0, minPaid = null;
      rows.forEach(function (r) {
        var info = dealLowInfo(r), p = dealPriceNum(r.price);
        if (info.kind === 'new') newN += 1;
        else if (info.kind === 'match') matchN += 1;
        if (p !== null && p > 0) {
          if (dealCutNum(r.off) >= 80) deepN += 1;
          if (minPaid === null || p < minPaid) minPaid = p;
        }
      });
      var stats = [
        ['在列折扣', String(rows.length), '条'],
        ['免费 / 限免', String(freeN), '款'],
        ['新史低', String(newN), '条'],
        ['持平史低', String(matchN), '条'],
        ['≥80% 折扣', String(deepN), '条'],
        ['最低付费价', minPaid === null ? '—' : '¥' + minPaid.toFixed(2), '']
      ];
      return '<section class="deal-glance" aria-label="Steam 冬促速览">' +
        '<div class="deal-glance__head">' +
        '<h2 class="label-tab">Steam 冬促速览</h2>' +
        '<p class="deal-glance__note">本页按当前在列折扣自动统计；Steam 冬促折扣多在 <b>2027 年 1 月 5 日凌晨 2 点</b>（北京时间）截止，其他商店以各行截止时间为准。</p>' +
        '</div>' +
        '<ul class="deal-glance__stats">' + stats.map(function (s) {
          return '<li><span>' + esc(s[0]) + '</span><b>' + esc(s[1]) + '</b>' +
            (s[2] ? '<small>' + esc(s[2]) + '</small>' : '') + '</li>';
        }).join('') + '</ul>' +
        '<nav class="deal-jump" aria-label="本页分区快捷跳转">' +
        '<a href="#deal-sec-free">免费 / 限免 <b>' + freeN + '</b></a>' +
        '<a href="#deal-sec-steam">Steam 史低 <b>' + dealRows('steam').length + '</b></a>' +
        '<a href="#deal-sec-third">其他 PC 商店 <b>' + dealRows('third').length + '</b></a>' +
        '<a href="#deal-sec-foot">官方购买地址</a>' +
        '</nav></section>';
    }
    var DEAL_PC_SEO_TITLE_BASE = 'PC 史低 - Epic 免费、Steam 史低与第三方商店 · ' + C.siteName;
    var DEAL_PC_SEO_DESC_BASE = '本周 PC 平台的折扣：Epic 免费领与限时免费、Steam 的历史低价、Fanatical 与 GreenManGaming 等'
      + '第三方商店的激活码折扣，含折后价、真实历史最低价与截止日期，按免费、史低、折扣和热度综合排序。';
    function dealPcSeoTitle() {
      if (dealWinterPhase() === 'live') {
        return 'Steam 冬促史低与 Epic 免费 - PC 史低清单 · ' + C.siteName;
      }
      return DEAL_PC_SEO_TITLE_BASE;
    }
    function dealPcSeoDesc() {
      if (dealWinterPhase() !== 'live') return DEAL_PC_SEO_DESC_BASE;
      var rows = dealRows('free').concat(dealRows('steam'), dealRows('third'));
      if (!rows.length) return DEAL_PC_SEO_DESC_BASE;
      var newN = 0, matchN = 0, deepN = 0;
      rows.forEach(function (r) {
        var info = dealLowInfo(r), p = dealPriceNum(r.price);
        if (info.kind === 'new') newN += 1;
        else if (info.kind === 'match') matchN += 1;
        if (p !== null && p > 0 && dealCutNum(r.off) >= 80) deepN += 1;
      });
      return 'Steam 冬季特卖进行中（至 2027 年 1 月 5 日凌晨 2 点）：本页整理 ' + rows.length +
        ' 条 PC 折扣，其中新史低 ' + newN + ' 条、持平史低 ' + matchN + ' 条、≥80% 折扣 ' + deepN +
        ' 条；另含 Epic 免费领取与第三方商店激活码好价，附折后价、真实历史最低价与截止时间。';
    }
    /* 页面头部只报数据文件的更新时间（由 deals.json 的 updated 自动带出），
       不写「试采 / 已采 / 待接入」这类内部口径。2026-11-15 站长拍板。 */
    function dealUpdatedText(short) {
      var u = String(DEALS.updated || '').trim();
      var m = /^\d{4}-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2}))?/.exec(u);
      if (!m) return short ? String(today()).slice(5) : (u || today());
      if (short) return m[1] + '-' + m[2];
      var text = parseInt(m[1], 10) + ' 月 ' + parseInt(m[2], 10) + ' 日';
      if (m[3]) text += ' ' + ('0' + m[3]).slice(-2) + ':' + m[4] + '（北京时间）';
      return text;
    }
    function dealStatusText(d) {
      var n = dealCount(d.keys);
      if (!n) return '价格：待更新';
      return '价格更新于 ' + dealUpdatedText() +
        (DEALS.sourceErrors ? ' <span class="deal-source-warn">部分来源本轮未更新</span>' : '');
    }
    /* 2026-11-13 改版 v5：PC 页顶部「免费领」大卡（限免缩略图）。
       数据就吃 sections.free 的前 3 条 0 元（dealKept 已把过期的剔掉）；
       封面图 = 采集器 --write 时从 ITAD 下载的 banner300（文件名 = itad.link 跳转链里的 uuid），
       dist 里没有对应图就退回首字母色块 —— 页面永远不为缺图开天窗。
       小字标明封面来自商店素材；整卡一个链接（领取按钮是视觉样式，不是第二个链接）。 */
    function dealHeroHtml(d) {
      var free = dealRows('free').filter(function (r) {
        var p = dealPriceNum(r.price);
        return p !== null && p <= 0;
      });
      /* 有明确截止时间的排前面，越近越急；「见商店页」不是永久有效，排在有期限的之后。 */
      free.sort(function (a, b) {
        var da = dealDeadline(a.until, DEALS.updated), db = dealDeadline(b.until, DEALS.updated);
        var ta = da ? da.getTime() : Infinity, tb = db ? db.getTime() : Infinity;
        return ta === tb ? String(a.name).localeCompare(String(b.name), 'zh-CN') : ta - tb;
      });
      free = free.slice(0, 3);
      if (!free.length) return '';
      var root = rootFor('week/' + d.slug + '/index.html');
      var cards = free.map(function (r, i) {
        var lead = i === 0;
        var m = /itad\.link\/([0-9a-f-]{36})\//.exec(r.url || '');
        var uuid = m ? m[1] : '';
        var cv = uuid ? file['data/deal-covers/' + uuid + '.jpg'] : null;
        var cover;
        if (cv) {
          cover = '<span class="deal-hero__cover"><img src="' + root + 'assets/deal-covers/' + uuid +
            '.jpg" alt="" width="460" height="140" loading="lazy"></span>' +
            '<span class="deal-hero__credit">封面来自商店素材</span>';
        } else {
          var letter = (r.name || '?').charAt(0).toUpperCase();
          cover = '<span class="deal-hero__cover deal-hero__cover--letter" aria-hidden="true">' + esc(letter) + '</span>';
        }
        var untilTxt = dealUntilLabel(r);
        return '<a class="deal-hero__item px-frame sel' + (lead ? ' deal-hero__item--lead' : '') + '" href="' + esc(r.url) + '" target="_blank" rel="noopener"' +
          dealDataAttrs(r, 'free:' + i) + ' title="' + esc(r.origName || r.name || '') + '">' +
          cover +
          '<span class="deal-hero__body">' +
          '<span class="deal-hero__store">' + esc(r.src || '') + '</span>' +
          '<span class="deal-hero__name">' + esc(r.name || '') + '</span>' +
          '<span class="deal-hero__meta">' +
          '<b class="deal-hero__zero">' + esc(r.price || '¥0.00') + '</b>' +
          (r.orig && r.orig !== r.price ? '<s class="deal-hero__orig">' + esc(r.orig) + '</s>' : '') +
          '<span class="deal-hero__until">' + esc(untilTxt) + dealEndingBadge(r) + '</span>' +
          '</span>' +
          '<span class="deal-hero__claim">免费领取</span>' +
          '</span>' +
          '</a>';
      }).join('');
      return '<section class="deal-hero' + (free.length === 1 ? ' deal-hero--single' : '') + '" aria-label="本周免费领">' +
        (cards ? '<span class="deal-hero__label">本周免费领</span>' + cards : '') + '</section>';
    }
    function dealToolsHtml() {
      var stores = {};
      dealRows('free').concat(dealRows('steam'), dealRows('third')).forEach(function (r) {
        if (r.src) stores[r.src] = true;
      });
      var names = Object.keys(stores).sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
      var total = dealCount(['free', 'steam', 'third']);
      return '<section class="deal-tools" aria-label="筛选与排序" data-deal-tools data-updated="' + esc(DEALS.updated) + '" hidden>' +
        '<div class="deal-tools__row">' +
        '<label class="deal-tools__field deal-tools__field--search"><span>搜索游戏</span>' +
        '<input type="search" data-deal-search placeholder="游戏名" autocomplete="off"></label>' +
        '<label class="deal-tools__field"><span>商店</span><select data-deal-store>' +
        '<option value="">全部商店</option>' + names.map(function (n) {
          return '<option value="' + esc(n) + '">' + esc(n) + '</option>';
        }).join('') + '</select></label>' +
        '<label class="deal-tools__field"><span>范围</span><select data-deal-filter>' +
        '<option value="all">全部价格</option><option value="low">只看史低</option><option value="new">只看新史低</option><option value="free">只看免费</option>' +
        '</select></label>' +
        '<label class="deal-tools__field"><span>排序</span><select data-deal-sort>' +
        '<option value="recommended">默认推荐</option><option value="price">现价最低</option>' +
        '<option value="cut">折扣最大</option><option value="deadline">即将结束</option>' +
        '</select></label>' +
        '</div>' +
        '<div class="deal-tools__foot"><p data-deal-count aria-live="polite">共 ' + total + ' 条</p>' +
        '<button class="deal-tools__clear" type="button" data-deal-clear>清空条件</button></div>' +
        '</section>';
    }
    function dealResultsHtml() {
      return '<section class="deal-sec deal-results" data-deal-results aria-label="筛选结果" hidden>' +
        '<h2 class="label-tab">筛选结果</h2>' +
        '<p class="deal-results__count" data-deal-result-count aria-live="polite"></p>' +
        '<div class="deal-table-wrap deal-table-wrap--pc"><table class="deal-table">' +
        '<caption class="sr-only">筛选结果：游戏名、现价与折扣、史低差额、截止时间、来源</caption>' +
        '<thead><tr><th scope="col">游戏名</th><th scope="col">现价 / 折扣</th>' +
        '<th scope="col" class="deal-th-low">史低差额</th>' +
        '<th scope="col">截止时间</th><th scope="col">来源</th></tr></thead><tbody data-deal-result-body></tbody></table></div>' +
        '<p class="deal-scroll-hint">左右滑动看完整表格</p>' +
        '<div class="deal-mcards" data-deal-result-cards aria-label="筛选结果（手机版列表）"></div>' +
        '<p class="deal-results__empty" data-deal-empty hidden>没有符合条件的游戏，试试清空条件。</p>' +
        '</section>';
    }
    function dealPageBody(d) {
      var h = dealNavHtml(d.slug);
      if (d.slug === 'pc') h += dealWinterNoticeHtml() + dealEpicNoticeHtml() + dealGlanceHtml() + dealHeroHtml(d) + dealHowtoHtml() + dealToolsHtml() + dealResultsHtml();
      d.sections.forEach(function (s) {
        h += '<section class="deal-sec" id="deal-sec-' + esc(s.key) + '" data-deal-section="' + esc(s.key) + '">' +
          '<h2 class="label-tab">' + esc(s.name) + '</h2>' +
          '<p class="deal-sec__note">' + esc(s.note) + '</p>' +
          dealTableHtml(s) +
          (s.extra || '') +
          '</section>';
      });
      h += '<section class="deal-sec deal-sec--foot" id="deal-sec-foot">' +
        '<h2 class="label-tab">官方购买地址</h2>' +
        '<div class="week-deals__shops">' + d.foot.map(function (f) {
          return '<a class="week-shop px-frame sel" href="' + esc(f.url) + '" target="_blank" rel="noopener">' +
            esc(f.name) + '</a>';
        }).join('') + '</div>' +
        '<p class="spec-note">去官方平台搜游戏名购买。本站只做导航，不代购、不抽佣金；价格和截止时间以商店页面为准。</p>' +
        (d.slug === 'pc'
          ? '<p class="spec-note">Switch 卡带与数字版好价见固定聚合页 ' +
            '<a href="../ns/index.html?from=pc">Switch 史低与卡带价</a>' +
            '（数字版分档 + 卡带参考价，长期更新）；往期好价文章见 ' +
            '<a href="../../blog/c/deals/index.html">全部好价</a>。</p>'
          : '') +
        '</section>';
      return h;
    }
    /* 首页第一屏和「游戏折扣」分类页最前面那三张大卡：PC / 任天堂 / 主机。 */
    /* 卡片第二行：有数据就报更新时间，没数据写「待更新」。
       2026-11-15：不再向用户报「试采 N 条」，条数只在详情页看。 */
    function dealCardNow(d) {
      var n = dealCount(d.keys);
      if (!n) return '待更新';
      return '更新于 ' + dealUpdatedText(true);
    }
    function weekCardsHtml(base) {
      return '<div class="week-cards" aria-label="史低清单">' + DEAL_LIVE.map(function (d) {
        /* 2026-11-09 21:10（站长：PC 主打区占太大）：去掉与标题重复的「史低」小标签，
           三张卡底部同一句「按平台看清单 · 价格待更新」也压成「价格待更新」，
           卡片从三行降到两行（78→50），内容一个没少。 */
        return '<a class="week-card week-card--' + d.slug + ' px-frame sel" href="' + base + d.slug + '/index.html">' +
          '<span class="week-card__name">' + esc(d.tab) + '</span>' +
          '<span class="week-card__desc">' + esc(d.card) + '</span>' +
          '<span class="week-card__now">' + esc(dealCardNow(d)) + '</span>' +
          '<span class="week-card__go" aria-hidden="true">打开 ›</span></a>';
      }).join('') + '</div>';
    }
    /* 2026-11-14（站长点头方案 A）：首页把「史低」卡并入工具行，4 张等宽一排，
       消掉史低独占窄卡时的右侧空白；史低卡沿用工具卡样式（kicker 写「史低」，
       信息并进 brief）。分类页顶部的史低大卡（weekCardsHtml）不受影响，照常输出。 */
    function toolBannersHtml(base) {
      var items = [];
      /* 史低卡：本站主打，排最前。DEAL_LIVE 现在只有 pc 一条（v5 取消主机/任天堂史低）。 */
      DEAL_LIVE.forEach(function (d) {
        /* 史低页都在 week/ 下（与工具页 tools/ 不同），链接要带 week/ 前缀 */
        items.push('<a class="tool-banner px-frame sel" href="' + base + 'week/' + d.slug + '/index.html">' +
          '<span class="tool-banner__body">' +
          '<span class="tool-banner__name"><span class="tool-banner__kicker ui">史低</span>' + esc(d.tab) + '</span>' +
          '</span>' +
          '<span class="tool-banner__go">打开</span></a>');
      });
      /* 2026-11-15（站长拍板「工具行 A」）：图鉴已登记为第 6 个工具
         （data/tools.json，带 standalone 标记），但首页工具行保持 4 张等宽不变，
         图鉴仍是这里的固定入口，不跟着工具表增删。它指向 /dex/ 独立子站。
         原先「图鉴不挂 tools.json」的注释已作废。 */
      if (DEX_LIST.length) {
        items.push('<a class="tool-banner px-frame sel" href="' + base + 'dex/">' +
          '<span class="tool-banner__body">' +
          '<span class="tool-banner__name"><span class="tool-banner__kicker ui">图鉴</span>宝可梦图鉴</span>' +
          '</span>' +
          '<span class="tool-banner__go">打开</span></a>');
      }
      /* 2026-11-09 21:00（站长问「装机向导和掌机数据库怎么让人一眼看到」）：
         史低之后补两张工具横卡。名字和一句人话都从 data/tools.json 取。 */
      ['handheld', 'build'].forEach(function (id) {
        var t = TOOLS.filter(function (x) { return x.id === id; })[0];
        if (!t) return;
        items.push('<a class="tool-banner px-frame sel" href="' + base + 'tools/' + t.id + '/">' +
          '<span class="tool-banner__body">' +
          '<span class="tool-banner__name"><span class="tool-banner__kicker ui">' + esc(t.kicker) + '</span>' + esc(t.title) + '</span>' +
          '</span>' +
          '<span class="tool-banner__go">打开</span></a>');
      });
      /* 2026-11-14（站长）：推广位现在不显示空框，只留 config.promoSlots 备用。
         以后有真实推广位时（promoSlots>0）渲染到工具行【下方】单独一行，不与内容卡混排。 */
      var promoN = Number(C.promoSlots) || 0;
      var promoHtml = '';
      if (promoN > 0) {
        var promoItems = [];
        for (var p = 0; p < promoN; p++) {
          promoItems.push('<div class="tool-banner tool-banner--promo" aria-disabled="true">' +
            '<span class="tool-banner__body">' +
            '<span class="tool-banner__name"><span class="tool-banner__kicker ui tool-banner__kicker--promo">推广</span>推广位</span>' +
            '<span class="tool-banner__brief">招商中 · 虚位以待</span>' +
            '</span>' +
            '<span class="tool-banner__go">预留</span></div>');
        }
        promoHtml = '<div class="tool-banners tool-banners--promo" aria-label="推广位">' + promoItems.join('') + '</div>';
      }
      var main = items.join('');
      if (!main) return '';
      return '<div class="tool-banners" aria-label="热门工具">' + main + '</div>' + promoHtml;
    }

    /* 2026-11-18（站长方案）：首页原来那排 4 张等宽横卡（PC史低/图鉴/掌机数据库/装机向导）
       换成 3 条 44px 窄条：①PC史低 ②史低类最新文章 ③宝可梦专区占位。
       图鉴/掌机库/装机向导的入口不丢——侧栏「站内工具」里都还在。
       第三条是占位，不可点。窄条整体仍填在 {{TOOL_BANNERS}} 这个位置上。 */
    function featureStripHtml(base) {
      var rows = [];
      /* ① PC 史低（DEAL_LIVE 现在只有 pc 一条） */
      var d = DEAL_LIVE[0];
      if (d) {
        rows.push('<a class="feature-strip__row px-frame sel" href="' + base + 'week/' + d.slug + '/index.html">' +
          '<span class="feature-strip__thumb feature-strip__thumb--deal ui" aria-hidden="true">折</span>' +
          '<span class="feature-strip__tag ui">史低</span>' +
          '<span class="feature-strip__title">' + esc(d.tab) + ' · 本周史低清单</span>' +
          '<span class="feature-strip__go ui">打开 ›</span></a>');
      }
      /* ② NS 折扣聚合页固定入口（2026-12-16 站长：不再指日期稿文章，改指 /week/ns/，标签不写「史低文章」）。 */
      rows.push('<a class="feature-strip__row feature-strip__row--ns px-frame sel" href="' + base + 'week/ns/index.html?from=home">' +
        '<span class="feature-strip__thumb feature-strip__thumb--deal ui" aria-hidden="true">折</span>' +
        '<span class="feature-strip__tag ui">NS 史低</span>' +
        '<span class="feature-strip__title">Switch 史低与卡带价聚合</span>' +
        '<span class="feature-strip__go ui">打开 ›</span></a>');
      /* 2026-12-01 站长：宝可梦专区不像「本周推荐」，从首页迁走——
         入口最终是「点开即玩 · 宝可梦在线玩」组内第一张专题卡（hubCard），
         外加工具页那张专题卡；顶栏和首页实用入口行都撤掉了。
         首页这条窄带只留史低 / 史低文章两行，竖排少一行不会留空。 */
      return '<div class="feature-strip" aria-label="本周推荐">' + rows.join('') + '</div>';
    }

    /* 2026-11-09 方案 A：首页首屏不再摆三张大卡（手机端会挤成三条窄条），
       降为一行文字链接；三张大卡只留在「游戏史低」分类页顶部。 */
    function weekLinksHtml() {
      var short = { pc: 'PC', ns: '任天堂', console: '主机' };
      return '<p class="week-links">按平台看清单：' + DEAL_LIVE.map(function (d) {
        return '<a href="week/' + d.slug + '/index.html">' + esc(short[d.slug] || d.tab) + '</a>';
      }).join(' · ') + '</p>';
    }

    /* 2026-11-05（修正文件第 6 条）：站长要求「本周新增 29 个站」整句删掉。
       原来那行数字没有去处，也不该在首屏抢位置，所以直接不渲染；
       sites.json 里的 added 字段还留着，以后要做「最近收录」页可以再用。 */
    function newLineHtml() {
      return '';
    }

    /* 2026-12-29：热门标签 = config.hotWords 非空时人工覆盖；留空则自动算：
       候选只取至少两篇文章用过的真实标签，用与站内搜索相同的字段和整串规则数命中数
       （站点名称/简介/分类、文章标题/摘要/分类、工具名称/简介），按 命中数×10 + 标签篇数
       排序取前 6 个，保证点下去筛得出结果。词表随内容在每次构建时重算，不写死在代码里。 */
    function autoHotWords() {
      var LIMIT = 6;
      function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
      function siteText(s, cat) {
        return norm((s.displayName ? s.displayName + ' ' + s.name : s.name) + ' ' + (s.seo || s.desc || '') + ' ' + cat);
      }
      var siteTexts = V.sites.map(function (s) { return siteText(s, s.cat); });
      ['film', 'music'].forEach(function (key) {
        (((C.leisure || {})[key]) || []).forEach(function (s) {
          if (s && s.name && s.url) siteTexts.push(siteText(s, '日常休闲'));
        });
      });
      (C.quickLinks || []).forEach(function (s) {
        if (s && s.name && s.url) siteTexts.push(siteText(s, '便捷工具'));
      });
      var postTexts = posts.map(function (p) { return norm(p.title + ' ' + (p.summary || '') + ' ' + (p.cat || '')); });
      var toolTexts = TOOLS.map(function (t) { return norm(t.title + ' ' + (t.desc || '')); });
      function count(arr, k) {
        var n = 0;
        arr.forEach(function (t) { if (t.indexOf(k) > -1) n++; });
        return n;
      }
      var freq = {};
      posts.forEach(function (p) {
        (p.tags || []).forEach(function (t) { freq[t.name] = (freq[t.name] || 0) + 1; });
      });
      var rows = Object.keys(freq).filter(function (w) { return freq[w] >= 2; }).map(function (w) {
        var k = norm(w);
        var hits = count(siteTexts, k) + count(postTexts, k) + count(toolTexts, k);
        return { w: w, hits: hits, score: hits * 10 + freq[w] };
      }).filter(function (r) { return r.hits > 0; });
      rows.sort(function (a, b) { return b.score - a.score || (a.w < b.w ? -1 : a.w > b.w ? 1 : 0); });
      var picked = [];
      rows.forEach(function (r) {
        if (picked.length >= LIMIT) return;
        if (picked.some(function (x) { return x.indexOf(r.w) > -1 || r.w.indexOf(x) > -1; })) return;
        picked.push(r.w);
      });
      return picked.length ? picked : ['掌机', '模拟器', '宝可梦', '在线玩', '攻略', '显卡'];
    }
    var hotList = (C.hotWords && C.hotWords.length) ? C.hotWords : autoHotWords();
    var hotWordsHtml = hotList.map(function (w) {
      return '<button class="hotword" type="button" data-hot="' + esc(w) + '">' + esc(w) + '</button>';
    }).join('');

    /* 2026-11-14（首页优化打包）：侧栏在「站内工具」与「最新文章」之间补一块
       「热门标签」，复用 hotList，做成可点胶囊（data-hot 沿用站内搜索逻辑）。
       零新增 JS——点击行为由 site.js 里 .hotword 的全局处理接管。 */
    var sideTags = '<div class="hotwords">' + hotList.map(function (w) {
      return '<button class="hotword" type="button" data-hot="' + esc(w) + '">' + esc(w) + '</button>';
    }).join('') + '</div>';

    /* 2026-11-05（修正文件第 18 条）：底部「日常休闲（非游戏）」预留区。
       先摆空位，不编网址、不放没版权的站；不进主导航，也不算进主站表（数量跟着名单自动走）。
       用「休闲」不用「娱乐」：「娱」字不在字体子集里，会掉回系统字体。 */
    /* 2026-11-05 第四轮第 4 条：日常休闲不再自己一套小卡片，
       排成跟上面五个分类一样的结构——组头 + 二级按钮 + 卡片网格。 */
    function leisureHtml() {
      var L = C.leisure || {};
      var GROUPS = [['影视和电视', 'film'], ['音乐', 'music']];
      var all = [];
      GROUPS.forEach(function (g) {
        /* 2026-12-31：上限与 validate.js 对齐为 8（原先 6，第 7、8 条不进页面） */
        (L[g[1]] || []).filter(Boolean).slice(0, 8).forEach(function (it) {
          all.push({ sub: g[0], it: it });
        });
      });
      if (!all.length) return '';
      var chips = '<button class="chip chip--teal" type="button" data-sub-filter="" aria-pressed="true">全部 ' + all.length + '</button>';
      GROUPS.forEach(function (g) {
        var n = all.filter(function (x) { return x.sub === g[0]; }).length;
        if (!n) return;
        chips += '<button class="chip chip--yellow" type="button" data-sub-filter="' + esc(g[0]) + '" aria-pressed="false">' + g[0] + ' ' + n + '</button>';
      });
      var cards = all.map(function (x) {
        var it = x.it;
        return '<a class="site-card leisure-card sel is-external" href="' + esc(it.url || '#') + '"' +
          ' target="_blank" rel="nofollow noopener"' +
          ' data-sub="' + esc(x.sub) + '" data-name="' + esc(it.name || '') + '"' +
          ' title="' + esc((it.name || '') + ' — ' + (it.desc || '')) + '">' +
          '<span class="site-card__ico" aria-hidden="true"><span class="px-orb px-orb--sm orb--' + esc(it.orb || 'mint') + '">' +
          '<svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(it.icon || 'star') + '"/></svg></span></span>' +
          '<span class="site-card__name">' + esc(it.name || '') + '</span>' +
          '<span class="site-card__desc">' + esc(it.desc || '') + '</span></a>';
      }).join('');
      return '<section class="site-group site-group--leisure" data-cat="leisure" id="g-leisure">' +
        '<h2 class="group-head"><span class="px-orb px-orb--sm orb--grape" aria-hidden="true">' +
          '<svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-cup"/></svg></span>' +
          '<span class="group-head__name">日常休闲（非游戏）</span>' +
        '<span class="group-head__count">共 ' + all.length + ' 个</span></h2>' +
        '<nav class="filter-row cat-subs cat-subs--group" data-sub-group="leisure" aria-label="日常休闲的子类">' + chips + '</nav>' +
        '<div class="site-grid" data-sub-scope="leisure">' + cards + '</div>' +
        /* 2026-11-15：删掉「不计入统计」的口径说明；整站一起算，页脚统一显示总数。 */
        '</section>';
    }

    /* 页脚那一行末尾的友情链接：config.friendLinks 里填，固定 8 个位置；
       没填的只留一个空框、不写「待补」、不替站长编网址编号码。 */
    function friendLinksHtml() {
      var list = (C.friendLinks || []).filter(function (f) { return f && f.url; }).slice(0, 8);
      if (!list.length) return '';
      var h = '<span class="pagefoot__fl">友情链接：</span>';
      list.forEach(function (f) {
        h += '<a class="pagefoot__flink" href="' + esc(f.url) + '" target="_blank" rel="noopener nofollow">' + esc(f.name || f.url) + '</a>';
      });
      return h;
    }

    /* 文章封面：先看 front matter 的 cover，没有就用正文第一张图，再没有按分类兜底 */
    function coverOf(p) {
      if (p.cover) return 'assets/posts-images/' + String(p.cover).replace(/^images\//, '');
      var m = /!\[[^\]]*\]\(([^)\s]+)/.exec(String(p.md || ''));
      if (m) {
        var src = String(m[1]).trim();
        if (/^https?:\/\//i.test(src)) return src;
        return 'assets/posts-images/' + src.replace(/^\.?\//, '').replace(/^images\//, '');
      }
      return 'assets/img/covers/' + p.cat + '.png';
    }

    /* ============ 文章首页（2026-11-07 第五轮：热门标签 + 一份按日期的清单） ============ */
    (function blogIndex() {
      /* 这个页面的产物在 /blog/index.html，回站根是 ../ */
      var root = '../';
      var use = {};
      posts.forEach(function (p) {
        (p.tags || []).forEach(function (t) {
          var e = use[t.slug] || (use[t.slug] = { name: t.name, slug: t.slug, n: 0 });
          e.n++;
        });
      });
      var hot = Object.keys(use).map(function (k) { return use[k]; })
        .sort(function (a, b) { return (b.n - a.n) || String(a.slug).localeCompare(String(b.slug)); })
        .slice(0, 6);
      var tagsHtml = hot.map(function (t) {
        return '<a class="tag-chip" href="' + root + 'blog/tag/' + t.slug + '/index.html">#' + esc(t.name) +
          ' <span class="ui">' + t.n + '</span></a>';
      }).join('');

      /* 2026-11-07 第五轮第 2 节：/blog/ 去重。
         原来是「主推大卡 + 4 个分区（各 3 篇）+ 全部文章」三处都列同一篇，
         一篇文章在一个页面上出现 3–5 次；只有 1 篇的分区看着空，「查看更多」
         点进去还是同一篇。现在只留一份清单：按日期倒序，每篇一行，
         写标题、日期、2–4 个标签、一句简介。不新写、不改写文章内容。 */
      /* 2026-11-17 文章区重做：推荐三篇改成卡片角标「先读」，不再单独开竖卡区。
         slug → 角标文字；不在这张表里的文章不挂角标。 */
      var PICK_TAGS = {
        '2026-11-02-hello': '先读',
        '2026-11-15-tools-manual': '先读',
        '2026-11-15-install-full': '先读'
      };
      /* 2026-11-22（站长点头「存档槽」风格）：卡片换成存档槽，生成函数见 saveSlot()。
         「先读」角标照旧挂在分类后面；最新一篇挂 NEW，没悬停时第一条是选中态。 */
      var items = posts.map(function (p, i) {
        return saveSlot(p, root, { flag: PICK_TAGS[p.slug], isNew: i === 0, first: i === 0 });
      }).join('\n');

      /* 2026-11-17 文章区重做：取消独立的「先读这三篇」竖卡区。
         同页原来横卡（post-card）+ 竖卡（pick-card）两种形态并存，是最显眼的排版混乱。
         现在全站文章统一竖卡两列，推荐的三篇直接在卡片上挂「先读」角标。
         .blog-picks 空壳保留，site.js 的筛选逻辑仍按它开关，不破坏其他交互。 */
      var picksBlock = '<div class="blog-picks" hidden></div>';

      /* 2026-11-12（P1-0b）：文章区顶部 3 类固定筛选条。
         每一条都是真链接（关 JS 点它跳对应的分类页）；有脚本时就地筛，不跳页。 */
      var blogFilter = '<nav class="filter-row blog-filter" aria-label="文章分类">' +
        '<a class="chip chip--teal" href="' + root + 'blog/" data-blog-cat="" aria-pressed="true">全部 ' +
        '<span class="ui">' + posts.length + '</span></a>' +
        C.postCategories.map(function (c) {
          var n = posts.filter(function (p) { return p.cat === c.id; }).length;
          return '<a class="chip chip--yellow" href="' + root + 'blog/c/' + c.id + '/"' +
            ' data-blog-cat="' + esc(c.id) + '" aria-pressed="false">' + esc(c.name) +
            ' <span class="ui">' + n + '</span></a>';
        }).join('') + '</nav>';

      /* 2026-11-17：副标题里的分类名从 config 读，加「卡带拾录」后不用再手改模板。
         只列有文章的分类，空分类不写进去（免得写成"卡带拾录 0 篇"）。 */
      var catNamesText = C.postCategories.filter(function (c) {
        return posts.filter(function (p) { return p.cat === c.id; }).length > 0;
      }).map(function (c) { return c.name; }).join('、') || '各分类';

      /* 2026-11-30（优化计划 B1）：博客列表补 ItemList，按页面展示顺序（日期倒序）
         给每篇文章的正式地址，方便搜索引擎理解这是文章清单页。 */
      var listLd = {
        '@context': 'https://schema.org', '@type': 'ItemList',
        itemListElement: posts.map(function (p, i) {
          return {
            '@type': 'ListItem', position: i + 1,
            url: C.domain + '/blog/' + p.slug + '/',
            name: p.title
          };
        })
      };

      page('blogindex', {
        POST_COUNT: posts.length,
        POST_CATS: catNamesText,
        BLOG_FILTER: blogFilter,
        BLOG_TAGS: tagsHtml,
        BLOG_PICKS: picksBlock,
        POST_ITEMS: items
      }, 'blog/index.html', {
        cat: 'blog',
        extraHead: '<script type="application/ld+json">' + JSON.stringify(listLd) + '</script>',
        title: '读档 - 装机、掌机与老游戏长文 · ' + C.siteName,
        desc: '存档点的 ' + posts.length + ' 篇文章：装机配置与硬件、掌机与模拟器、装系统教程、史低与好价、'
          + '卡带时代的老游戏' + (posts[0] ? '，最新一篇是「' + posts[0].title + '」' : '') + '。',
      });
    })();

    /* ============ 首页 ============ */
    var leisureCount = 0;
    ['film', 'music'].forEach(function (k) { leisureCount += ((C.leisure || {})[k] || []).length; });
    page('home', {
      NEW_SITES: newSitesHtml(''),
      HERO_KICKER: esc(C.siteName || C.siteNameCN || '存档点') + ' · 游戏导航',
      TAGLINE: esc(C.tagline || ''),
      HOT_WORDS: hotWordsHtml,
      /* 2026-11-07 第四轮第 2 节：原来那条「本周史低 › 打开」的小条，
         换成 PC / 任天堂 / 主机三张大卡横排。
         2026-11-09 19:40 站长反馈「史低卡是本站主打，要放在前面」：
         A-8 降成一行小字后首屏没有招牌，改回三张大卡。
         weekLinksHtml() 保留未用，需要时可以一行切回。 */
      /* 2026-11-14（方案 A）：史低卡已并进 TOOL_BANNERS（4 张一排），
         首页不再单独输出史低那一行，这里置空（weekCardsHtml 仍在分类页顶部用）。 */
      WEEK_CARDS: '',
      TOOL_BANNERS: featureStripHtml(''),
      REC_SLOTS: recSlotsHtml(),
      CAT_TOTAL: cats.length,
      SITE_COUNT: V.sites.length + leisureCount,
      /* 2026-11-15：与页脚 SITE_STAT 同口径，收录站点 + 日常休闲一起算。 */
      LEISURE_COUNT: leisureCount,
      SITE_SECTIONS: siteSections(''),
      LEISURE: leisureHtml(),
      QUICK_LINKS: quickBarHtml(),
      AD_HOME_END: adSlot('home-end'),
      SIDE_TOOLS: sideTools,
      SIDE_NOTICE: sideNotice,
      ANNOUNCE: announceBar,
      SIDE_TAGS: sideTags,
      LATEST_POSTS: posts.slice(0, 3).map(function (p) { return sidePost(p, ''); }).join(''),
      SIDE_FOLLOW: sideFollow(''),
      SIDE_AD: adSlot('home-side')
    }, 'index.html', {
      /* 首页没有所属分类，顶栏不预亮任何一个页签（P1-1，2026-11-12） */
      cat: '__none__',
      /* 2026-11-28：显式标记首页，供顶栏决定是否渲染「日常休闲」。
         不能用 cat==='__none__' 代替，其他无分类页面并不存在休闲区。 */
      home: true,
      /* 第四轮第 3 节第 6 条：主名只用中文「存档点」，SavePoint 不做主名。 */
      /* 2026-11-14（清单 11.13 第 16 条）：只补全首页 title。
         description 用 C.description 原文（比清单给的建议更准，不照单覆盖），
         其它页各有自己的 title，不动。 */
      title: SEO_META.home.title,
      desc: C.description,
      extraHead: websiteJsonLd() + orgJsonLd(),
      /* 最近访问要滤掉已下架的站，这里内联一份在架 id（约 2KB，只放 id）；
         2026-12-31：加上日常休闲的 id，最近新收里点过的休闲站才不会被当已下架滤掉。 */
      extraBody: '<script>window.SITE_IDS=' + JSON.stringify(V.sites.map(function (s) { return s.id; }).concat(leisureAdded().map(function (s) { return s.id; }))) +
        ';window.SP_WEATHER=' + JSON.stringify(C.weather).replace(/</g, '\\u003c') + ';</script>'
    });

    /* 2026-11-18：宝可梦专区——自包含静态页（35 站 <a> 全写进初始 DOM，爬虫可爬）。
       源在 src/pokemon.html（生成脚本 _生成宝可梦正式版.py），不经 page() 模板，
       自己带完整 head（SEO/canonical/og）与掌机外壳 CSS。
       2026-11-19：这页改成本地字体，引了 assets/css/font-face.css，必须带 ?v=，
       否则浏览器缓存的旧 font-face.css 会让新补的字（「棋」）继续缺字。
       2026-11-21：新增精灵球 favicon 与分享二维码（assets/img/pokeball-*.png、
       pokemon-qr.png），同样补 ?v= —— 图标一旦被浏览器缓存住，换图后不刷新看不出变化。 */
    (function () {
      var pk = text('src/pokemon.html');
      if (pk == null) { rep.errors.push('src/pokemon.html 缺失'); return; }
      pk = pk.replace(/\.\.\/assets\/css\/font-face\.css(")/g, '../assets/css/font-face.css?v=' + VERSION + '$1');
      pk = pk.replace(/\.\.\/assets\/img\/(pokeball-(?:16|32|192)\.png|pokemon-qr\.png)(?=["'])/g,
                      '../assets/img/$1?v=' + VERSION);
      out('pokemon/index.html', pk);
    })();

    /* ============ 分类落地页 ============ */
    var toolById = {};
    TOOLS.forEach(function (t) { toolById[t.id] = t; });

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
      /* 2026-11-28：「在线玩 / 云端玩」只在该分组真实存在时输出。
         以前写死两个链接，单机游戏分类已没有「网页小游戏」分组，导致 #sub-webgames 是死锚点。 */
      var gamePlayLinks = '';
      if (c.id === 'games') {
        var gameSubs = {};
        list.forEach(function (s) { gameSubs[s.sub || ''] = true; });
        var playLinks = [];
        if (gameSubs['网页小游戏']) playLinks.push('<a class="play-links__a" href="#sub-webgames">在线玩</a>');
        if (gameSubs['云玩与辅助']) playLinks.push('<a class="play-links__a" href="#sub-cloud">云端玩</a>');
        if (playLinks.length) gamePlayLinks = '<p class="play-links">' + playLinks.join('') + '</p>';
      }
      page('category', {
        CAT_NAME: esc(c.name),
        CAT_ID: esc(c.id),
        /* 书架脊标复用分类编号、图标和颜色，不另造一套视觉语言。 */
        CAT_SHELF: '<span class="category-shelf ui"><span class="category-shelf__no">书架 / ' +
          String(c.order < 10 ? '0' : '') + esc(c.order) + '</span>' +
          '<span class="px-orb px-orb--xs orb--' + esc(c.orb) + '">' +
          '<svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + esc(c.icon) + '"/></svg></span></span>',
        /* 2026-11-07 第四轮第 2 节：折扣类最前面换成 PC / 任天堂 / 主机
           三个入口卡，24 个站不动；原来的「看本周史低」小条一并去掉。 */
        CAT_WEEK: c.id === 'deals' ? weekCardsHtml(root + 'week/') : '',
        /* 2026-11-21 B 包：分类页机种格也撤了。站长原话「FC SFC 那几个按钮是模拟器不是游戏内容，
           普通玩家根本不会进去，或者进去不知道做什么」。首页机种格早在 11-09 就撤过，
           这次把「掌机复古」分类页顶部这最后一处也去掉。consoleTilesHtml() 与 consoles.json 保留，
           因为 /start/ 新手页仍按机种分段（check.cjs 的机种段落断言验的是它，不受影响）。 */
      CAT_CONSOLE_TILES: '',
        CAT_SUBS: catSubFilterHtml(c, list) + gamePlayLinks,
        CAT_SITES: sitesGridHtml(list, c, root),
        CAT_TOOLS_BLOCK: relTools.length ? catRelBlock('cat-tools', '相关工具',
          '<div class="mini-grid">\n      ' + relTools.map(function (t) {
            return '<a class="mini-tile px-frame sel" href="' + root + toolRootHref(t) + '">' +
              '<span class="px-orb px-orb--sm orb--' + t.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + t.icon + '"/></svg></span>' +
              '<span class="ui">' + esc(t.short) + '</span></a>';
          }).join('\n      ') + '\n    </div>') : '',
        CAT_POSTS_BLOCK: relPosts.length ? catRelBlock('cat-posts', '相关文章',
          '<div class="post-list post-list--compact">\n      ' +
          relPosts.map(function (p) { return postCard(p, root); }).join('\n      ') +
          '\n    </div>') : '',
        AD_CAT: adSlot('cat-intro'),
        /* 2026-11-21 深夜（站长 m12254 选 A）：分类页大标题下显示 intro。
           以前 intro 只被下面 desc 当兜底，而 SEO_META.cats 四个类目都写了 desc，
           所以四个分类页的介绍文字从来没渲染过（改它等于白改）。现在真正显示出来。
           四段已压到 50 字以内（categories.json）。为空时输出空串，不留空 <p>。 */
        CAT_INTRO: intro
          ? '    <p class="page-hero__intro">' + esc(intro) + '</p>\n'
          : ''
      }, 'c/' + c.id + '/index.html', {
        cat: c.id,
        title: (SEO_META.cats[c.id] && SEO_META.cats[c.id].title) || (c.name + '导航 · ' + C.siteName),
        desc: (SEO_META.cats[c.id] && SEO_META.cats[c.id].desc) || String(intro).slice(0, 80),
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
    /* 文章分类筛选条。2026-11-12（P1-0b）：站长定了固定 3 类
       （热门资讯 / 教学类 / 史低类），「史低类一周一期」，现在还是 0 篇——
       所以 0 篇的类也照常出现，只是标 0，不再像 2026-11-03 那样直接藏掉。 */
    function filterRow(activeCat, root) {
      var h = '<a class="chip ' + (!activeCat ? 'chip--teal' : '') + '" href="' + root + 'blog/">全部 ' +
        '<span class="ui">' + posts.length + '</span></a>';
      C.postCategories.forEach(function (c) {
        var n = posts.filter(function (p) { return p.cat === c.id; }).length;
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
        /* 2026-11-22 17:05：最后一段就是页面大标题，不再在面包屑里重复 */
        crumbList = crumbList.slice(0, -1);
        var crumb = crumbList.map(function (c, i) {
          var last = false; /* 留下的都是上级，全部写成链接 */
          if (last) return '<span aria-current="page">' + esc(c.name) + '</span>';
          return '<a href="' + root + c.href + '">' + esc(c.name) + '</a>';
        }).join(' <span aria-hidden="true">›</span> ');
        var meta = opts.meta || {};
        var empty = !chunk.length ? '<p class="spec-note list-empty">' + esc(meta.empty || '这个分类下还没有文章。') + '</p>' : '';
        var pageTitle = opts.seoTitle || opts.title;
        var pageDesc = opts.desc;
        /* 2026-12-15：第 2 页起标题、描述要和第 1 页不一样，否则必应报「标题/描述重复」。
           标题加「第 N 页」，描述改成「第 N 页：分类名 + 本页前几篇」，两者都带上本页独有信息。 */
        if (pg > 1) {
          pageTitle += ' · 第 ' + pg + ' 页';
          var pick = chunk.slice(0, 3).map(function (p) {
            return p.title.length > 16 ? p.title.slice(0, 16) + '…' : p.title;
          }).join('、');
          pageDesc = '第 ' + pg + ' 页：' + opts.title + '的往期文章，包括「' + pick + '」等 ' + list.length +
            ' 篇，按发布时间倒序排列，点标题看全文。';
          if (pageDesc.length > 118) pageDesc = pageDesc.slice(0, 117) + '…';
        }
        page('list', {
          LIST_TITLE: esc(opts.title),
          LIST_CRUMB: crumb,
          POST_COUNT: String(list.length),
          LIST_FILTER: filterRow(opts.cat, root),
          LIST_INTRO: meta.intro ? '<p class="page-hero__intro">' + esc(meta.intro) + '</p>' : '',
          LIST_EMPTY: empty,
          LIST_LINKS: empty && meta.links ? '<nav class="list-empty__links" aria-label="相关入口">' + meta.links.map(function (l) {
            return '<a class="chip chip--teal" href="' + root + esc(l.href) + '">' + esc(l.label) + ' ›</a>';
          }).join('') + '</nav>' : '',
          /* 2026-11-22（存档槽）：分类 / 标签页也用存档槽；每页第一条是默认选中态 */
          POST_ITEMS: chunk.map(function (p, i) { return saveSlot(p, root, { first: i === 0, isNew: p === posts[0] }); }).join('\n'),
          PAGER: pagerHtml(pg, totalPages, opts.base, root)
        }, path, {
          /* 2026-11-22：seoTitle 有值就用它（已含关键词），没有才回落到「名字 · 站点名」 */
          title: pageTitle + ' · ' + C.siteName,
          desc: pageDesc,
          /* 文章分类 / 标签页都属于文章区：顶栏只能亮「文章」，不能回退到第一个站点类目。 */
          cat: 'blog',
          noindex: opts.noindex || false,
          extraHead: crumbJsonLd(opts.ld)
        });
      }
    }

    /* 2026-11-05 第二轮第 18 条：文章首页改成分区排版，由上面的 blogIndex() 生成，
       这里不再走旧的列表页模板（否则会把 blog/index.html 覆盖回旧的「一长列」）。 */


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
      var pcSeo = POST_CAT_SEO[pc.id];
      emitList({
        list: list, base: 'blog/c/' + pc.id + '/', cat: pc.id, title: pc.name,
        meta: POST_CAT_META[pc.id],
        crumbs: [{ name: '首页', href: 'index.html' }, { name: '读档', href: 'blog/' }, { name: pc.name }],
        seoTitle: pcSeo ? pcSeo.t : '',
        desc: (pcSeo && pcSeo.d) || listDesc('「' + pc.name + '」分类的', list),
        /* 2026-11-03：只有 0–1 篇的文章分类页是薄页，别让搜索引擎收。 */
        noindex: list.length < 2,
        ld: [{ name: '首页', url: C.domain + '/' }, { name: '读档', url: C.domain + '/blog/' }, { name: pc.name, url: C.domain + '/blog/c/' + pc.id + '/' }]
      });
    });

    var tagSlugs = {};
    posts.forEach(function (p) { p.tags.forEach(function (t) { (tagSlugs[t.slug] = tagSlugs[t.slug] || { name: t.name, list: [] }).list.push(p); }); });
    Object.keys(tagSlugs).sort().forEach(function (slug) {
      var t = tagSlugs[slug];
      var thin = t.list.length < 2;
        var tagSeo = TAG_SEO[slug];
      emitList({
        list: t.list, base: 'blog/tag/' + slug + '/', cat: '', title: '标签：' + t.name,
        crumbs: [{ name: '首页', href: 'index.html' }, { name: '读档', href: 'blog/' }, { name: t.name }],
        seoTitle: tagSeo ? ('「' + t.name + '」' + tagSeo.t) : '',
        desc: (tagSeo && tagSeo.d) || listDesc('标签「' + t.name + '」下的', t.list),
        noindex: thin,
        ld: [{ name: '首页', url: C.domain + '/' }, { name: '读档', url: C.domain + '/blog/' }, { name: t.name, url: C.domain + '/blog/tag/' + slug + '/' }]
      });
    });

    /* ============ 文章正文图片尺寸（2026-11-21，SEO A2） ============
       图片不写 width/height，浏览器要等下载完才知道多高，正文会往下跳（CLS）。
       markdown 里写尺寸太啰嗦、也容易和真图对不上，所以构建时把
       content/blog/images/ 下每张图的真实尺寸读出来，传给 md.js 渲染时补上。
       只认 PNG / WebP / JPEG 三种（站里就这三种），读不出就是 null，不瞎猜。 */
    function imgPixels(buf) {
      if (!buf || buf.length < 24) return null;
      /* 图片进来是 Uint8Array（build.cjs 用 fs.readFileSync 读成 Uint8Array），
         没有 Buffer 的 readUIntXX 方法，这里自己按字节拼，别依赖 Node 的 Buffer。 */
      var u8 = function (i) { return buf[i] & 0xFF; };
      var be16 = function (i) { return (u8(i) << 8) | u8(i + 1); };
      var be32 = function (i) { return ((u8(i) << 24) >>> 0) + ((u8(i + 1) << 16) | (u8(i + 2) << 8) | u8(i + 3)); };
      var le16 = function (i) { return u8(i) | (u8(i + 1) << 8); };
      var le24 = function (i) { return u8(i) | (u8(i + 1) << 8) | (u8(i + 2) << 16); };
      var le32 = function (i) { return (u8(i) | (u8(i + 1) << 8) | (u8(i + 2) << 16)) + ((u8(i + 3) << 24) >>> 0); };
      var ascii = function (a, b) {
        var s = '';
        for (var i = a; i < b && i < buf.length; i++) s += String.fromCharCode(u8(i));
        return s;
      };
      /* PNG：89 50 4E 47，IHDR 的宽高在 16..24 */
      if (u8(0) === 0x89 && u8(1) === 0x50 && u8(2) === 0x4E && u8(3) === 0x47) {
        return [be32(16), be32(20)];
      }
      /* WebP：RIFF....WEBP，三种块格式 */
      if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
        var fmt = ascii(12, 16);
        if (fmt === 'VP8 ') {
          return [le16(26) & 0x3FFF, le16(28) & 0x3FFF];
        }
        if (fmt === 'VP8L') {
          var b = le32(21);
          return [(b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1];
        }
        if (fmt === 'VP8X') {
          return [le24(24) + 1, le24(27) + 1];
        }
        return null;
      }
      /* JPEG：扫 SOFn 段 */
      if (u8(0) === 0xFF && u8(1) === 0xD8) {
        var i = 2;
        while (i + 9 < buf.length) {
          if (u8(i) !== 0xFF) { i++; continue; }
          var mk = u8(i + 1);
          if (mk === 0xD8 || mk === 0xD9 || (mk >= 0xD0 && mk <= 0xD7) || mk === 0xFF) { i += 2; continue; }
          var seg = be16(i + 2);
          if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) {
            return [be16(i + 7), be16(i + 5)];
          }
          i += 2 + seg;
        }
        return null;
      }
      return null;
    }
    var IMG_SIZE = {};
    Object.keys(file).forEach(function (p) {
      if (!/^content\/blog\/images\//.test(p)) return;
      if (!isBin(file[p])) return;
      var px = imgPixels(file[p]);
      if (px && px[0] > 0 && px[1] > 0) {
        IMG_SIZE[p.replace(/^content\/blog\/images\//, '')] = px;
      }
    });
    /* 有图读不出尺寸就报出来：不是错，但说明这张图不会带宽高（多半是格式不认识） */
    Object.keys(file).forEach(function (p) {
      if (!/^content\/blog\/images\//.test(p)) return;
      if (!isBin(file[p])) return;
      if (!IMG_SIZE[p.replace(/^content\/blog\/images\//, '')]) {
        rep.warnings.push('读不出尺寸，正文里不会带 width/height：' + p);
      }
    });
    /* ============ 文章页 ============ */
    posts.forEach(function (p, idx) {
      var root = '../../';
      /* 2026-11-12（P1-0b）：文章分类并成 3 类，site 并入教学类（guide）。
         资讯类仍然不许塞推广框。 */
      var isNews = p.cat === 'news';
      var bodyMd = p.md;
      /* 2026-11-22 17:15（站长）：news 改名「硬件观察」，以后也放配置单，
         取消「不许放推广框」和「评价性用词」两条限制。isNews 变量保留不再使用。 */
      var body = MD.toHtml(bodyMd, { imagePrefix: '../../assets/posts-images/', products: p.ads, imgSize: IMG_SIZE });
      /* 目录直接取 Markdown 渲染后的 h2 与 id：锚点和正文永远一致，关脚本也能跳转。
         标题仅去掉行内标签，不另造 slug；短文的空状态由模板与样式处理。 */
      var toc = [], tocMatch;
      var tocRe = /<h2\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g;
      while ((tocMatch = tocRe.exec(body))) {
        var tocText = tocMatch[2].replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
        toc.push({ id: tocMatch[1], text: tocText });
      }
      var mins = readingMinutes(bodyMd);
      var cover = p.cover ? ('../../assets/posts-images/' + p.cover.replace(/^images\//, '')) : ('../../assets/img/covers/' + p.cat + '.png');
      var rel = relatedPosts(p, 3);
      var relCats = cats.filter(function (c) { return (c.postCats || []).indexOf(p.cat) > -1; }).slice(0, 2);
      var catLinks = relCats.map(function (c) {
        return '<a class="mini-tile px-frame sel" href="' + root + 'c/' + c.id + '/">' +
          '<span class="px-orb px-orb--sm orb--' + c.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + c.icon + '"/></svg></span>' +
          '<span class="ui">' + esc(c.name) + '导航</span></a>';
      }).join('');
      /* 2026-11-24（站长）：不公开作者署名，结构化数据也不再输出 author。 */
      var ld = { '@context': 'https://schema.org', '@type': 'Article', headline: p.title, datePublished: p.date, dateModified: postMod(p), image: [C.domain + cover.replace(/^\.\.\/\.\.\//, '/')], publisher: { '@type': 'Organization', name: C.siteName }, mainEntityOfPage: C.domain + '/blog/' + p.slug + '/' };
      /* 好价文超过两天自动标为历史快照：价格有时效，文章变多后不能靠人工逐篇记得加提醒。
         用发布日期而不是更新时间，避免只改错别字就把旧价格重新冒充现价。 */
      var published = dayNum(p.date), now = dayNum(today());
      /* 2026-12-08：时间表/教程类好价文没有实时价格，挂「历史价格快照」会误导。
         不加 frontmatter 字段（md.js 未必读新键），用 slug 黑名单一行排除。 */
      var SNAPSHOT_OPT_OUT = { '2026-12-04-epic-giveaway': true };
      var snapshotNotice = !SNAPSHOT_OPT_OUT[p.slug] && p.cat === 'deals' && isFinite(published) && isFinite(now) && now - published > 2
        ? '<aside class="post-notice" data-deal-snapshot aria-label="价格时效提醒">' +
          '<span class="post-notice__tag">历史价格快照</span>' +
          '<p>本文记录 <time datetime="' + esc(p.date) + '">' + esc(p.date) + '</time> 的价格，部分折扣可能已经结束。</p>' +
          (isNsSeriesPost(p)
            ? '<a href="' + root + 'week/ns/?from=snapshot">看最新 Switch 史低汇总 ›</a></aside>'
            : '<a href="' + root + 'blog/c/deals/">看最新好价 ›</a></aside>')
        : '';
      page('post', {
        POST_TITLE: esc(p.title),
        POST_CAT: p.cat, POST_CAT_NAME: esc(p.catName),
        POST_DATE: esc(p.date),
        POST_MINS: String(mins),
        POST_SLOT: slotInfo(p).no,
        /* 2026-11-22 17:05（站长：标题附近小字太多）：和分类同名的标签不再显示（分类已在面包屑里）；
           一个标签都不剩时连前面的分隔点一起省掉。 */
        POST_TAGS: (function () {
          var tl = p.tags.filter(function (t) { return t.name !== p.catName; });
          if (!tl.length) return '';
          return '<span class="dot" aria-hidden="true">·</span>' + tl.map(function (t) { return '<a href="' + root + 'blog/tag/' + t.slug + '/">#' + esc(t.name) + '</a>'; }).join(' ');
        })(),
        POST_COVER: cover,
        POST_LAYOUT_CLASS: p.layout === 'compact' ? ' post--compact' : '',
        POST_BODY: snapshotNotice + body,
        POST_TOC_COUNT: String(toc.length),
        POST_TOC: toc.length ? '<ol class="post-toc__list">' + toc.map(function (h, n) {
          return '<li><a href="#' + esc(h.id) + '" data-toc-link><span class="post-toc__no ui">' +
            (n < 9 ? '0' : '') + (n + 1) + '</span><span>' + esc(h.text) + '</span></a></li>';
        }).join('') + '</ol>' : '<p class="post-toc__empty ui">本文没有分节标题，可直接阅读。</p>',
        POST_AD: (p.ads && p.cat !== 'site') ? adSlot('post-end') : '',
        POST_NAV: (function () {
          var older = posts[idx + 1], newer = posts[idx - 1], h = '';
          /* 2026-11-22（存档槽）：左边放更早的存档、右边放更新的存档，和编号顺序一致 */
          if (older) h += '<a class="px-frame sel page-nav__older" href="' + root + 'blog/' + older.slug + '/"><span class="dir">◀ 存档 ' + slotInfo(older).no + '</span><span class="to">' + esc(older.title) + '</span></a>';
          if (newer) h += '<a class="px-frame sel page-nav__newer" href="' + root + 'blog/' + newer.slug + '/"><span class="dir">存档 ' + slotInfo(newer).no + ' ▶</span><span class="to">' + esc(newer.title) + '</span></a>';
          return h;
        })(),
        POST_RELATED: rel.map(function (q) { return postCard(q, root, { noSummary: true }); }).join('\n') || '<p class="spec-note">还没有相关文章。</p>',
        POST_SERIES: nsSeriesBlock(p, root),
        POST_LINKS: catLinks + '<a class="mini-tile px-frame sel" href="' + root + 'tools/"><span class="px-orb px-orb--sm orb--mint"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-calc"/></svg></span><span class="ui">全部工具</span></a>'
      }, 'blog/' + p.slug + '/index.html', {
        /* 2026-11-12（P1-1 收尾）：文章页亮「文章」，不亮第一个分类 */
        cat: 'blog',
        title: p.title + ' · ' + C.siteName,
        desc: p.summary || C.description.slice(0, 80),
        ogTitle: p.title, ogType: 'article',
        /* 2026-11-21（SEO A3）：og:image 用这篇文章自己的封面。
           以前全站共用一张 og-default.png，分享到微信/微博只显示通用图。 */
        ogImage: C.domain + cover.replace(/^\.\.\/\.\.\//, '/'),
        extraHead: '<script type="application/ld+json">' + JSON.stringify(ld) + '</script>' +
          crumbJsonLd([
            { name: '首页', url: C.domain + '/' }, { name: '读档', url: C.domain + '/blog/' },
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
        /* 2026-11-12（P1-1 收尾）：附属页不属于任何分类，顶栏一个都不亮 */
        cat: '__none__',
        title: (parsed.meta.title || pg.title) + ' · ' + C.siteName,
        desc: parsed.meta.summary || (C.siteName + ' · ' + pg.title),
        /* 2026-12-01：favs 还是空页，noindex；等有内容再去掉这个标记。 */
        noindex: pg.noindex || false,
        extraHead: crumbJsonLd([{ name: '首页', url: C.domain + '/' }, { name: parsed.meta.title || pg.title, url: C.domain + '/' + pg.slug + '/' }])
      });
    });

    /* ============ 工具 ============ */
    /* 2026-11-15：图鉴现在是注册表第 6 个工具，但它的入口卡仍用这张专用大卡
       （简介是 dexBriefShort() 的短句，避免逐代只数被 4 行截断）。
       所以下面生成普通工具卡时要跳过 standalone 项，不然 /tools/ 会出现两张图鉴卡。 */
    var dexEntryCard = DEX_LIST.length
      ? '<a class="tool-card tool-card--big px-frame sel" href="../dex/">' +
        '<span class="px-orb orb--coral"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-book"/></svg></span>' +
        '<span class="tool-card__body"><span class="tool-card__title">宝可梦图鉴</span>' +
        '<span class="tool-card__desc">' + dexBriefShort() + '：属性、种族值、特性、进化链、招式表，每只一个独立页面。</span>' +
        '<span class="tool-card__go" aria-hidden="true">打开 ›</span></span></a>'
      : '';
    /* 2026-12-01 站长：宝可梦专区从首页迁到工具页，挨着图鉴放。
       它是站内专题导航（同人游戏），不是计算类小工具，卡片标题带「专题」区分。 */
    var pokemonCard = '<a class="tool-card tool-card--big px-frame sel" href="../pokemon/">' +
      '<span class="px-orb orb--grape"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-gb"/></svg></span>' +
      '<span class="tool-card__body"><span class="tool-card__title">宝可梦专区 · 专题</span>' +
      '<span class="tool-card__desc">非官方同人游戏导航：浏览器直玩、下载玩、在线对战，配本站 1025 只图鉴入口。只放官方链接。</span>' +
      '<span class="tool-card__go" aria-hidden="true">打开 ›</span></span></a>';
    var toolCards = ordinaryTools().map(function (t) {
      return '<a class="tool-card tool-card--big px-frame sel" href="../tools/' + t.id + '/">' +
        '<span class="px-orb orb--' + t.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + t.icon + '"/></svg></span>' +
        '<span class="tool-card__body"><span class="tool-card__title">' + esc(t.title) + '</span>' +
        '<span class="tool-card__desc">' + esc(t.desc) + '</span>' +
        '<span class="tool-card__go" aria-hidden="true">打开 ›</span></span></a>';
    }).join('\n');
    /* 2026-11-05（MUSE 第 4 节）：站外专业工具 10 条，本站不重做，点了直接过去 */
    var proCards = PRO_TOOLS.map(function (p) {
      return '<a class="tool-card tool-card--mini px-frame sel" href="' + esc(p.url) + '" target="_blank" rel="noopener nofollow">' +
        '<span class="px-orb px-orb--sm orb--sky"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-bag"/></svg></span>' +
        '<span class="tool-card__body"><span class="tool-card__title">' + esc(p.name) + '</span>' +
        '<span class="tool-card__desc">' + esc(p.desc || '') + '</span></span>' +
        '<span class="tool-card__go" aria-hidden="true">去看 ↗</span></a>';
    }).join('\n');

    /* 2026-12-03：工具页补 ItemList 结构化数据。只列页内的站内工具卡
       （图鉴、专区、五个普通工具），站外专业工具带 nofollow，不进列表。 */
    var toolsLdItems = [];
    if (DEX_LIST.length) toolsLdItems.push({ name: '宝可梦图鉴', url: C.domain + '/dex/' });
    toolsLdItems.push({ name: '宝可梦专区', url: C.domain + '/pokemon/' });
    ordinaryTools().forEach(function (t) {
      toolsLdItems.push({ name: t.title, url: C.domain + '/tools/' + t.id + '/' });
    });
    var toolsLd = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: '站内工具',
      itemListElement: toolsLdItems.map(function (x, i) {
        return { '@type': 'ListItem', position: i + 1, name: x.name, url: x.url };
      })
    };

    page('tools', { TOOL_CARDS: dexEntryCard + pokemonCard + toolCards, PRO_CARDS: proCards }, 'tools/index.html', {
      cat: '__none__',
      /* 2026-11-09 21:00：原来叫「装机工具」，和顶栏的 hardware 类目同名，
         搜进来的人以为这一页只讲装机。这一页其实是六个工具的总入口。
         2026-12-01：多了宝可梦专区专题卡，标题和描述补上，别只写六个工具。 */
      title: '站内工具 - 装机向导、掌机数据库与宝可梦专区 · ' + C.siteName,
      desc: '六个站长自己写的小工具：装机向导算配置单与电源瓦数、' + HH_N + ' 台掌机参数对比、'
        + 'PPI 与点距计算、手柄与键盘鼠标测试、宝可梦图鉴；外加一个宝可梦同人游戏专题。'
        + '全部在浏览器里跑，数据不上传。',
      extraHead: '<script type="application/ld+json">' + JSON.stringify(toolsLd) + '</script>'
    });

    /* 2026-11-23：内联数据按需注入。
       以前 hwScript 是「HW_DATA 和 HH_DATA 一股脑塞进每个工具页」，
       而实测五个用得上数据的页面里，handheld.js 只要 HH_DATA、
       装机向导那六个脚本只要 HW_DATA、key/pad/screen 两个都不要。
       一份 231,552 B 乘五页 = 1,157,760 B，其中 926,208 B（904 KB）是白塞的：
       /tools/key/ /tools/pad/ /tools/screen/ 各背 231 KB 死在首屏前，
       掌机页白背 HW_DATA 27 KB，装机向导页白背 HH_DATA 204 KB。
       现在从页面自己引的脚本反查用得上哪个，再决定塞什么。
       注意：反查的是 src/js/tools/*.js 原文里有没有 HW_DATA / HH_DATA 字样，
       以后新脚本换了变量名要同步这条，check.cjs 有一条断言盯着三页不许再出现。 */
    /* 2026-11-30（P1-3 HTML 瘦身）：掌机全库改为外部版本化脚本。
       完整 data/handhelds.json 仍作为资料源保留；这里只投影 handheld.js 实际读取的字段，
       price / source 与顶层 sources 不参与当前列表、详情或对比渲染；note 已加入详情展示。
       defer 数据脚本排在页面自己的 defer 脚本之前，执行顺序不变，无脚本兜底也不变。
       数据 URL 单独按投影内容取版本，月度补录不会沿用旧缓存，也不牵动全站 ?v=。 */
    var HH_TOOL_FIELDS = ['id', 'name', 'vendor', 'released', 'verified', 'soc', 'ram', 'screen',
      'resolution', 'battery', 'os', 'url', 'form', 'cfw', 'img', 'weight', 'dimensions',
      'panel', 'refresh', 'storage', 'hall', 'wifi', 'frozen', 'announced', 'status', 'note'];
    function handheldToolPayload() {
      return {
        handhelds: (HH.handhelds || []).map(function (h) {
          var row = {};
          HH_TOOL_FIELDS.forEach(function (k) {
            if (Object.prototype.hasOwnProperty.call(h, k)) row[k] = h[k];
          });
          return row;
        })
      };
    }
    function toolDataScript(tpl) {
      var names = [];
      String(tpl).replace(/assets\/js\/tools\/([a-z0-9-]+)\.js/g, function (m, n) { names.push(n); return m; });
      var needHW = false, needHH = false;
      names.forEach(function (n) {
        var js = text('src/js/tools/' + n + '.js');
        if (js == null) return;
        if (js.indexOf('HW_DATA') > -1) needHW = true;
        if (js.indexOf('HH_DATA') > -1) needHH = true;
      });
      var parts = [];
      if (needHW) parts.push('<script>window.HW_DATA=' + JSON.stringify(HW) + ';</script>');
      if (needHH) {
        var payload = handheldToolPayload();
        var payloadText = JSON.stringify(payload).replace(/</g, '\\u003c')
          .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        var payloadVersion = hashStr(payloadText).toString(36);
        out('assets/data/handhelds.js', '/* 由 tools/build.js 从 data/handhelds.json 投影生成，不要手改。 */\n' +
          'window.HH_DATA=' + payloadText + ';\n');
        parts.push('<script src="../../assets/data/handhelds.js?v=' + payloadVersion + '" defer></script>');
      }
      return parts.join('');
    }
    /* 2026-12-08：掌机页补可被搜索引擎读到的静态内容。
       列表与对比全由 JS 注入，爬虫拿到的 HTML 里一台机型名都没有；这里补
       收库说明、2026 新机速览表、常见问题三段静态文本。完整 357 台仍走
       外部数据脚本，不让 A6 的 HTML 瘦身白做；台数从数据现算，不写死。 */
    function handheldLibraryHtml() {
      var all = HH.handhelds || [];
      var live = all.filter(function (h) { return h.frozen === false; });
      var old = all.filter(function (h) { return h.frozen !== false; });
      var statusText = { released: '已发售', preorder: '预售', announced: '已官宣', watch: '观察' };
      var fresh = all.filter(function (h) {
        return h.frozen === false && /^2026/.test(String(h.released || ''));
      }).sort(function (a, b) {
        return String(b.released).localeCompare(String(a.released)) ||
          String(a.name).localeCompare(String(b.name));
      });
      var rows = fresh.map(function (h) {
        return '<tr><td>' + esc(h.name) + '</td>'
          + '<td>' + esc(String(h.released || '').replace('-', '.')) + '</td>'
          + '<td>' + esc(h.soc || '—') + '</td><td>' + esc(h.screen || '—') + '</td>'
          + '<td>' + esc(h.resolution || '—') + '</td>'
          + '<td>' + (statusText[h.status] ? '<span class="tag">' + esc(statusText[h.status]) + '</span>' : '—') + '</td></tr>';
      }).join('\n');
      return '<div class="prose hh-library">'
        + '<h2>这个库收什么</h2>'
        + '<p>收 ' + all.length + ' 台开源、安卓与 Windows 掌机：' + live.length
        + ' 台当前维护（继续补参数），' + old.length + ' 台老型号（资料冻结，仍可参与对比）。'
        + '按屏幕比例、平台、机身方向和可刷固件筛，按像素密度、屏幕尺寸或上市年份排序；上市状态单独标注，'
        + '「已发售」不表示实时有货。规格以厂商页面为准，没公布的一律写「—」，不猜。</p>'
        + '<h2>2026 年新机速览</h2>'
        + '<p>今年上市的 ' + fresh.length + ' 台，按上市时间倒序。完整参数（重量、电池、PPI、'
        + '可刷固件）在上面工具里点机型查看。</p>'
        + '<div class="table-wrap"><table>'
        + '<thead><tr><th>型号</th><th>上市</th><th>芯片</th><th>屏幕</th><th>分辨率</th><th>状态</th></tr></thead>'
        + '<tbody>\n' + rows + '\n</tbody></table></div>'
        + '<p class="table-swipe-hint">← 左右滑动查看完整表格 →</p>'
        + '<h2>常见问题</h2>'
        + '<h3>开源掌机、安卓掌机和 Windows 掌机怎么选？</h3>'
        + '<p>先看主要跑什么机种。PS1 及以下，四核 A53 那一档就够；PSP 要 A55 一档，'
        + 'PS2 和 GameCube 看具体机型的实测帧数。屏幕比例同样按用途定：4:3 适合 16 位机，'
        + '3:2 刚好铺满 GBA，16:9 留给 PSP 和串流。Windows 掌机跑的是 PC 游戏和 Steam 库，'
        + '性能与价格高一档，体积、重量和续航也要一并算进去，这批 Linux / 安卓第三方固件名单不适用于它们。</p>'
        + '<h3>「当前维护 / 老型号」是什么意思？</h3>'
        + '<p>只表示资料是否继续更新，与能不能买到无关。老型号的参数不再逐月复核，但保留在库里，'
        + '照样能搜、能对比。</p>'
        + '<h3>这里为什么不标价格？</h3>'
        + '<p>价格每天都在变，同一台机在官方店、第三方店、预售期和日常期都不一样，存下来很快就成了旧数。'
        + '站内不存价格，下单前以店铺实时价为准。「预售」「已官宣」不代表已经开卖。</p>'
        + '<h3>为什么有的机型没有固件？</h3>'
        + '<p>厂商页面没写的就不填，宁缺毋假。第三方固件只列逐台核实过的型号，还没核对到或名单里没匹配的，'
        + '分别显示「未收录」和「—」；Windows 掌机不套用这批 Linux / 安卓固件名单，页面显示「不适用」。'
        + '想看这代硬件往哪走，可以读<a href="../../blog/2026-11-04-handheld-trend/">《2026 年的开源掌机，硬件在往哪走》</a>；'
        + 'H700 机型怎么挑系统，看<a href="../../blog/2026-11-26-h700-system-map/">《H700 系统地图》</a>。</p>'
        + '</div>';
    }

    /* 常见问题同时用于可见正文与 FAQPage 结构化数据，避免两处文案分叉。 */
    function buildFaqItems() {
      var PSU = HW.psuRule || {};
      var mon = Math.round((typeof (HW.budgetMeta || {}).monitorShare === 'number' ? HW.budgetMeta.monitorShare : 0.18) * 100);
      return [
        ['装机预算怎么分才合理？',
          '先定用途再定比例：网游电竞约四成预算给显卡；3A 大作显卡到 46%；办公学习把更多钱留给内存与固态；AI 与剪辑内存建议 32GB 起步。显示器与外设按总预算另留 ' + mon + '%，已有就不用留。比例只决定钱花在哪儿，具体型号按当时成交价选。'],
        ['电源瓦数怎么估？',
          '本站公式：CPU 标称功耗 × ' + (PSU.cpuBoost || 1.25) + ' + 显卡标称功耗 + 主板 ' + (PSU.mbW || 40) + 'W + 每条内存 ' + (PSU.ramW || 3) + 'W + 每块固态 ' + (PSU.ssdW || 5) + 'W + 每块机械 ' + (PSU.hddW || 9) + 'W + 每个风扇 ' + (PSU.fanW || 5) + 'W，一体水冷再加 ' + (PSU.aioW || 15) + 'W；合计乘 ' + (PSU.factor || 1.5) + ' 向上取整到 ' + (PSU.step || 50) + 'W，最低 ' + (PSU.minW || 400) + 'W。显卡厂商给了整机建议功率时，取两者更大值。'],
        ['内存买 16GB 还是 32GB？',
          '打网游、日常办公 16GB 够用；3A 大作、直播多开建议 32GB；剪辑、虚拟机与本地 AI 建议 32GB 起步。按主板是 DDR4 还是 DDR5 选对应套条，两条成套的双通道比单条、混插更稳。频率上，DDR5 平台优先 6000 套条，预算紧选 5600 也能用；DDR4 平台 3200 日常够用，3600 略好，按差价选就行。'],
        ['二手配件能不能买？',
          'CPU、显卡、内存可以考虑二手，收货前确认无维修、能点亮、有测试记录；电源、固态与散热不建议捡太旧的，电容老化与写入寿命看不到。DDR3 平台和矿卡只适合千元档练手。'],
        ['装完点不亮，先查什么？',
          '先查供电：24pin、CPU 供电、显卡供电是否插紧；再看内存是否插到底，单条轮流换槽试；然后看主板自检灯或蜂鸣器代码，对照主板说明书查含义。全程断电后再插拔，不要带电操作。']
      ];
    }

    /* 2026-12-08：装机页补可被搜索引擎读到的静态内容。
       与掌机页同一思路：交互全部由 JS 渲染，爬虫拿到的 HTML 里没有一个型号名。
       这里从同一份 data/hardware.json 现算三块静态内容——预算比例表、
       CPU/GPU 天梯速览、常见问题，型号与占比都不手抄。 */
    function buildGuideHtml() {
      var rules = HW.budgetRules || {};
      var meta = HW.budgetMeta || {};
      var PART_LABEL = { cpu: 'CPU', gpu: '显卡', mb: '主板', ram: '内存', ssd: '硬盘', psu: '电源', 'case': '机箱与散热' };
      var PART_ORDER = ['cpu', 'gpu', 'mb', 'ram', 'ssd', 'psu', 'case'];
      var TIER_LABEL = { T1: '入门', T2: '主流入门', T3: '主流', T4: '中端', T5: '中高', T6: '高', T7: '旗舰', T8: '顶配' };
      var cpus = HW.cpus || [], gpus = HW.gpus || [];
      var mon = Math.round((typeof meta.monitorShare === 'number' ? meta.monitorShare : 0.18) * 100);
      var bRows = Object.keys(rules).filter(function (k) { return rules[k] && typeof rules[k] === 'object'; }).map(function (k) {
        var r = rules[k];
        return '<tr><th scope="row">' + esc(r.label || k) + '</th>' + PART_ORDER.map(function (x) {
          return '<td>' + (typeof r[x] === 'number' ? Math.round(r[x] * 100) + '%' : '—') + '</td>';
        }).join('') + '</tr>';
      }).join('\n');

      function tierRows(list, isCpu) {
        return list.map(function (x) {
          return '<tr><td>' + esc(x.tier + ' · ' + (TIER_LABEL[x.tier] || '')) + '</td>'
            + '<td>' + esc(x.name) + '</td>'
            + '<td>' + esc(isCpu ? (x.socket || '—') : (x.vram ? x.vram + ' GB' : '—')) + '</td>'
            + '<td>' + (x.tdp ? x.tdp + ' W' : '—') + '</td>'
            + (isCpu ? '' : '<td>' + (x.psuRec ? '≥ ' + x.psuRec + ' W' : '—') + '</td>')
            + '</tr>';
        }).join('\n');
      }

      var faq = buildFaqItems();

      /* 2026-12-19：来源与核对覆盖数从 hardware.json 现算，不手抄。 */
      function provStats(list) {
        var src = 0, ver = 0, latest = '';
        list.forEach(function (x) {
          if (/^https?:\/\//i.test(String(x && x.source || ''))) src++;
          var v = String((x && x.verified) || '').trim();
          if (/^\d{4}-\d{2}(?:-\d{2})?$/.test(v)) { ver++; if (v > latest) latest = v; }
        });
        return { total: list.length, src: src, ver: ver, latest: latest };
      }
      var cpuProv = provStats(cpus), gpuProv = provStats(gpus);
      var extraSpecific = 0, extraVerified = 0, extraLatest = '';
      ['psu', 'coolers', 'cases'].forEach(function (k) {
        (HW[k] || []).forEach(function (x) {
          if (!x || x.specific !== true) return;
          extraSpecific++;
          var v = String(x.physicalVerified || '').trim();
          if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { extraVerified++; if (v > extraLatest) extraLatest = v; }
        });
      });
      function provSentence(st) {
        return (st.src === st.total ? '每条都附厂商官方来源链接' : '其中 ' + st.src + ' 条附厂商官方来源链接')
          + '，' + st.ver + ' 条已对照来源页核对过站内数值'
          + (st.latest ? '（最新 ' + st.latest + '）' : '') + '，其余 ' + (st.total - st.ver) + ' 条尚未逐条复核。';
      }

      return '<div class="prose build-library">'
        + '<h2>预算比例一览</h2>'
        + '<p>下表是装机向导使用的预算比例（公开装机经验的常用值），每个用途 7 项合计 100%，按主机预算计算；'
        + '整机总预算再按 ' + mon + '% 预留显示器与外设。比例只决定钱花在哪儿，不指定型号与容量，'
        + '预算范围 ' + (meta.minTotal || 800) + '–' + (meta.maxTotal || 50000) + ' 元。</p>'
        + '<div class="table-wrap build-wide"><table>'
        + '<thead><tr><th>用途</th>' + PART_ORDER.map(function (k) { return '<th>' + PART_LABEL[k] + '</th>'; }).join('') + '</tr></thead>'
        + '<tbody>\n' + bRows + '\n</tbody></table></div>'
        + '<p class="table-swipe-hint">← 左右滑动查看完整表格 →</p>'
        + '<p class="spec-note">「千元二手机」按二手整机算，显卡占四成；显示器外设已有的话，这 ' + mon + '% 可以省下。</p>'

        + '<h2>CPU 天梯速览</h2>'
        + '<p>收 ' + cpus.length + ' 颗桌面 CPU，按本站人工划分的 8 档排列。接口决定能装哪种主板，'
        + '标称功耗取厂商标称值；带「二手」字样的按二手价考虑。' + provSentence(cpuProv)
        + '完整天梯与搜索在页面上的工具里。</p>'
        + '<div class="table-wrap"><table>'
        + '<thead><tr><th>档位</th><th>型号</th><th>接口</th><th>标称功耗</th></tr></thead>'
        + '<tbody>\n' + tierRows(cpus, true) + '\n</tbody></table></div>'
        + '<p class="table-swipe-hint">← 左右滑动查看完整表格 →</p>'

        + '<h2>显卡天梯速览</h2>'
        + '<p>收 ' + gpus.length + ' 张桌面显卡，按档位排列。显存与标称功耗取厂商公开规格；'
        + '「建议电源」是显卡厂商公开的整机电源建议，没给过官方数字的留「—」，由本站公式估算。' + provSentence(gpuProv) + '</p>'
        + '<div class="table-wrap"><table>'
        + '<thead><tr><th>档位</th><th>显卡</th><th>显存</th><th>标称功耗</th><th>建议电源</th></tr></thead>'
        + '<tbody>\n' + tierRows(gpus, false) + '\n</tbody></table></div>'
        + '<p class="table-swipe-hint">← 左右滑动查看完整表格 →</p>'
        + '<p class="spec-note">主板、内存、硬盘目前只收通用档位，不绑定具体在售型号，没有单型号官方来源可核，'
        + '只按档位参与兼容检查。电源、散热、机箱里有 ' + extraSpecific + ' 款具体型号带物理尺寸与接口数据，'
        + '其中 ' + extraVerified + ' 款已对照厂商官方规格页核对' + (extraLatest ? '（最新 ' + extraLatest + '）' : '') + '，'
        + '其余仍是通用档位；本站不存价格，也不替你自动选型。</p>'

        + '<h2>近期行情提示</h2>'
        + '<p>本站不存实时价。下面四篇是 2026 年 12 月的行情对照，动手配预算前先看最吃预算的几项：</p>'
        + '<ul>'
        + '<li><a href="../../blog/2026-12-04-memory-storage-review/">存储价格半月再看：内存涨幅收窄，固态先进入下行通道</a>：内存仍在涨，2027 下半年后才可能松动；固态先一步转跌。按需购买，不囤货也不等跳水。</li>'
        + '<li><a href="../../blog/2026-12-09-ssd-market-watch/">12 月固态硬盘行情对照：10 款 1T 盘的颗粒、缓存与参考价</a>：固态近期在降价，但对照 2024 常价仍在高位；文里按刚需和等待两种情况给了买法。</li>'
        + '<li><a href="../../blog/2026-12-15-gpu-market-watch/">12 月显卡行情：5070 Ti 半年涨 3000，同一天能差 2900</a>：15 款在售卡当日最低与最高到手价对照，同款卡不同渠道差价可能很大，下单前多比几家。</li>'
        + '<li><a href="../../blog/2026-12-22-amd-gddr6-hike/">GDDR6 单颗涨两成，AMD 显卡 1 月再调价：手里的老卡留不留</a>：产业链消息称 AMD 预计 2027 年 1 月启动新一轮调价，A 卡零售端可能还有波动。</li>'
        + '</ul>'
        + '<p class="spec-note">行情随渠道与时间变化，以商品页当时显示为准；以上只作参考，不构成购买建议。</p>'

        + '<h2>常见问题</h2>'
        + faq.map(function (q) { return '<h3>' + esc(q[0]) + '</h3><p>' + esc(q[1]) + '</p>'; }).join('')
        + '<p>想先看实际配置能压到多低，读<a href="../../blog/2026-11-22-budget-pc-1000/">《1000 元装机：5 套百元主机横评》</a>；'
        + '装机相关的导航目录在<a href="../../c/hardware/">硬件装机导航</a>。</p>'
        + '</div>';
    }

    /* 2026-11-15：图鉴是 standalone，页面在 /dex/（由图鉴段单独生成），
       这里只给有 src/tools/<id>.html 的普通工具出页，避免生成空的 /tools/dex/。 */
    ordinaryTools().forEach(function (t) {
      var bodyTpl = text('src/tools/' + t.id + '.html');
      if (bodyTpl == null) { rep.warnings.push('缺少工具页面片段 src/tools/' + t.id + '.html，工具「' + t.title + '」没有生成。'); return; }

      /* 2026-11-23：片段里的静态资源补 ?v=。
         以前只有 CSS 与 base.html 的 site.js 带版本号，src/tools/*.html 里的
         <script src="../../assets/js/tools/handheld.js"> 是裸的 —— 改了工具脚本，
         浏览器按 nginx 的 max-age=43200 读 12 小时缓存里的旧文件。
         在唯一出口统一补，避免十几个标签逐个改、以后加工具又漏。 */
      bodyTpl = String(bodyTpl).replace(
        /(\.\.\/\.\.\/assets\/(?:js|css|fonts|img)\/[A-Za-z0-9._\/-]+?\.(?:js|css|woff2|png|jpe?g|webp|svg))(?=["'])/g,
        function (m) { return m.indexOf('?v=') > -1 ? m : m + '?v=' + VERSION; }
      );
      var dataScript = toolDataScript(bodyTpl);
      /* EXTRA_BODY 在 base.html 末尾，若把 defer 数据脚本放那里会晚于 handheld.js。
         需要外部数据的页面改为把数据标签放到工具片段前面，保证下载与执行顺序。 */
      if (dataScript.indexOf('assets/data/handhelds.js') >= 0) {
        bodyTpl = dataScript + bodyTpl;
        dataScript = '';
      }
      var relTools = TOOLS.filter(function (x) { return x.id !== t.id; }).slice(0, 3).map(function (x) {
        return '<a class="mini-tile px-frame sel" href="' + toolPeerHref(x) + '">' +
          '<span class="px-orb px-orb--sm orb--' + x.orb + '"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-' + x.icon + '"/></svg></span>' +
          '<span class="ui">' + esc(x.short) + '</span></a>';
      }).join('');
      var bodyVars = { ROOT: '../../' };
      if (t.id === 'handheld') bodyVars.HH_LIBRARY = handheldLibraryHtml();
      if (t.id === 'build') bodyVars.BUILD_LIBRARY = buildGuideHtml();
      var headExtra = crumbJsonLd([{ name: '首页', url: C.domain + '/' }, { name: '工具', url: C.domain + '/tools/' }, { name: t.title, url: C.domain + '/tools/' + t.id + '/' }]);
      if (t.id === 'handheld') {
        headExtra += '<script type="application/ld+json">' + JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: '掌机数据库',
          url: C.domain + '/tools/handheld/',
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          description: '开源、安卓与 Windows 掌机参数查询与并排对比，可按屏幕比例、平台与可刷固件筛选。',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' }
        }) + '</script>';
      }
      if (t.id === 'build') {
        headExtra += '<script type="application/ld+json">' + JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: '装机向导',
          url: C.domain + '/tools/build/',
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          description: '按用途分配预算，自选八件配件，查兼容性与电源瓦数，导出配置单与询价单。',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' }
        }) + '</script>';
        headExtra += '<script type="application/ld+json">' + JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: buildFaqItems().map(function (q) {
            return {
              '@type': 'Question',
              name: q[0],
              acceptedAnswer: { '@type': 'Answer', text: q[1] }
            };
          })
        }) + '</script>';
      }
      page('tool', {
        TOOL_TITLE: esc(t.title),
        TOOL_KICKER: t.kicker,
        TOOL_DESC: esc(t.intro || t.desc),
        TOOL_BODY: render(bodyTpl, bodyVars),
        TOOL_NOTE: esc(t.note),
        TOOL_RELATED: relTools + '<a class="mini-tile px-frame sel" href="../../c/hardware/"><span class="px-orb px-orb--sm orb--sky"><svg class="pxi" aria-hidden="true" focusable="false"><use href="#pi-bag"/></svg></span><span class="ui">装机导航</span></a>',
        AD_TOOL: adSlot('tool-below')
      }, 'tools/' + t.id + '/index.html', {
        cat: '__none__',
        title: SEO_META.tools[t.id] || (t.title + ' · ' + C.siteName),
        desc: t.desc,
        extraBody: dataScript,
        extraHead: headExtra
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

      /* 旧工具链接的参数要带过去：JS 立刻 replace 到「新地址 + 原 hash」，
         关掉 JS 时 meta refresh 延迟 2 秒再跳（让上面的脚本先跑完）。 */
      var keepHash = KEEP_HASH_REDIRECTS.indexOf(fromPath) >= 0;
      var hashJs = keepHash
        ? '<script>(function(){var u=' + JSON.stringify(href) +
          ';location.replace(u+(location.hash||""));})();</script>'
        : '';
      out(fromPath + '/index.html',
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
        '<meta http-equiv="refresh" content="' + (keepHash ? '2' : '0') + '; url=' + esc(href) + '">' +
        canon +
        '<meta name="robots" content="noindex">' +
        /* 2026-12-15：服务器已对这批旧地址直接 301，这些壳页线上不会被访问到；
           留着只作兜底（万一 nginx 配置丢了）。标题带上目标地址，避免 24 页同名。 */
        '<title>已移动到 ' + esc(target ? '/' + target : '首页') + '</title>' + hashJs + '</head><body>' +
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
    /* 2026-12-05：图鉴 1033 页全部 noindex（2026-11-22 清退），但 robots 一直只写 Allow: /，
       蜘蛛照样整片爬。查服务器日志：百度总抓取 1379 次，其中 1151 次（83.5%）在爬 /dex/，
       577 次拿到 200、传了 22 MB，抓完发现全是 noindex 就不再来了（12-02 起抓取归零）。
       这里按前缀挡掉世代列表页与编号页，/dex/ 首页本身不挡（它可收录、留在 sitemap）。
       将来要放开图鉴收录：删掉这三行 Disallow，同时去掉图鉴页的 noindex。 */
    /* 2026-12-15：改成按爬虫分开写。
       背景：图鉴 1033 页已全部 noindex，但三条 Disallow 让必应根本进不了门，
       读不到 noindex，于是必应站长工具里一直挂着「描述过短/标题重复」（2026-11-22 清退后遗留）。
       现在的分工：
         - 必应、谷歌：放开 /dex/，让它们进去读到 noindex，自己把页面从索引里清掉；
         - 百度及其他：继续挡。百度新站抓取配额小，1034 个图鉴页会吃掉配额
           （12-05 日志：百度总抓取 1379 次里 1151 次在爬 /dex/），挡着才轮得到正式页。
       将来要真收录图鉴：去掉图鉴页的 noindex，并把这里全部放开。 */
    var ROBOTS_BODY = C.live
      ? 'User-agent: *\nAllow: /\nDisallow: /dex/gen\nDisallow: /dex/0\nDisallow: /dex/1\n'
      : 'User-agent: *\nDisallow: /\n';
    var ROBOTS_OPEN = C.live
      ? '\nUser-agent: bingbot\nAllow: /\n\nUser-agent: Googlebot\nAllow: /\n'
      : '';
    out('robots.txt', ROBOTS_BODY + ROBOTS_OPEN +
      (domain ? '\nSitemap: ' + domain + '/sitemap.xml\n' : ''));

    /* 2026-11-19：IndexNow 验证文件。
       必应官方现已明确推荐 IndexNow 胜过 URL Submission API（后者可能被弃用），
       IndexNow 没有每日提交额度限制，可以一次推完整站。
       规矩：key 必须能从站点根目录直接访问到，文件名 = key、内容 = key（纯文本）。
       这个 key 是专门生成的随机串，**不是**必应站长后台给的 API key ——
       那个 key 能改站长后台数据，绝不能公开在网站上。 */
    var INDEXNOW_KEY = '98ad25623517694158bdac6a239f8524';
    out(INDEXNOW_KEY + '.txt', INDEXNOW_KEY);

    /* 2026-12-29：根目录补 favicon.ico。页面 <link rel="icon"> 用的是 SVG / 32px PNG，
       但浏览器和爬虫仍会直接请求 /favicon.ico，以前这里 404（12-29 日志 87 次）。
       用 src/img 里现成的 16/32 PNG 打包成 PNG 内嵌 ICO 兜底，不新增二进制源文件。 */
    var ico16 = get('src/img/favicon-16.png'), ico32 = get('src/img/favicon-32.png');
    if (ico16 && ico32) outBin('favicon.ico', makeIco([ico16, ico32]));
    else rep.warnings.push('缺少 favicon-16/32.png，根目录 favicon.ico 未生成。');

    /* 2026-11-07 第四轮第 2 节：/week/ 从原来的空表改成三页汇总——
       上面三张大卡（PC / 任天堂 / 主机），下面写清怎么读这三张表；
       旧的「本周清单表」只在 data/week-deals.json 真有行时才输出，空表（8 行空格子）不再露出来；
       没有真行时只留四个商店入口，点进去自己看。
       2026-11-13 站长拍板（改版 v5）：只剩 PC 一页，任天堂折扣以后写成文章 —— 文案同步改。 */
    var hasWeekRows = weekList.some(function (r) { return r.name || r.price || r.url; });
    /* 2026-12-16 站长重新拍板：任天堂折扣复活为固定聚合页 /week/ns/，/week/ 顶部改给聚合页入口；
       2026-12-25：NS 更新只维护聚合页，不再产出日期稿，旧日期稿收在 /week/ns/ 往期归档，
       /week/ 这里不再挂「最新一期」旧文回链。 */
    var nsNote = '任天堂折扣看固定聚合页 <a href="../week/ns/index.html?from=week">Switch 史低与卡带价</a>'
      + '（数字版分档 + 卡带参考价，长期更新）；往期好价文章见 <a href="../blog/c/deals/index.html">全部好价</a>'
      + '；PS / Xbox 暂时不做。';
    page('week', {
      WEEK_BODY: dealNavHtml('', '') +
        '<p class="deal-sec__note">PC 看 Epic 免费领与 Steam 史低；' +
        nsNote +
        '</p>' +
        '<p class="deal-updated">' + (hasWeekRows
          ? '价格更新于 ' + dealUpdatedText() + ' · 本周 ' + weekList.filter(function (r) { return r.name; }).length + ' 条'
          : '价格：待更新') + '</p>' +
        (hasWeekRows
          ? weekDealsHtml()
          : '<section class="week-deals" aria-label="本周清单">' +
            '<p class="week-deals__empty">这周暂无价格数据，表先空着。想买游戏可以先去「游戏史低」看实时价格。</p>' +
            '<p class="spec-note"><a href="../c/deals/index.html">去「游戏史低」看实时价格</a>。</p>' +
            '</section>')
    }, 'week/index.html', {
      cat: 'deals',
      title: '本周史低 - Steam 与 Epic 折扣清单一页看完 · ' + C.siteName,
      desc: '本周正在打折的游戏，按 ' + DEAL_LIVE.map(function (d) { return d.tab; }).join(' / ')
        + ' 分开列：免费领取、历史低价、第三方商店激活码，含折后价与折扣截止日期，价格以各商店页面为准。',
      extraHead: crumbJsonLd([
        { name: '首页', url: C.domain + '/' }, { name: '本周史低', url: C.domain + '/week/' }
      ])
    });

    /* 史低清单页：2026-11-13 站长拍板（改版 v5）后只剩 /week/pc/ 一页。
       共用 src/templates/deals.html，正文由 dealPageBody() 生成。 */
    DEAL_PAGES.forEach(function (d) {
      page('deals', {
        DEAL_NAME: esc(d.tab),
        DEAL_KICKER: esc(d.kicker),
        DEAL_TITLE: esc(d.title),
        DEAL_INTRO: esc(d.intro),
        DEAL_UPDATED: esc(DEALS.updated || today()),
        DEAL_STATUS: dealStatusText(d),
        DEAL_BODY: dealPageBody(d)
      }, 'week/' + d.slug + '/index.html', {
        cat: 'deals',
        title: (d.slug === 'pc' ? dealPcSeoTitle() : d.seoTitle) || (d.title + ' · ' + C.siteName),
        desc: (d.slug === 'pc' ? dealPcSeoDesc() : d.seoDesc) || d.intro,
        extraHead: crumbJsonLd([
          { name: '首页', url: C.domain + '/' },
          { name: '本周史低', url: C.domain + '/week/' },
          { name: d.tab, url: C.domain + '/week/' + d.slug + '/' }
        ]),
        extraBody: d.slug === 'pc' ? '<script src="' + rootFor('week/pc/index.html') + 'assets/js/deals.js?v=' + VERSION + '" defer></script>' : ''
      });
    });

    /* ============ Switch 折扣固定聚合页 /week/ns/（2026-12-16 站长重新拍板） ============
       背景：2026-11-13 曾拍板撤掉 NS 史低页、改写成日期文章；如今日期稿越积越多、
       标题结构高度相似（判重风险），且用户需要固定入口查当前价，故复活为固定聚合页。
       分工：聚合页放当前快照 + 分档表 + 卡带参考价 + 常青须知；日期稿保留 200、由本页归档回链，
       不 301、不批量 noindex（两者内容分工不同，避免制造新的重复内容）。
       数据：data/ns-deals.json（人工维护——NS 无稳定折扣 API，卡带券价靠人工核对，不承诺全自动）。
       不进 DEAL_PAGES（那是 PC schema，会被 PC 逻辑误处理），独立生成；交互用 assets/js/ns-deals.js。
       全部表格行构建期输出进 HTML，禁用 JS 也能看全表；前端搜索只做显示过滤。 */
    var NS_DEAL = readJson('data/ns-deals.json', { updated: '', picks: [], sections: [], tips: [] });
    /* 2026-12-21：NS 数字版到期过滤（对齐 PC 史低的 P3 规则）。
       截止列写法不统一：12-21 / 约 12-22 / 12-22 至 23 / 12-31 至 1-02 /
       巴 12-23、港 12-27 / 日/港 1-03、美 1-06 / 12-23 前后 / 以商店页为准。
       一行里出现的所有「月-日」取最晚那天当截止日（跨年按 updated 年份推断）；
       只写「以商店页为准」或没日期的行保留，截止当天仍算有效。卡带表无截止列不动。 */
    function nsDeadlineKey(text, yearHint) {
      var upd = /^(\d{4})-(\d{2})/.exec(String(yearHint || ''));
      var y = upd ? parseInt(upd[1], 10) : new Date().getFullYear();
      var updM = upd ? parseInt(upd[2], 10) : 0;
      var s = String(text || '');
      var best = '', m;
      function add(mo, dy) {
        if (!(mo >= 1 && mo <= 12) || !(dy >= 1 && dy <= 31)) return;
        var yy = y;
        if (updM >= 11 && mo <= 2) yy += 1;
        var key = yy + '-' + (mo < 10 ? '0' : '') + mo + '-' + (dy < 10 ? '0' : '') + dy;
        if (key > best) best = key;
      }
      var re = /(\d{1,2})-(\d{1,2})/g;
      while ((m = re.exec(s))) add(parseInt(m[1], 10), parseInt(m[2], 10));
      /* 「12-22 至 23」「1-06 至 07」结束日只写天数，补成同月的另一天 */
      var rre = /(\d{1,2})-(\d{1,2})\s*至\s*(\d{1,2})(?![\d-])/g;
      while ((m = rre.exec(s))) add(parseInt(m[1], 10), parseInt(m[3], 10));
      return best;
    }
    var nsExpired = [];
    (function () {
      var todayKey = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
      (NS_DEAL.sections || []).forEach(function (sec) {
        if (!sec || sec.id === 'card' || !Array.isArray(sec.rows)) return;
        var idx = Array.isArray(sec.head) ? sec.head.indexOf('截止') : -1;
        if (idx < 0) return;
        var before = sec.rows.length;
        sec.rows = sec.rows.filter(function (r) {
          var k = nsDeadlineKey(r && r[idx], NS_DEAL.updated);
          return !k || k >= todayKey;
        });
        if (sec.rows.length !== before) nsExpired.push(sec.id + ' 剔掉 ' + (before - sec.rows.length) + ' 条过期');
      });
      if (nsExpired.length) {
        rep.warnings.push('NS 史低有过期条目已自动剔除：' + nsExpired.join('；') + '（仅写「以商店页为准」或没日期的行不判，截止当天仍保留）');
      }
    })();
    /* 模板约定：统计数由 sections[].rows 自动计算，日期由 updated / asOf 单点驱动，
       页面文案不再写死「12 月 15 日」「36 款」这类每期都要手改的数字。 */
    function nsCnDate(iso) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
      return m ? (Number(m[2]) + ' 月 ' + Number(m[3]) + ' 日') : '';
    }
    function nsShortDate(iso) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
      return m ? (m[2] + '-' + m[3]) : '';
    }
    /* 价格单元格：数据已规范成「[区服|]主价|小字」结构，多区服以 ‖ 分隔（见 data/ns-deals.json）。
       每个区服输出「砖红主价 + 下方小字（区服 · 原币 · 折数）」，保证主价永远是同一个「约 ¥xx」格式。
       标签刻意用短名 b.ns-p / small.ns-s：全页 120 个主价，长类名会把 HTML 顶过 60 KiB 上限。 */
    function nsPriceCell(text) {
      return String(text).split('‖').map(function (seg) {
        var parts = seg.split('|');
        var region = parts.length > 2 ? parts[0] : '';
        var main = parts.length > 2 ? parts[1] : parts[0];
        var meta = parts.length > 1 ? parts[parts.length - 1] : '';
        var sub = [region, meta].filter(Boolean).join(' · ');
        return '<b class="ns-p">' + esc(main) + '</b>' +
          (sub ? '<small class="ns-s">' + esc(sub) + '</small>' : '');
      }).join('');
    }
    /* 价格记录：把「史低 / 新史低」标成徽章（复用 deal-low__badge），紧跟的金额加粗等宽（不写差价对比）。 */
    function nsBadgeText(text) {
      return esc(text).replace(/(新史低|日区史低|史低)(\s*¥[\d.]+)?/g, function (_, k, num) {
        return '<span class="deal-low__badge deal-low__badge--low">' + k + '</span>' +
          (num ? '<b class="ns-ln">' + num.trim() + '</b>' : '');
      });
    }
    /* 生成单个分档表：复用文章表格的视觉类（游戏名加粗 / 价格主次 / 史低徽章 / 黄表头），
       但用独立 ns-table 布局，不套 PC deal-table 的固定列宽。全表行构建期进 HTML。 */
    function nsTableHtml(sec) {
      var head = (sec.head || []).map(function (h) {
        return String(h).replace(/\{date\}/g, nsShortDate(sec.asOf));
      });
      var gameIdx = head.indexOf('游戏');
      var priceIdx = head.findIndex(function (h) { return /价/.test(h); });
      var lowIdx = head.indexOf('史低');
      /* 数字版三档把「史低」徽章并进价格列，不单列空栏；卡带表保留独立史低列。 */
      var mergeLow = sec.mergeLow === true;
      var headOut = head.filter(function (h, i) { return !(mergeLow && i === lowIdx); });
      var thead = '<thead><tr>' + headOut.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join('') + '</tr></thead>';
      var tbody = '<tbody>' + sec.rows.map(function (r) {
        var lowHtml = (mergeLow && lowIdx >= 0 && r[lowIdx]) ? '<div class="ns-low-line">' + nsBadgeText(r[lowIdx]) + '</div>' : '';
        return '<tr class="deal-row">' + r.map(function (c, ci) {
          if (ci === gameIdx) return '<td class="deal-row__game">' + esc(c) + '</td>';
          if (ci === priceIdx) return '<td class="deal-row__price">' + nsPriceCell(c) + lowHtml + '</td>';
          if (ci === lowIdx && !mergeLow) return '<td>' + nsBadgeText(c) + '</td>';
          if (ci === lowIdx && mergeLow) return '';
          return '<td>' + esc(c) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody>';
      return '<div class="deal-table-wrap ns-table-scroll"><table class="ns-table">' + thead + tbody + '</table></div>' +
        '<p class="deal-scroll-hint">左右滑动看完整表格</p>' +
        '<div class="ns-cards" hidden></div>' +
        '<p class="no-match ns-no-match" hidden>没有匹配的条目，换个关键词试试。</p>';
    }
    function nsCoverNote() {
      var names = [];
      (NS_DEAL.picks || []).forEach(function (p) {
        if (p.sourceName && names.indexOf(p.sourceName) < 0) names.push(p.sourceName);
      });
      var src = names.length ? names.join(' / ') + ' 官方页面' : '官方页面';
      return '封面来源：' + esc(src) + '，仅用于游戏识别' + (NS_DEAL.coverNote ? '；' + esc(NS_DEAL.coverNote) : '。');
    }
    /* 生成聚合页正文：统计 chips → 工具条 → 重点卡 → 分档表 → 下单须知 → 归档 → 合规底注。 */
    function nsDealBody() {
      var sections = NS_DEAL.sections || [];
      var activeSections = sections.filter(function (sec) { return (sec.rows || []).length; });
      var h = '<div class="ns-chips">' +
        '<span class="ns-chip ns-chip--updated">更新 <b>' + esc(NS_DEAL.updated || today()) + '</b></span>' +
        activeSections.map(function (sec) {
          return '<span class="ns-chip">' + esc(sec.chip || sec.tab || '') + ' <b>' + (sec.rows || []).length + '</b></span>';
        }).join('') + '</div>';
      h += '<div class="ns-toolbar">' +
        '<div class="ns-searchbar"><input id="nsQ" type="search" placeholder="搜游戏名、区服或关键词" autocomplete="off" aria-label="搜索折扣条目">' +
        '<div class="ns-quick"><button type="button" data-k="NS2">NS2</button>' +
        '<button type="button" data-k="钥匙卡">钥匙卡</button>' +
        '<button type="button" data-k="史低">史低</button>' +
        '<button type="button" data-k="港" data-field="region">港服</button>' +
        '<button type="button" data-k="日" data-field="region">日服</button></div></div>' +
        '<p class="ns-count" id="nsCount"></p>' +
        '<nav class="ns-anchor" aria-label="页内导航">' +
        '<a href="#ns-picks">本期先看</a>' +
        activeSections.map(function (sec) {
          return '<a href="#' + esc(sec.id) + '">' + esc(sec.nav || sec.chip || sec.tab || '') + '</a>';
        }).join('') +
        '<a href="#ns-tips">下单须知</a><a href="#ns-archive">往期归档</a></nav></div>';
      /* 重点卡：第一张承担主视觉，其余为横向图文卡。封面全部构建期随站本地发布，
         官方来源地址留在数据文件中，页面按 picks[].sourceName 自动标注出处，不再写死游戏名。 */
      h += '<section class="deal-sec" id="ns-picks"><h2 class="label-tab">本期先看</h2>' +
        '<p class="deal-sec__note">截止、降价和版本差异提到前面，完整条目在下面分档表里。</p>' +
        '<div class="ns-picks">' + (NS_DEAL.picks || []).map(function (p, i) {
          var cls = 'ns-pick ns-pick--' + esc(p.tone || 'deal') + (i === 0 ? ' ns-pick--featured' : '');
          var media = p.cover
            ? '<div class="ns-pick__media">' +
              '<img class="ns-pick__cover' + (Number(p.coverHeight) > Number(p.coverWidth) ? ' ns-pick__cover--portrait' : '') + '" src="' + rootFor('week/ns/index.html') + 'assets/img/ns-covers/' + esc(p.cover) + '" ' +
              'alt="' + esc(p.coverAlt || p.title) + '" width="' + esc(p.coverWidth || 640) + '" height="' + esc(p.coverHeight || 360) + '" ' +
              'loading="' + (i === 0 ? 'eager' : 'lazy') + '" decoding="async"' + (i === 0 ? ' fetchpriority="high"' : '') + '></div>'
            : '';
          return '<article class="' + cls + '">' + media +
            '<div class="ns-pick__body"><span class="ns-pick__tag">' + esc(p.tag) + '</span>' +
            '<h3 class="ns-pick__title">' + esc(p.title) + '</h3>' +
            '<div class="ns-pick__price-line"><strong class="ns-pick__price">' + esc(p.price || '') + '</strong>' +
            '<span class="ns-pick__price-note">' + esc(p.priceNote || '') + '</span></div>' +
            '<p class="ns-pick__desc">' + esc(p.desc) + '</p></div></article>';
        }).join('') + '</div>' +
        '<p class="ns-cover-note">' + nsCoverNote() + '</p></section>';
      activeSections.forEach(function (sec) {
        var cn = nsCnDate(sec.asOf);
        /* 长分档（如「之后到期」）用 data-collapse 先折叠前 N 条：全部行仍进 HTML，JS 只切 display；无 JS 时全表可见。 */
        var rowN = (sec.rows || []).length;
        var collapseN = Number(sec.collapse) || 0;
        var collapsible = collapseN > 0 && rowN > collapseN;
        h += '<section class="deal-sec" id="' + esc(sec.id) + '"' + (collapsible ? ' data-collapse="' + collapseN + '"' : '') + '>' +
          '<h2 class="label-tab">' + esc(sec.tab) + '</h2>' +
          '<h3 class="ns-sec-h">' + esc(sec.h2) + (cn ? '（' + esc(cn) + '）' : '') + '</h3>' +
          (sec.sub ? '<p class="deal-sec__note">' + esc(sec.sub) + '</p>' : '') +
          (sec.warn ? '<p class="ns-warn"><strong>' + esc(sec.warn) + '</strong></p>' : '') +
          (sec.banner ? '<p class="ns-banner">' + esc(sec.banner) + '</p>' : '') +
          nsTableHtml(sec) +
          (collapsible ? '<div class="ns-more" hidden><button type="button" class="ns-more__btn" aria-controls="' + esc(sec.id) + '" aria-expanded="false">展开剩余 ' + (rowN - collapseN) + ' 条</button></div>' : '') +
          '</section>';
      });
      /* 下单须知：tips 为本站自有文案、含 <strong> 引导词，可信故直接输出 innerHTML。 */
      h += '<section class="deal-sec" id="ns-tips"><h2 class="label-tab">下单须知</h2>' +
        '<h3 class="ns-sec-h">付款前再确认四件事</h3>' +
        '<ol class="ns-tips">' + (NS_DEAL.tips || []).map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol></section>';
      /* 官方商店入口：只列任天堂各服官方商店/官网，外链带 nofollow，明确「无合作、不抽佣」。 */
      if ((NS_DEAL.officialStores || []).length) {
        h += '<section class="deal-sec" id="ns-official"><h2 class="label-tab">官方商店入口</h2>' +
          '<h3 class="ns-sec-h">任天堂各服官方商店</h3>' +
          '<p class="deal-sec__note">价格与折扣最终以各服商店与结算页为准；本站只做整理，与任天堂及其发行商没有合作、推广或佣金关系，点外链不会让我们拿到分成。部分国外网站可能需要加速访问。</p>' +
          '<div class="ns-official">' + NS_DEAL.officialStores.map(function (o) {
            return '<a class="ns-official__item" href="' + esc(o.url) + '" target="_blank" rel="nofollow noopener external"' + (o.hot ? ' data-hot="1"' : '') + '>' +
              (o.hot ? '<em class="ns-official__tag">常用</em>' : '') +
              '<strong>' + esc(o.name) + '</strong><span>' + esc(o.note || '') + '</span></a>';
          }).join('') + '</div></section>';
      }
      /* 往期归档：从 nsPosts() 自动取所有 NS 系列日期稿，回链真实文章（按日期倒序）。 */
      var arch = nsPosts();
      if (arch.length) {
        h += '<section class="deal-sec" id="ns-archive"><h2 class="label-tab">历史折扣整理</h2>' +
          '<h3 class="ns-sec-h">往期日期稿</h3>' +
          '<p class="deal-sec__note">固定聚合页承接持续搜索；日期稿只在大促、集中新史低或价格明显变动时更新，旧稿保持可访问。</p>' +
          '<div class="ns-archive">' + arch.map(function (q) {
            return '<a class="ns-arch-item" href="../../blog/' + esc(q.slug) + '/index.html">' +
              '<time>' + esc(q.date) + '</time><span>' + esc(q.title) + '</span></a>';
          }).join('') + '</div></section>';
      }
      h += '<p class="spec-note">本页为 ' + esc(NS_DEAL.updated || today()) + ' 数据整理，不构成购买建议，与任天堂及各发行商无合作、推广、返利或抽佣关系；' +
        '标「史低／新史低」指该款的历史低价、未逐款独立复核；价格、中文支持、版本内容、券档与活动状态以商店和结算页当时显示为准。</p>';
      return h;
    }
    page('deals', {
      DEAL_TITLE: esc('Switch 史低与卡带价聚合'),
      DEAL_INTRO: esc('数字版与卡带是两套价，别直接比价。'),
      DEAL_STATUS: '',
      DEAL_BODY: nsDealBody()
    }, 'week/ns/index.html', {
      cat: 'deals',
      bodyClass: 'page-ns',
      title: 'Switch 史低、数字版折扣与卡带参考价汇总（更新于 ' + (NS_DEAL.updated || today()) + '）· ' + C.siteName,
      desc: 'Switch 数字版折扣按到期时间分档，卡带统一一张表并注明补贴价或券后价，含区服、版本、截止时间；史低指该款历史低价，以商店与结算页为准。',
      extraHead: crumbJsonLd([
        { name: '首页', url: C.domain + '/' },
        { name: '本周史低', url: C.domain + '/week/' },
        { name: 'Switch', url: C.domain + '/week/ns/' }
      ]),
      extraBody: '<script src="' + rootFor('week/ns/index.html') + 'assets/js/ns-deals.js?v=' + VERSION + '" defer></script>'
    });

    /* ============ 宝可梦图鉴 /dex/（2026-11-11） ============
       数据在「工具」那节之前就读好了，这里负责出页面。
       页面全部静态生成：关掉脚本也能看到全部收录的宝可梦和每只的完整内容。
       招式按站长 2026-11-11 的决定走「方案 A」：只列数值，不编效果说明
       （PokéAPI 的 effect_entries 没有中文，只有英文，编不出来）。

       2026-11-11 15:50 站长同意「方案 A」后加多世代：每一代一套列表页 + 详情页，
       目录 /dex/（GEN 1）、/dex/gen2/、/dex/gen3/ …… 并列，各自独立分页、独立翻页，
       跨代进化（伊布 → 太阳伊布）按 id 反查真正所在的世代给链接。 */
    if (DEX_LIST.length) {
      var DEX_META = readJson('data/dex/meta.json', {});
      var DEX_REF_TYPES = readJson('data/dex/ref/types.json', {});
      var DEX_BY_ID = {};
      DEX_LIST.forEach(function (d) { DEX_BY_ID[d.id] = d; });

      /* 全国编号补到至少 3 位，但四位编号（No.1000-1025）不能被截断。
         slice(-3) 会把 1000 变成 000，导致详情页目录 / 进化链链接 / sitemap 全错。 */
      function pad3(n) { return String(n).padStart(3, '0'); }
      function pad4(n) { return String(n).padStart(4, '0'); }
      function dexTypeTag(en, zh) {
        return '<span class="dex-type" data-t="' + esc(en) + '">' + esc(zh || en) + '</span>';
      }
      var DEX_CLASS = { 'physical': '物理', 'special': '特殊', 'status': '变化' };
      /* 进化主条件只保留了一个 version_group。这里把实际数据用到的版本组翻成中文，
         「参考版本」仅说明该条记录的出处，不宣称这个条件是唯一版本。 */
      var DEX_VERSION_GROUPS = {
        'red-blue': '红／蓝',
        'gold-silver': '金／银',
        'ruby-sapphire': '红宝石／蓝宝石',
        'diamond-pearl': '钻石／珍珠',
        'black-white': '黑／白',
        'x-y': 'X／Y',
        'sun-moon': '太阳／月亮',
        'ultra-sun-ultra-moon': '究极之日／究极之月',
        'lets-go-pikachu-lets-go-eevee': "Let's Go 皮卡丘／Let's Go 伊布",
        'sword-shield': '剑／盾',
        'the-isle-of-armor': '剑／盾 铠之孤岛',
        'scarlet-violet': '朱／紫',
        'the-teal-mask': '朱／紫 碧之假面',
        'the-indigo-disk': '朱／紫 蓝之圆盘',
        'legends-arceus': '传说 阿尔宙斯'
      };
      var DEX_TYPE_ORDER = ['normal', 'fire', 'water', 'electric', 'grass', 'ice',
        'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost',
        'dragon', 'dark', 'steel', 'fairy'];

      /* 属性中文名（取自 data/dex/pokemon/*.json 的 types[].zh，全 18 属性统一口径） */
      var DEX_TYPE_ZH = {
        normal: '一般', fire: '火', water: '水', electric: '电', grass: '草', ice: '冰',
        fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力',
        bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精'
      };

      /* 跨代搜索专用轻量索引：只带卡片需要的字段，不混进全站 search-index.json。
         无关键词 / 属性时仍直接显示当前世代的静态 HTML；一旦激活筛选才按需加载本文件。
         URL 用 dex/... 开头的站内相对路径，列表页再拼自己的 ROOT，九代目录深度都兼容。 */
      var DEX_SEARCH_INDEX = DEX_LIST.map(function (d) {
        return {
          i: d.id,
          n: d.name_zh || d.name_en || ('No.' + d.id),
          e: d.name_en || '',
          g: d.gen,
          t: (d.types || []).map(function (t) { return t.en; }),
          u: dexDir(d.gen) + pad3(d.id) + '/'
        };
      });
      var DEX_SEARCH_JSON = JSON.stringify(DEX_SEARCH_INDEX);
      var DEX_SEARCH_VERSION = hashStr(DEX_SEARCH_JSON).toString(36);
      if (DEX_SEARCH_JSON.length > 180 * 1024) {
        rep.warnings.push('dex-search.json 有 ' + Math.round(DEX_SEARCH_JSON.length / 1024) +
          'KB，超过 180KB 预算；请缩减字段，别把完整物种数据塞进搜索索引。');
      }
      out('assets/data/dex-search.json', DEX_SEARCH_JSON);
      /* 属性相克倍率表（攻击属性 → 防守属性），第六世代起（妖精加入）官方规则。
         只列非 1 的项，其余默认 1；0 = 免疫，2 = 效果绝佳，0.5 = 效果不佳。
         这是固定规则，写死一次即可，无需联网或抓数据。 */
      var DEX_CHART = {
        normal:  { rock: 0.5, ghost: 0, steel: 0.5 },
        fire:    { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
        water:   { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
        electric:{ water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
        grass:   { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5,
                   bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
        ice:     { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
        fighting:{ normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5,
                   rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
        poison:  { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
        ground:  { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
        flying:  { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
        psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
        bug:     { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2,
                   ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
        rock:    { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
        ghost:   { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
        dragon:  { dragon: 2, steel: 0.5, fairy: 0 },
        dark:    { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
        steel:   { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
        fairy:   { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 }
      };
      /* 按这只的属性算出弱点(×2)/抗性(×½)/免疫(×0)。
         双属性时把该攻击属性对每个属性的倍率相乘（如草/毒怕火：草受火 2 × 毒受火 1 = 2）。 */
      function dexDefense(d) {
        var groups = { weak: [], resist: [], immune: [] };
        DEX_TYPE_ORDER.forEach(function (atk) {
          var mult = 1;
          d.types.forEach(function (def) {
            var row = DEX_CHART[atk] || {};
            var m = row[def.en];
            mult *= (m == null ? 1 : m);
          });
          if (mult === 0) groups.immune.push({ atk: atk, mult: mult });
          else if (mult > 1) groups.weak.push({ atk: atk, mult: mult });
          else if (mult < 1) groups.resist.push({ atk: atk, mult: mult });
        });
        function fmt(m) {
          return m === 0.25 ? '×1/4' : m === 0.5 ? '×½' : m === 4 ? '×4' :
                 m === 2 ? '×2' : m === 1 ? '×1' : '×' + m;
        }
        function line(label, cls, arr) {
          if (!arr.length) {
            return '          <div class="dex-chart__row"><span class="dex-chart__k dex-chart__k--' +
              cls + '">' + label + '</span><span class="dex-chart__v ui">—</span></div>';
          }
          var tags = arr.map(function (x) {
            return '<span class="dex-chart__item">' + dexTypeTag(x.atk, DEX_TYPE_ZH[x.atk]) +
              '<b class="dex-chart__m">' + fmt(x.mult) + '</b></span>';
          }).join('');
          return '          <div class="dex-chart__row"><span class="dex-chart__k dex-chart__k--' +
            cls + '">' + label + '</span><span class="dex-chart__v">' + tags + '</span></div>';
        }
        return [
          line('弱点', 'weak', groups.weak),
          line('抗性', 'resist', groups.resist),
          line('免疫', 'immune', groups.immune)
        ].join('\n');
      }

      /* 本系进攻面：只看这只自己的属性，每个属性单独一行查 DEX_CHART。
         双属性拆两行，不把两边倍率相乘——喷火龙用火招打草是 ×2，不会因为
         还带飞行就变 ×4。只列 ×2 / ×½ / ×0，×1 不写。
         2026-12-03 站长点名：详情页防守面旁边补「打出去」的一侧。 */
      function dexAttack(d) {
        function group(label, cls, arr) {
          var tags = arr.length
            ? arr.map(function (def) {
                return '<span class="dex-atk__tag">' + dexTypeTag(def, DEX_TYPE_ZH[def]) + '</span>';
              }).join('')
            : '<span class="dex-atk__none ui">—</span>';
          return '<span class="dex-atk__group"><b class="dex-atk__m dex-atk__m--' + cls + '">' +
            label + '</b><span class="dex-atk__tags">' + tags + '</span></span>';
        }
        return d.types.map(function (t) {
          var row = DEX_CHART[t.en] || {};
          var double = [], half = [], zero = [];
          DEX_TYPE_ORDER.forEach(function (def) {
            var m = row[def];
            if (m === 2) double.push(def);
            else if (m === 0.5) half.push(def);
            else if (m === 0) zero.push(def);
          });
          return '          <div class="dex-atk__row"><span class="dex-atk__type">' +
            dexTypeTag(t.en, t.zh) + '</span><span class="dex-atk__groups">' +
            group('×2', 'double', double) +
            group('×½', 'half', half) +
            group('×0', 'zero', zero) +
            '</span></div>';
        }).join('\n');
      }

      var DEX_GROWTH_ZH = {
        'slow': '慢', 'medium': '中等', 'fast': '快', 'medium-slow': '中等偏慢',
        'fast-then-very-slow': '先快后慢', 'slow-then-very-fast': '先慢后快'
      };
      var DEX_HABITAT_ZH = {
        'grassland': '草原', 'mountain': '山地', 'waters-edge': '水边', 'forest': '森林',
        'rough-terrain': '崎岖地形', 'cave': '洞穴', 'urban': '城市', 'sea': '大海', 'rare': '稀有'
      };
      var DEX_COLOR_ZH = {
        'green': '绿色', 'red': '红色', 'blue': '蓝色', 'white': '白色', 'brown': '咖啡色',
        'yellow': '黄色', 'purple': '紫色', 'pink': '粉色', 'gray': '灰色', 'black': '黑色'
      };

      /* ---- 详情页各区块 ---- */
      function dexGender(rate) {
        if (rate == null) return '';
        if (rate === -1) return '无性别';
        if (rate === 0) return '只有雄性';
        if (rate === 8) return '只有雌性';
        var f = Math.round(rate / 8 * 1000) / 10;
        return '雄性 ' + (Math.round((100 - f) * 10) / 10) + '% · 雌性 ' + f + '%';
      }
      function dexFacts(d) {
        var rows = [];
        function row(k, v) { rows.push('            <dt>' + k + '</dt><dd>' + v + '</dd>'); }
        row('分类', esc(d.genus_zh || '—'));
        row('身高', (d.height_dm / 10).toFixed(1) + ' m');
        row('体重', (d.weight_hg / 10).toFixed(1) + ' kg');
        var gender = dexGender(d.gender_rate);
        if (gender) row('性别比例', esc(gender));
        if (DEX_GROWTH_ZH[d.growth_rate]) row('成长速度', DEX_GROWTH_ZH[d.growth_rate]);
        if (DEX_COLOR_ZH[d.color]) row('颜色', DEX_COLOR_ZH[d.color]);
        if (DEX_HABITAT_ZH[d.habitat]) row('栖息地', DEX_HABITAT_ZH[d.habitat]);
        var ev = (d.stats || []).filter(function (st) { return st.effort > 0; })
          .map(function (st) { return (st.zh || st.en) + ' +' + st.effort; }).join('、');
        if (ev) row('努力值产出', esc(ev));
        row('捕获率', d.capture_rate == null ? '—' : String(d.capture_rate));
        row('基础经验', d.base_exp == null ? '—' : String(d.base_exp));
        row('引入世代', '第 ' + d.gen + ' 世代');
        if (d.is_legendary) row('标记', '传说的宝可梦');
        if (d.is_mythical) row('标记', '幻之宝可梦');
        return rows.join('\n');
      }

      function dexStats(d) {
        /* 用 grid 而不是 table：表格里给最后列写百分比宽度，剩下那截永远空着
           （实测 PC 上进度条只铺到 65% 就断了）。grid 的 1fr 一定吃满剩余宽度。 */
        var out = d.stats.map(function (st) {
          var pct = Math.max(3, Math.min(100, Math.round(st.base / 160 * 100)));
          return '          <div class="dex-stat"><span class="dex-stat__k">' + esc(st.zh || st.en) +
            '</span><span class="dex-stat__v">' + st.base +
            '</span><span class="dex-stat__bar"><i style="width:' + pct + '%"></i></span></div>';
        });
        out.push('          <div class="dex-stat dex-stat--total"><span class="dex-stat__k">合计</span>' +
          '<span class="dex-stat__v">' + d.stats_total + '</span><span></span></div>');
        return out.join('\n');
      }

      function dexAbilities(d) {
        return d.abilities.map(function (a) {
          var eff = a.effect_en
            ? '<details class="dex-ability__effect"><summary>效果说明（英文原文）</summary>' +
              '<p>' + esc(a.effect_en) + '</p></details>'
            : '';
          return '          <li><b>' + esc(a.zh || a.en) + '</b>' +
            (a.hidden ? '<span class="tag">隐藏特性</span>' : '') + eff + '</li>';
        }).join('\n');
      }

      /* 节点下面那一行小字：这次站长要的「怎么进化」。
         站长 2026-11-11：「我看到没有记录如何进化？」——原来只写「道具」「亲密度」，
         看不出是哪个道具、白天还是夜晚、亲密度要多少。 */
      function dexEvoCond(n) {
        /* 当前这只自己也要写条件：站长问的「怎么进化」十有八九问的就是打开的这一只。
           原来这里 `if (n.id === curId) return ''` 把主角自己跳过了，
           脱壳忍者那种页面就只剩「土居忍士 → 脱壳忍者」两个方块，中间什么都没写。 */
        var txt = n.evo_zh || '';
        if (!txt) return '';
        var vg = n.evo_full && n.evo_full.version_group;
        var scope = vg ? (DEX_VERSION_GROUPS[vg] || '版本未标注') : '版本未标注';
        /* 版本组只表示这条主条件的资料来源，不代表它只在该版本生效。
           替代条件改为图下可展开列表，手机和键盘都能看到，不再只藏在 title。 */
        return '<em class="dex-evo__cond">' + esc(txt) +
          '<span class="dex-evo__version">参考版本：' + esc(scope) + '</span></em>';
      }

      function dexEvoNode(n, curId, root, alts) {
        if (n.evo_alt && n.evo_alt.length && !alts.some(function (x) { return x.id === n.id; })) {
          alts.push(n);
        }
        /* 2026-11-11 多世代：链接目标按 id 反查这一只真正收在哪一代的目录里，
           不然 196 太阳伊布会指到 /dex/196/（GEN 2 在 /dex/gen2/196/）。
           有没有资格给链接，只看有没有数据文件（in_scope 是抓取时按文件算的，
           本轮新抓的世代会把老文件里的 in_scope 更新过来，见 dex_fetch.py --fix-chains）。 */
        var tgt = DEX_BY_ID[n.id];
        var cls = 'dex-evo__node' +
          (n.id === curId ? ' dex-evo__node--cur' : '') +
          (tgt ? '' : ' dex-evo__node--off');
        /* 精灵图单独下过（圈外的 37 只也下了），所以能画就画 */
        var hasPng = !!get('src/img/dex/' + pad4(n.id) + '.png');
        var inner = (hasPng
          ? '<img src="' + root + 'assets/img/dex/' + pad4(n.id) + '.png" width="56" height="56" alt="" loading="lazy">'
          : '') + '<span>' + esc(n.zh || n.en) + '</span>' + dexEvoCond(n, curId);
        if (!tgt) return '<span class="' + cls + '">' + inner + '</span>';
        return '<a class="' + cls + '" href="' + root + dexDir(tgt.gen) + pad3(n.id) + '/">' +
          inner + '</a>';
      }

      /* 只画「根 → 当前这只」这条线，同族的其它分支另起一行挂个小列表。
         伊布那种一条根分八叉的链，硬画成一排箭头会糊成一团。 */
      function dexEvo(d, root) {
        if (!d.evolution) return '        <p class="spec-note">这只没有进化链。</p>';
        var tree = d.evolution.tree, path = null, alts = [];
        (function dfs(node, acc) {
          var cur = acc.concat([node]);
          if (node.id === d.id) { path = cur; return true; }
          for (var i = 0; i < node.evolves_to.length; i++) {
            if (dfs(node.evolves_to[i], cur)) return true;
          }
          return false;
        })(tree, []);
        if (!path) path = [tree];
        /* 单节点链 = 这只不会进化（肯泰罗、袋兽这些），画一个孤零零的块没意义 */
        if (path.length === 1 && !(path[0].evolves_to || []).length) {
          return '        <p class="spec-note">这只不会进化。</p>';
        }

        /* 2026-11-14 站长改选「方案 D · 完整链」：单线进化链一律从根画到顶。
           原来只画到「当前这只」，001 根形态就一个孤块、002 中间形态两段 +
           一行「进一步进化」，390 手机上右侧还空 101px。现在沿唯一孩子一路
           延伸到链顶：001/002/003 都呈现 001→002→003 三段等分铺满，当前形态
           照旧高亮；到顶后 kids 为空，「进一步进化」那行自然不再生成。
           「每个节点恰好 1 个孩子」是硬条件：伊布这种 8 分支根形态必须保持
           单块 + 8 个分支行，否则 8 个方块会被铺成一排糊掉。 */
        var guard = 0, tail = path[path.length - 1];
        while (tail.evolves_to && tail.evolves_to.length === 1 && guard++ < 20) {
          tail = tail.evolves_to[0];
          path = path.concat([tail]);
        }

        /* 2026-11-28（P2-1）：ul 只允许 li 作为直接子元素。
           每个 li 是一个进化步骤，箭头紧跟节点；单节点链加 is-single，
           桌面布局据此保持原来的 96px 小方块，不再依赖 :only-child。 */
        var parts = path.map(function (n, i) {
          var arrow = i < path.length - 1
            ? '<span class="dex-evo__arrow" aria-hidden="true">→</span>'
            : '';
          return '<li class="dex-evo__item' +
            (path.length === 1 ? ' dex-evo__item--single' : '') + '">' +
            dexEvoNode(n, d.id, root, alts) + arrow + '</li>';
        });

        var html = '        <ul class="dex-evo">\n          ' + parts.join('\n          ') + '\n        </ul>';

        /* 当前这只还能往下进化的话，把下一阶也列出来 —— 伊布这种是根节点，
           只画「根→当前」等于什么都没画，8 个进化形态全藏在数据里。 */
        var last = path[path.length - 1];
        var kids = last.evolves_to || [];
        if (kids.length) {
          html += '\n        <p class="dex-evo__sib"><span class="ui">进一步进化：</span>' +
            kids.map(function (c) {
              return '<span class="dex-evo__step">' +
                '<span class="dex-evo__arrow">→</span>' +
                dexEvoNode(c, d.id, root, alts) + '</span>';
            }).join(' ') + '</p>';
        }

        /* 同族其它分支：当前这只还有一个爹，爹又生了别的孩子（飞天螳螂 / 巨钳螳螂） */
        var parent = null;
        (function find(node) {
          if (node.evolves_to.some(function (c) { return c.id === d.id; })) { parent = node; return true; }
          return node.evolves_to.some(find);
        })(tree);
        if (parent && parent.evolves_to.length > 1) {
          var sib = parent.evolves_to.filter(function (c) { return c.id !== d.id; });
          html += '\n        <p class="dex-evo__sib"><span class="ui">同族其它分支：</span>' +
            '<span class="dex-evo__step"><span class="dex-evo__arrow">←</span>' + dexEvoNode(parent, d.id, root, alts) + '</span>' +
            sib.map(function (c) {
              return '<span class="dex-evo__step"><span class="dex-evo__arrow">→</span>' +
                dexEvoNode(c, d.id, root, alts) + '</span>';
            }).join(' ') + '</p>';
        }
        if (alts.length) {
          var altCount = alts.reduce(function (sum, n) {
            return sum + (n.evo_alt_n || n.evo_alt.length);
          }, 0);
          html += '\n        <details class="dex-evo__alts"><summary>其他版本条件（' + altCount + '）</summary>' +
            '<ul>' + alts.map(function (n) {
              var total = n.evo_alt_n || n.evo_alt.length;
              var missing = total > n.evo_alt.length
                ? '<span class="dex-evo__missing">另有 ' + (total - n.evo_alt.length) + ' 种条件未收录</span>'
                : '';
              return '<li><b>' + esc(n.zh || n.en) + '：</b>' + esc(n.evo_alt.join('；')) + missing + '</li>';
            }).join('') + '</ul>' +
            '<p>这些条件来自其他版本组；当前数据未保留每条条件对应的具体版本，不据此判断某个版本能否进化。</p>' +
            '</details>';
        }
        return html;
      }

      function dexMoveTable(rows, label) {
        if (!rows.length) return '';
        var head = '<thead><tr><th scope="col">等级</th><th scope="col">招式</th><th scope="col">属性</th><th scope="col">分类</th>' +
          '<th scope="col">威力</th><th scope="col">命中</th><th scope="col">PP</th></tr></thead>';
        var body = rows.map(function (m) {
          var name = m.zh || m.en;
          var type = m.type_zh || m.type || '—';
          var cls = DEX_CLASS[m.class] || '—';
          return '<tr data-dex-move-row data-move-name="' + esc(name) + '" data-move-en="' + esc(m.en || '') + '"' +
            ' data-move-type="' + esc(type) + '" data-move-class="' + esc(m.class || '') + '"' +
            ' data-level="' + esc(m.level == null ? '' : m.level) + '"' +
            ' data-power="' + esc(m.power == null ? '' : m.power) + '"' +
            ' data-accuracy="' + esc(m.accuracy == null ? '' : m.accuracy) + '"' +
            ' data-pp="' + esc(m.pp == null ? '' : m.pp) + '">' +
            '<td class="num">' + (m.level == null ? '—' : m.level) + '</td>' +
            '<td>' + esc(name) + '</td>' +
            '<td>' + dexTypeTag(m.type, m.type_zh) + '</td>' +
            '<td>' + cls + '</td>' +
            '<td class="num">' + (m.power == null ? '—' : m.power) + '</td>' +
            '<td class="num">' + (m.accuracy == null ? '—' : m.accuracy) + '</td>' +
            '<td class="num">' + (m.pp == null ? '—' : m.pp) + '</td></tr>';
        }).join('\n');
        /* 无脚本时保留完整七列表格，窄屏由外层区域横向滚动；脚本运行后才切换为手机卡片。
           区域可聚焦，键盘用户也能用方向键滚动，不会像 display:none 列那样丢掉数据。 */
        return '<div class="dex-moves-table-wrap" role="region" aria-label="' + esc(label + '完整招式表，可横向滚动') + '" tabindex="0">' +
          '<table class="dex-moves"><caption class="sr-only">' + esc(label + '，共 ' + rows.length + ' 个招式') + '</caption>' +
          head + '<tbody>\n' + body + '\n</tbody></table></div>';
      }

      function dexMoveGroup(rows, label, method) {
        var attrs = 'class="dex-moves-group" data-dex-move-group data-move-method="' + method + '" data-label="' + esc(label) + '"';
        var count = '<span data-dex-group-count>' + rows.length + '</span>';
        var table = dexMoveTable(rows, label);
        if (method === 'level-up') {
          return '<section ' + attrs + '><h3 class="dex-moves-group__title">' + esc(label) +
            '（' + count + '）</h3>' + table + '</section>';
        }
        return '<details ' + attrs + '><summary>' + esc(label) + '（' + count + '）</summary>' + table + '</details>';
      }

      function dexMoves(d) {
        if (!d.moves.length) return '        <p class="spec-note">没有可学招式的记录。</p>';
        var g = { 'level-up': [], egg: [], tutor: [], machine: [], other: [] };
        d.moves.forEach(function (m) {
          (Object.prototype.hasOwnProperty.call(g, m.method) ? g[m.method] : g.other).push(m);
        });

        /* 控件默认隐藏，dex.js 成功建立桌面表 / 手机卡配对后才显示。
           关脚本或脚本失败时，完整表格仍可阅读和横滑，不把静态内容绑在交互上。 */
        var html = '<div class="dex-moves-panel" data-dex-moves data-total="' + d.moves.length + '">' +
          '<div class="dex-moves-tools" id="dex-moves-tools" role="group" aria-label="搜索、筛选和排序招式" aria-describedby="dex-moves-status" hidden>' +
          '<div class="dex-moves-tools__search"><label for="dex-move-q">搜索招式</label>' +
          '<input id="dex-move-q" type="search" placeholder="名称、英文名或属性" autocomplete="off" aria-controls="dex-moves-groups"></div>' +
          '<div><label for="dex-move-class">分类</label><select id="dex-move-class" aria-controls="dex-moves-groups">' +
          '<option value="all">全部分类</option><option value="physical">物理</option><option value="special">特殊</option><option value="status">变化</option></select></div>' +
          '<div><label for="dex-move-sort">排序</label><select id="dex-move-sort" aria-controls="dex-moves-groups">' +
          '<option value="default">数据顺序</option><option value="level">等级从低到高</option><option value="power">威力从高到低</option>' +
          '<option value="accuracy">命中从高到低</option><option value="pp">PP 从多到少</option></select></div>' +
          '<button class="dex-moves-tools__clear" type="button" data-dex-moves-clear disabled>清除</button>' +
          '</div>' +
          '<p class="dex-moves-status" id="dex-moves-status" role="status" aria-live="polite" aria-atomic="true">共 ' + d.moves.length + ' 个招式</p>' +
          '<p class="dex-moves-empty" id="dex-moves-empty" hidden>没有符合条件的招式，请换个关键词或清除筛选。</p>' +
          '<div class="dex-moves-groups" id="dex-moves-groups">';

        if (g['level-up'].length) html += '\n        ' + dexMoveGroup(g['level-up'], '升级招式', 'level-up');
        else html += '\n        <p class="spec-note">这只没有升级招式。</p>';

        [['machine', '招式学习器'], ['egg', '蛋招式'], ['tutor', '教学招式'], ['other', '其他招式']].forEach(function (x) {
          if (!g[x[0]].length) return;
          html += '\n        ' + dexMoveGroup(g[x[0]], x[1], x[0]);
        });
        return html + '\n        </div></div>';
      }

      /* ---- 列表页 ---- */
      function dexCell(d, root) {
        var kw = (d.name_zh + ' ' + d.name_en + ' ' + pad3(d.id)).toLowerCase();
        var ts = d.types.map(function (t) { return t.en; }).join(',');
        return '          <li data-name="' + esc(kw) + '" data-label="' + esc(d.name_zh) + '" data-en="' + esc(d.name_en) + '"' +
          ' data-id="' + d.id + '" data-gen="' + d.gen + '" data-types="' + esc(ts) + '">' +
          '<a class="dex-cell" href="' + pad3(d.id) + '/">' +
          '<span class="dex-cell__no"><span class="dex-cell__no-k">No.</span>' + pad3(d.id) + '</span>' +
          '<img class="dex-cell__img" src="' + root + 'assets/img/dex/' + pad4(d.id) + '.png" ' +
          'width="72" height="72" alt="" loading="lazy">' +
          '<span class="dex-cell__name">' + esc(d.name_zh) + '</span>' +
          '<span class="dex-cell__types">' +
          d.types.map(function (t) { return dexTypeTag(t.en, t.zh); }).join('') +
          '</span></a>' +
          '<button class="dex-fav" type="button" data-dex-fav="' + d.id + '" aria-pressed="false"' +
          ' aria-label="收藏 ' + esc(d.name_zh) + '" title="收藏 ' + esc(d.name_zh) + '" hidden>☆</button></li>';
      }

      /* 2026-11-11：原来按编号每 32 只折一个 <details>，站长说「精灵下拉很长」。
         现在整份平铺，翻页交给列表页脚本（每页 = 列数 × 行数）；关掉脚本不分页，全部可见。
         多世代后每人一份清单，只出自己那一代的。 */
      function dexCells(list, root) {
        return list.map(function (d) { return dexCell(d, root); }).join('\n');
      }

      /* 世代选择：已收录的给链接（各自目录），没抓的占位不链接，避免死链。
         名单在 data/dex/generations.json，以后抓新世代只要把 status 改成 live。 */
      function dexGens(curGen, root) {
        return (Object.keys(DEX_GEN_INFO).map(Number).sort(function (a, b) { return a - b; }))
          .map(function (g) {
            var info = DEX_GEN_INFO[g];
            var n = (DEX_BY_GEN[g] || []).length;
            var isLive = info.status === 'live' && n > 0 && DEX_LIVE_GENS.indexOf(g) >= 0;
            var inner = '<span class="dex-gen__no">GEN ' + g + '</span>' +
              '<span class="dex-gen__region">' + esc(info.region || '') + '</span>' +
              '<span class="dex-gen__n">' + (isLive ? n + ' 只' : '待补') + '</span>';
            if (!isLive) {
              return '            <span class="dex-gen is-todo" title="第 ' + g + ' 世代还没收录">' +
                inner + '</span>';
            }
            var href = g === curGen ? './' : root + dexDir(g);
            return '            <a class="dex-gen is-live"' +
              (g === curGen ? ' aria-current="page"' : '') +
              ' href="' + href + '" title="第 ' + g + ' 世代 · ' + n + ' 只">' + inner + '</a>';
          }).join('\n');
      }

      /* 面包屑：GEN 1 只到「宝可梦图鉴」，2 代起多一层地区名。
         详情页要能一路退回自己那一代的列表，不能都指 /dex/。 */
      function dexCrumb(gen, root, region, isList) {
        if (isList) {
          /* GEN 1 的列表页就是「宝可梦图鉴」本身，当前项由这里出 */
          /* 2026-11-22 17:05：面包屑不再写当前页（就是下面的大标题），只留上级 */
          if (gen === 1) return '';
          return ' <span aria-hidden="true">›</span> <a href="' + root + 'dex/">宝可梦图鉴</a>';
        }
        var up = '<a href="' + root + 'dex/">宝可梦图鉴</a>';
        if (gen === 1) return up;
        return up + ' <span aria-hidden="true">›</span> <a href="' + root + dexDir(gen) + '">' + esc(region) + '</a>';
      }

      /* ---- 机身外壳：列表页和 151 个详情页共用一份，改一处全站跟着变 ---- */
      function pdexTop(brand) {
        return '    <div class="pdex__step">\n' +
          '      <span class="pdex__lens" aria-hidden="true"></span>\n' +
          '      <span class="pdex__leds" aria-hidden="true"><i></i><i></i><i></i></span>\n' +
          '      <span class="pdex__brand">POKéDEX <b>' + brand + '</b></span>\n' +
          '    </div>';
      }

      /* 底部按键区（2026-11-11 站长实拍后重做，方案 F「真机还原」）。
         原来的排布有 6 处硬伤（站长实拍放大逐条核对出来的）：
           1) 「返回上一页」是个横向黑长方块，5 个 12px 汉字挤成一团 —— 真机没有长条键；
           2) B 键是方块（58×42）—— GBA 的 A/B 是圆键；
           3) 左边孤零零一个黑圆点 + 一条不明绿条，没有含义；
           4) 右侧 4×4 蓝色键盘格太扎眼，饱和蓝压过红色机身 —— 真机那个位置是喇叭网；
           5) 最右黄金圆点悬空，像误画的点；
           6) 中间那行小字直接飘在红壳上，像网页说明。
         现在照 GBA SP 重排：左十字键 / 中 START+SELECT 两颗小椭圆 / 右下 B（左下）
         与返回（右上）斜排圆键 / 右边一片喇叭网，说明文字全部降成键下丝印。
         这段是静态 HTML：关掉脚本，链接照样点得动。 */
      function pdexPad(o) {
        function arm(dir, href, label, isPage) {
          var cls = 'pdex__arm pdex__arm--' + dir;
          var glyph = dir === 'l' ? '←' : '→';
          if (isPage) {
            return '<button class="' + cls + '" type="button" data-dex-page="' +
              (dir === 'l' ? 'prev' : 'next') + '" aria-label="' + esc(label) + '">' + glyph + '</button>';
          }
          if (!href) {
            return '<span class="' + cls + ' is-off" aria-hidden="true">' + glyph + '</span>';
          }
          return '<a class="' + cls + '" href="' + href + '" aria-label="' + esc(label) + '">' + glyph + '</a>';
        }
        return '      <div class="pdex__pad" role="navigation" aria-label="' + esc(o.nav) + '">\n' +
          '        <span class="pdex__grp pdex__grp--dpad">\n' +
          '          <span class="pdex__dpad" role="group" aria-label="' + esc(o.dpad) + '">' +
          arm('l', o.prev, o.prevLabel, o.isPage) + arm('r', o.next, o.nextLabel, o.isPage) + '</span>\n' +
          '          <span class="pdex__silk">' + esc(o.silkDpad) + '</span>\n' +
          '        </span>\n' +
          '        <span class="pdex__grp pdex__grp--mid" aria-hidden="true">\n' +
          '          <span class="pdex__mini">SELECT</span>\n' +
          '          <span class="pdex__mini pdex__mini--sta">START</span>\n' +
          '        </span>\n' +
          '        <span class="pdex__grp pdex__grp--ab">\n' +
          '          <span class="pdex__col">\n' +
          '            <a class="pdex__key pdex__key--b" href="' + o.back + '"' +
          (o.backData ? ' ' + o.backData : '') +
          ' aria-label="' + esc(o.backLabel) + '">B</a>\n' +
          '            <span class="pdex__silk">回图鉴</span>\n' +
          '          </span>\n' +
          '          <span class="pdex__col">\n' +
          '            <a class="pdex__key pdex__key--back" href="' + o.back + '" data-dex-back' +
          ' aria-label="返回上一页" title="返回上一页">←</a>\n' +
          '            <span class="pdex__silk">返回上一页</span>\n' +
          '          </span>\n' +
          '        </span>\n' +
          '        <span class="pdex__kbd" aria-hidden="true">' + new Array(17).join('<i></i>') + '</span>\n' +
          '      </div>\n' +
          /* 脚本跟在按键后面，元素已经解析完；两个图鉴页共用这一段，不必在模板里各写一遍。
             只在「来源是本站在内」时才历史后退，从搜索引擎直接进来的照 href 走图鉴首页。 */
          '      <script>(function () {\n' +
          '  var b = document.querySelector("[data-dex-back]");\n' +
          '  if (!b) return;\n' +
          '  b.addEventListener("click", function (e) {\n' +
          '    var r = document.referrer || "";\n' +
          '    if (history.length > 1 && r && r.indexOf(location.origin) === 0) { e.preventDefault(); history.back(); }\n' +
          '  });\n' +
          '})();</script>';
      }

      /* 属性筛选一旦启用就是跨九代搜索，因此固定展示全 18 类。
         GEN 1 也会出现钢 / 恶 / 妖精，这不是空按钮：点它会检索后面世代。 */
      function dexFilterBtns() {
        return DEX_TYPE_ORDER.map(function (k) {
          return '        <button type="button" data-type="' + k + '" aria-pressed="false">' +
            esc(DEX_TYPE_ZH[k] || k) + '</button>';
        }).join('\n');
      }

      /* 18×18 属性相克全表：行 = 攻击方，列 = 防守方。
         2026-12-03 站长点名加在 dex/index.html，默认收起，details/summary
         不依赖脚本。只喂给第一世代列表页（唯一可索引的图鉴页），
         其余 8 个世代页传空字符串，避免同一张 324 格表复制 8 份。 */
      function dexTypeMatrix() {
        function cell(atk, def) {
          var m = (DEX_CHART[atk] || {})[def];
          if (m === 2) return '<td class="dex-matrix__td dex-matrix__td--double">×2</td>';
          if (m === 0.5) return '<td class="dex-matrix__td dex-matrix__td--half">×½</td>';
          if (m === 0) return '<td class="dex-matrix__td dex-matrix__td--zero">×0</td>';
          return '<td class="dex-matrix__td"></td>';
        }
        var head = '            <tr><th scope="col" class="dex-matrix__corner">' +
          '<span class="sr-only">攻击属性 \\ 防守属性</span></th>' +
          DEX_TYPE_ORDER.map(function (k) {
            return '<th scope="col" class="dex-matrix__th"><span class="dex-matrix__vh">' +
              esc(DEX_TYPE_ZH[k]) + '</span></th>';
          }).join('') + '</tr>';
        var body = DEX_TYPE_ORDER.map(function (atk) {
          return '            <tr><th scope="row" class="dex-matrix__rh">' + esc(DEX_TYPE_ZH[atk]) +
            '</th>' + DEX_TYPE_ORDER.map(function (def) { return cell(atk, def); }).join('') + '</tr>';
        }).join('\n');
        return '  <section class="dex-matrix-sec" aria-labelledby="dex-matrix-h">\n' +
          '    <h2 class="label-tab" id="dex-matrix-h">属性相克全表</h2>\n' +
          '    <details class="dex-matrix">\n' +
          '      <summary>18 攻击属性 × 18 防守属性（点开查看）</summary>\n' +
          '      <p class="dex-note">行是攻击方，列是防守方。×2 效果绝佳，×½ 效果不佳，×0 无效，空白为 ×1。只按属性计算，不含特性、道具、太晶化、特殊招式与天气。</p>\n' +
          '      <div class="dex-matrix__wrap" role="region" aria-label="18×18 属性相克表，可横向滚动" tabindex="0">\n' +
          '        <table class="dex-matrix__table">\n' +
          '          <caption class="sr-only">宝可梦属性相克表：第一行是防守属性，第一列是攻击属性</caption>\n' +
          '          <thead>\n' + head + '\n          </thead>\n' +
          '          <tbody>\n' + body + '\n          </tbody>\n' +
          '        </table>\n' +
          '      </div>\n' +
          '    </details>\n' +
          '  </section>';
      }

      /* extraHead 是一次性拼进 <head> 的，里面再写 {{ROOT}} 不会被二次替换，
         所以这里按页面实际层级算好纯相对路径（三层深的 gen2 详情页是 ../../../）。 */
      function dexHead(p) {
        return '<link rel="stylesheet" href="' + rootFor(p) + 'assets/css/dex.css?v=' + VERSION + '">';
      }

      DEX_LIVE_GENS.forEach(function (gen) {
        var list = DEX_BY_GEN[gen];
        var region = dexRegion(gen);
        var dir = dexDir(gen);
        var listPath = dir + 'index.html';
        var listRoot = rootFor(listPath);

        page('dexlist', {
          DEX_GEN: gen,
          DEX_REGION: esc(region),
          DEX_COUNT: list.length,
          DEX_DATE: esc(DEX_META.fetched_at || '—'),
          DEX_SEARCH_HREF: '#dex-q',
          DEX_INDEX_VERSION: DEX_SEARCH_VERSION,
          DEX_TYPE_ZH_JSON: JSON.stringify(DEX_TYPE_ZH),
          /* 标题区右栏的卡带编号：取自 generations.json 的 range，9 张列表页各不同 */
          DEX_RANGE: esc(String((DEX_GEN_INFO[gen] || {}).range || '')),
          DEX_CRUMB: dexCrumb(gen, listRoot, region, true),
          DEX_FILTER_BTNS: dexFilterBtns(),
          DEX_CELLS: dexCells(list, listRoot),
          DEX_GENS: dexGens(gen, listRoot),
          /* 只在第一世代列表页（= /dex/ 首页，唯一可索引的图鉴页）放全表。 */
          DEX_MATRIX: gen === 1 ? dexTypeMatrix() : '',
          PDEX_TOP: pdexTop('GEN ' + gen),
          PDEX_PAD: pdexPad({
            nav: '图鉴翻页 / 返回',
            dpad: '上一页 / 下一页',
            isPage: true,
            /* 站长 2026-11-11：B 键要回「图鉴首页」，不是回站内工具页。
               列表页本身就是这一代的图鉴首页，所以这里指 ./（第一页），
               脚本会拦截点击、清掉筛选和搜索再回第一页，不刷新整页。 */
            back: './',
            backData: 'data-dex-home',
            backLabel: '回到图鉴首页',
            silkDpad: '翻页'
          })
        }, listPath, {
          /* 图鉴是站内工具，不属于任何分类：顶栏不预亮页签（P1-1） */
          cat: '__none__',
          title: '宝可梦图鉴 · ' + region + ' ' + list.length + ' 只 · ' + C.siteName,
          desc: '站点版宝可梦图鉴，' + region + ' ' + list.length + ' 只：属性、种族值、特性、进化链、招式表，' +
            '每只一个独立页面。第 ' + gen + ' 世代，全国编号 ' + (DEX_GEN_INFO[gen] || {}).range + '。数据来自 PokéAPI，图鉴说明部分取自神奇宝贝百科。',
          extraHead: dexHead(listPath),
          extraBody: '<script src="' + listRoot + 'assets/js/dex-local.js?v=' + VERSION + '" defer></script>',
          bodyClass: 'page-dex',
          /* 2026-11-20 站长拍板：图鉴只留 /dex/ 首页（= 第一世代列表页）可收录，
             另外 8 个世代列表页 + 1025 只详情页全部 noindex, follow 且不进 sitemap。
             理由：图鉴 1034 条占 sitemap 96.6%，内容与全网几十个图鉴站重复、又没外链，
             排不上去还稀释主题；把权重让给 36 个主页面。
             用 follow 不用 nofollow：内链权重照样往下传，用户从搜索进来还能一路点下去。 */
          noindex: gen !== 1,
          /* 2026-11-22：图鉴不算 51LA 统计。1034 页，点几下就几万 PV，
             后台真实访问量会被淹没。 */
          noAnalytics: true
        });
        if (gen === 1) DEX_SITEMAP.push({ loc: '/' + dir, pri: '0.7' });

        list.forEach(function (d, i) {
          var p = dir + pad3(d.id) + '/index.html';
          var root = rootFor(p);
          var prev = list[i - 1], next = list[i + 1];
          var nav = (prev
            ? '<a href="../' + pad3(prev.id) + '/">‹ No.' + pad3(prev.id) + ' ' + esc(prev.name_zh) + '</a>'
            : '<span class="is-off">已经是第一只</span>') +
            (next
              ? '<a href="../' + pad3(next.id) + '/">No.' + pad3(next.id) + ' ' + esc(next.name_zh) + ' ›</a>'
              : '<span class="is-off">已经是最后一只</span>');

          page('dex', {
            DEX_NO: pad3(d.id),
            DEX_IMG: pad4(d.id),
            DEX_SEARCH_HREF: '../#dex-q',
            DEX_CRUMB: dexCrumb(gen, root, region, false),
            PDEX_TOP: pdexTop('No.' + pad3(d.id)),
            PDEX_PAD: pdexPad({
              nav: '上一只 / 下一只 / 回图鉴首页 / 返回上一页',
              dpad: '上一只 / 下一只',
              prev: prev ? '../' + pad3(prev.id) + '/' : '',
              next: next ? '../' + pad3(next.id) + '/' : '',
              prevLabel: prev ? '上一只：' + prev.name_zh : '已经是第一只',
              nextLabel: next ? '下一只：' + next.name_zh : '已经是最后一只',
              /* 回的是「这一代的图鉴首页」，不是统一的 /dex/ */
              back: '../',
              backLabel: '回到图鉴首页',
              silkDpad: '上一只 / 下一只'
            }),
            DEX_NAME: esc(d.name_zh),
            DEX_SUB: esc([d.name_en, d.name_ja, d.genus_zh].filter(Boolean).join(' · ')),
            DEX_TYPES: d.types.map(function (t) { return dexTypeTag(t.en, t.zh); }).join(''),
            DEX_ENTRY_JSON: esc(JSON.stringify({
              i: d.id, n: d.name_zh, e: d.name_en || '', g: d.gen,
              t: d.types.map(function (t) { return t.en; }), u: 'dex/' + pad3(d.id) + '/'
            })),
            DEX_FACTS: dexFacts(d),
            DEX_FLAVOR: esc(d.flavor_zh[0] || '这只暂时没有中文图鉴说明。'),
            DEX_FLAVOR_MORE: (function () {
              var more = (d.flavor_zh || []).slice(1).filter(function (t) { return t && String(t).trim(); });
              if (!more.length) return '';
              return '<details class="dex-flavor__more"><summary>更多图鉴说明（共 ' + (more.length + 1) + ' 条）</summary>' +
                '<ol class="dex-flavor__list">' + more.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
                '</ol></details>';
            })(),
            DEX_STATS: dexStats(d),
            DEX_ABILITIES: dexAbilities(d),
            DEX_DEFENSE: dexDefense(d),
            DEX_ATTACK: dexAttack(d),
            DEX_EVO: dexEvo(d, root),
            DEX_MOVES: dexMoves(d),
            DEX_NAV: '        ' + nav
          }, p, {
            cat: '__none__',
            title: d.name_zh + '（No.' + pad3(d.id) + '）· 宝可梦图鉴 · ' + C.siteName,
            desc: d.name_zh + '：' + d.types.map(function (t) { return t.zh; }).filter(Boolean).join('/') + '属性' +
              (d.genus_zh ? '，' + d.genus_zh : '') +
              '。种族值 ' + d.stats_total + '，' + d.abilities.map(function (a) { return a.zh; }).filter(Boolean).join('、') +
              '。招式 ' + d.moves.length + ' 个。',
            extraHead: dexHead(p),
            extraBody: '<script src="' + root + 'assets/js/dex.js?v=' + VERSION + '" defer></script>' +
              '<script src="' + root + 'assets/js/dex-local.js?v=' + VERSION + '" defer></script>',
            bodyClass: 'page-dex',
            ogType: 'article',
            /* 同上：1025 只详情页全部 noindex, follow，且不进 sitemap。
               站长 2026-11-20 拍板「只留 /dex/ 首页收录，其余 1033 页全 noindex」。 */
            noindex: true,
            /* 同上：图鉴详情页不进统计 */
            noAnalytics: true
          });
        });
      });

    }
    /* 2026-11-22：lastmod 按真实修改日期写，不再一律用出包当天。
       文章 = 「更新」日期（没填用发布日期）；文章列表 / 分类 / 标签 = 其中最新一篇；
       附属页 = 页面头部的「日期」。首页、类目页、史低、工具页每天有采集数据，仍用当天。 */
    function postMod(p) { return (p.updated && p.updated > (p.date || '')) ? p.updated : (p.date || today()); }
    function latestMod(list) {
      var d = '';
      (list || []).forEach(function (p) { var x = postMod(p); if (x > d) d = x; });
      return d || today();
    }
    function pageMod(pg) {
      var raw = get('pages/' + pg.file);
      var d = raw == null ? '' : String(MD.parse(raw).meta.date || '');
      return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today();
    }
    var urls = [{ loc: '/', mod: posts[0] ? posts[0].date : today(), pri: '1.0' }];
    urls.push({ loc: '/week/', mod: today(), pri: '0.8' });
    DEAL_LIVE.forEach(function (d) { urls.push({ loc: '/week/' + d.slug + '/', mod: today(), pri: '0.7' }); });
    /* 2026-12-16：NS 固定聚合页独立生成（不在 DEAL_LIVE 里），单独进 sitemap。
       lastmod 跟数据 updated 走，避免没更新内容时每次构建都虚报当天修改。 */
    urls.push({ loc: '/week/ns/', mod: /^\d{4}-\d{2}-\d{2}$/.test(NS_DEAL.updated || '') ? NS_DEAL.updated : today(), pri: '0.7' });
    cats.forEach(function (c) { if (V.sites.some(function (s) { return s.cat === c.id; })) urls.push({ loc: '/c/' + c.id + '/', mod: today(), pri: '0.8' }); });
    /* 2026-12-01：noindex 的附属页（favs 空页）不进 sitemap，别让引擎收一个「待更新」。 */
    PAGES.forEach(function (pg) { if (!pg.noindex && get('pages/' + pg.file) != null) urls.push({ loc: '/' + pg.slug + '/', mod: pageMod(pg), pri: '0.4' }); });
    urls.push({ loc: '/blog/', mod: latestMod(posts), pri: '0.7' });
    /* 新手页是首屏四条路线的主要落点，优先级排在分类页之后、工具之前 */
    urls.push({ loc: '/start/', mod: today(), pri: '0.7' });
    urls.push({ loc: '/tools/', mod: today(), pri: '0.6' });
    /* 2026-11-17：AI 子站（/ai/）是独立静态目录，不参与 build，但它是本站的一级入口，
       放在 sitemap 里让搜索引擎主动发现，而不是只靠首页那张卡被爬。 */
    if ((C.quickLinks || []).some(function (q) {
      return /\/ai\/?$/.test(String(q.url || ''));
    })) {
      urls.push({ loc: '/ai/', mod: today(), pri: '0.6' });
    }
    /* 宝可梦专区 /pokemon/：同人游戏导航一级入口 */
    urls.push({ loc: '/pokemon/', mod: today(), pri: '0.6' });
    /* 宝可梦图鉴：每一代的列表页 + 每只详情页（多世代后由 dex 段直接灌 loc） */
    DEX_SITEMAP.forEach(function (u) {
      urls.push({ loc: u.loc, mod: today(), pri: u.pri });
    });
    C.postCategories.forEach(function (pc) {
      if (posts.filter(function (p) { return p.cat === pc.id; }).length >= 2) urls.push({ loc: '/blog/c/' + pc.id + '/', mod: latestMod(posts.filter(function (p) { return p.cat === pc.id; })), pri: '0.5' });
    });
    Object.keys(tagSlugs).forEach(function (slug) {
      if (tagSlugs[slug].list.length >= 2) urls.push({ loc: '/blog/tag/' + slug + '/', mod: latestMod(tagSlugs[slug].list), pri: '0.4' });
    });
    posts.forEach(function (p) { urls.push({ loc: '/blog/' + p.slug + '/', mod: postMod(p), pri: '0.6' }); });
    ordinaryTools().forEach(function (t) { urls.push({ loc: '/tools/' + t.id + '/', mod: today(), pri: '0.5' }); });
    out('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map(function (u) {
        /* 2026-12-05：lastmod 不许写未来。首页取 posts[0].date，而排期文章的日期可能在未来
           （12-05 时最新一篇写的是 12-08），会连带 /blog/、分类页、标签页一起变成未来日期，
           搜索引擎看到未来日期会降低对整份 sitemap 的信任。这里统一夹到「不晚于今天」。 */
        var mod = (u.mod && u.mod > today()) ? today() : u.mod;
        return '  <url><loc>' + domain + u.loc + '</loc><lastmod>' + mod + '</lastmod><priority>' + u.pri + '</priority></url>';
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

    /* 搜索索引：站点库 + 日常休闲 + 便捷工具 + 文章 + 工具。 */
    var indexSite = function (s, cat, internal) {
      if (!s || !s.name || !s.url) return null;
      var o = { n: s.displayName ? s.displayName + ' ' + s.name : s.name, u: s.url, c: cat, d: s.seo || s.desc || '' };
      if (s.owner_pick) o.p = 1;
      if (internal) o.local = 1;
      return o;
    };
    var idx = {
      sites: V.sites.map(function (s) {
        return indexSite(s, s.cat, /^(?:\.\.?\/|\/|#)/.test(s.url));
      }).filter(Boolean).concat(
        ['film', 'music'].reduce(function (list, key) {
          return list.concat((((C.leisure || {})[key]) || []).map(function (s) {
            return indexSite(s, '日常休闲', /^(?:\.\.?\/|\/|#)/.test(s.url));
          }));
        }, []),
        (C.quickLinks || []).map(function (s) {
          return indexSite(s, '便捷工具', /^(?:\.\.?\/|\/|#)/.test(s.url));
        })
      ).filter(Boolean),
      posts: posts.map(function (p) { return { t: p.title, u: 'blog/' + p.slug + '/', s: p.summary, c: p.cat }; }),
      tools: TOOLS.map(function (t) { return { t: t.title, u: toolRootHref(t), d: t.desc }; })
    };
    var idxJson = JSON.stringify(idx);
    /* 2026-12-26：第 57 篇文章使索引到 30,794 字，首次越过 30KB；按文章稳定增长校准到 36KB（gzip 后约 19KB，单次请求仍轻），超过照旧告警。 */
    if (idxJson.length > 36 * 1024) rep.warnings.push('search-index.json 有 ' + Math.round(idxJson.length / 1024) + 'KB，超过了 36KB 的预算，搜索会变慢。');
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
    /* A5：每模板一份 site.css 的有序子集（口径见 CSS_SPLIT 大注释）。
       「谁都不认识」的规则（类名全站页面不出现、JS 也不碰）不删：每份都带上，
       万一哪天有脚本动态用了，不至于丢样式；量很小，换安心。 */
    (function () {
      /* 史低相关模板固定带上全部 deal-* 规则，不受当天采集数据影响（见 needsForDeal）。 */
      var dealFixed = CSS_SPLIT.needsForDeal();
      ['deals', 'week'].forEach(function (t) {
        if (!TPL_NEEDS[t]) TPL_NEEDS[t] = {};
        Object.keys(dealFixed).forEach(function (u) { TPL_NEEDS[t][u] = 1; });
      });
      var union = {};
      Object.keys(TPL_NEEDS).forEach(function (t) {
        Object.keys(TPL_NEEDS[t]).forEach(function (u) { union[u] = 1; });
      });
      var orphan = {};
      for (var i = 0; i < CSS_SPLIT.unitCount; i++) if (!union[i]) orphan[i] = 1;
      Object.keys(TPL_NEEDS).forEach(function (t) {
        out('assets/css/tpl-' + t + '.css', CSS_SPLIT.render(TPL_NEEDS[t], orphan));
      });
    })();
    /* 图鉴样式只在 /dex/ 页加载，不塞进全站 bundle */
    copyText('src/css/dex.css', 'assets/css/dex.css');
    /* 中文图鉴说明所用数据集的上游 MIT 许可全文，随静态包一起发布。 */
    copyText('src/licenses/pokemon-dataset-zh-MIT.txt', 'licenses/pokemon-dataset-zh-MIT.txt');
    copyText('src/js/sfx.js', 'assets/js/sfx.js');
    copyText('src/js/site.js', 'assets/js/site.js');
    copyText('src/js/deals.js', 'assets/js/deals.js');
    copyText('src/js/ns-deals.js', 'assets/js/ns-deals.js');
    copyText('src/js/dex.js', 'assets/js/dex.js');
    copyText('src/js/dex-local.js', 'assets/js/dex-local.js');
    ordinaryTools().forEach(function (t) {
      var js = text('src/js/tools/' + t.id + '.js');
      if (js == null) { rep.warnings.push('缺少 src/js/tools/' + t.id + '.js，工具页会是静态的。'); return; }
      out('assets/js/tools/' + t.id + '.js', js);
    });
    /* 2026-11-09：budget / psu / tier 不再是独立工具 id，但它们的引擎脚本
       和公共层、总控仍是 tools/build/ 这一页要加载的，显式列出来照常发布。 */
    ['hw-common', 'wizard', 'checklist', 'budget', 'psu', 'tier'].forEach(function (name) {
      var js = text('src/js/tools/' + name + '.js');
      if (js == null) rep.warnings.push('缺少 src/js/tools/' + name + '.js，装机向导会缺一块。');
      else out('assets/js/tools/' + name + '.js', js);
    });

    /* 2026-11-20：字体从 base64 内联改成独立文件。
       原来把 137,848 B 的 woff2 转成 base64 塞进 font-face.css，虚胖到 183,943 B
       （base64 比原始大 33%，而且这串字符 gzip 压不动，实测压完还有 139,316 B）。
       它又是 <head> 里的同步样式表，等于首屏白等 139KB。
       现在拆成 assets/fonts/fusion-pixel.woff2（浏览器能直接 gzip 不到 100KB 的量级、
       也能被缓存单独命中），CSS 只留一行 url()，base.html 里再补一条 preload。 */
    var fontBytes = get('src/fonts/fusion-pixel-12px-zh_hans-subset.woff2');
    if (fontBytes) {
      outBin('assets/fonts/fusion-pixel.woff2', fontBytes);
      out('assets/css/font-face.css', '@font-face{font-family:"FusionPixel";src:url("../fonts/fusion-pixel.woff2?v=' + VERSION + '") format("woff2");font-display:swap;font-weight:normal;font-style:normal;}\n');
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
      } else if (/^content\/blog\/images\//.test(p)) {
        /* 2026-11-05：文章配图搬到 content/blog/images/（MUSE 第 2 节），产物仍然落 assets/posts-images/ */
        if (isBin(file[p])) outBin('assets/posts-images/' + p.replace(/^content\/blog\/images\//, ''), file[p]);
      } else if (/^data\/deal-covers\//.test(p)) {
        /* 2026-11-13 改版 v5：限免封面（banner300）由采集器 --write 时下载进 data/deal-covers/，
           build 原样搬到 assets/deal-covers/ 供 /week/pc/ 顶部大卡引用。
           只搬位图，非位图忽略；90 天保留由采集器负责，build 不删。 */
        if (/\.(jpe?g|png|webp|gif)$/i.test(p) && isBin(file[p])) {
          outBin('assets/deal-covers/' + p.split('/').pop(), file[p]);
        }
      }
    });

    /* ============ 链接复核清单 ============ */
    /* 2026-12-08：原来只有「核验」一列（站长手工填的 verified），180 行里 175 行是空的，
       清单看着像有复核、实际没有。加一列「最近巡检」取 accessCheckedAt —— 巡检每次构建
       都会跑，这一列能直接看出哪些站很久没确认过。核验列保留原义，不合并。 */
    var csv = ['分类,站名,网址,语言,首页,核验,最近巡检'];
    cats.forEach(function (c) {
      V.sites.filter(function (s) { return s.cat === c.id; }).forEach(function (s) {
        rep.links.push(s);
        csv.push([c.name, s.name, s.url, s.lang || '', s.home ? '是' : '否(备用)', s.verified || '', s.accessCheckedAt || '']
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
       可以收录，但必须：排组末、带 nofollow、「与本站无关」徽标、不进四格、
       不标 sponsor、简介写明是干什么的、附近不放广告位。
       2026-11-21：站长要求把「游戏 360」「单游仓鼠」「上帝之右手」「耿库」
       「中文 DOS 遊戲資料庫」这类带游戏文件下载的站按内容归类（复古合集 /
       复古资讯），不再强制挤在「单机游戏 / 第三方资源」一组。
       所以这里只保留「必须标 owner_pick」这一条——位置交给站长按内容定，
       标记带来的安全行为（nofollow / 徽标 / 排组末 / 不进四格 / 一键隐藏）
       一条没减。 */
    var RES_DOMAINS = ['gamer520.com', 'danyoucangshu.xyz', 'youxi360.net',
      'cbepx-me.github.io', 'gengku-games.pages.dev', 'cdosgame.simagame.me',
      'jidiyouxi.com', '123zyk.com', 'kungal.com', 'kfpromax.com', 'touchgal.pro',
      'nekogal.com', 'vlink.cc', 'shinnku.com'];
    var resCount = 0;
    V.sites.forEach(function (s) {
      var hit = RES_DOMAINS.some(function (d) { return (s.url || '').indexOf(d) > -1; });
      if (!hit) return;
      resCount++;
      if (!s.owner_pick) rep.errors.push('「' + s.name + '」是第三方资源站，必须标 owner_pick（否则不会带 nofollow 和「第三方」徽标）。');
      if ((s.tags || []).indexOf('sponsor') > -1) {
        rep.errors.push('「' + s.name + '」是第三方资源站，不能标 sponsor（推广位）。');
      }
      if (!s.desc || Array.from(s.desc).length < 8) {
        rep.warnings.push('「' + s.name + '」的简介太短，写一句能说明它是干什么的。');
      }
    });
    if (resCount) {
      rep.infos.push('收录了 ' + resCount + ' 个第三方资源站：保留第三方标记、正常参与首页排序，组级说明已写明与本站无关。站长已知悉并承担相应责任。');
    }
    if (C.showResources === false) {
      rep.infos.push('showResources 是 false：第三方资源站已全部隐藏，广告联盟审核前可以一直保持这个状态。');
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
          /* 2026-11-09：史低表 / 本周清单里是采集来的游戏名（几万个汉字都可能出现），
             永远不可能预先塞进 1229 字的子集；这两块的数据行不参与缺字检查，
             它们本来就指定用黑体渲染（.deal-table td / .week-row__name）。
             文案缺字仍然照查 —— 这里剥掉的只是数据行。 */
          .replace(/<table class="deal-table">[\s\S]*?<\/table>/g, ' ')
          .replace(/<ol class="week-deals__rows">[\s\S]*?<\/ol>/g, ' ')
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

    /* ============ 内部链接统一成目录形式（2026-12-15 改） ============
       以前这里给每条内链补 index.html，是为了本地双击 dist/index.html 也能点。
       现在服务器已加 301：/xxx/index.html → /xxx/（宝塔「伪静态」里的 6 行规则）。
       内链若还写 index.html，用户每点一次就多跳一次 301，白费一道权重；
       同一页也会以两个地址被搜索引擎看见。所以这里改成反过来——把 index.html 去掉。
       本地预览请用「本地预览.bat」（它起的是 http 服务，不是 file:// 双击），不受影响。
       注意 canonical / sitemap / OG 本来就用干净路径（urlPath），不受这里影响。 */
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
        if (url.charAt(0) === '/') {                         // 站内绝对路径
          if (/\/index\.html$/i.test(url)) return attr + '="' + url.replace(/index\.html$/i, '') + tail + '"';
          return m;
        }
        if (url.charAt(0) === '#') return m;
        if (/\.(?:css|js|mjs|png|svg|jpg|jpeg|webp|gif|ico|woff2?|xml|txt|json|pdf|zip)$/i.test(url)) return m;
        /* 指向某个目录的首页：xxx/index.html → xxx/ */
        if (/index\.html$/i.test(url)) {
          var dirUrl = url.replace(/index\.html$/i, '');
          if (!dirUrl) dirUrl = './';
          else if (!/\/$/.test(dirUrl)) dirUrl += '/';
          return attr + '="' + dirUrl + tail + '"';
        }
        if (/\.html$/i.test(url)) return m;                  // 单文件页（404.html 等）不动
        var abs = resolveInDist(o.path, url);
        var isDir = !abs || /\/$/.test(url) || !!htmlOutputs[abs + '/index.html'];
        if (!isDir) return m;
        if (!/\/$/.test(url)) url += '/';
        return attr + '="' + url + tail + '"';
      });
    });

    /* 2026-12-16：/week/ns/ 只做轻度精简（去注释 + 去标签间空白，脚本/样式内不动），
       给 60 KiB 验收上限留余量；表格与正文内容不变。 */
    outputs.forEach(function (o) {
      if (o.path !== 'week/ns/index.html' || typeof o.text !== 'string') return;
      var segs = o.text.replace(/<!--[\s\S]*?-->/g, '')
        .split(/(<(?:script|style|pre|textarea)\b[\s\S]*?<\/(?:script|style|pre|textarea)>)/i);
      for (var i = 0; i < segs.length; i += 2) segs[i] = segs[i].replace(/>\s+</g, '><');
      o.text = segs.join('');
    });

    rep.stats.files = outputs.length;
    rep.stats.cards = cards.length;
    rep.stats.homeSites = V.sites.filter(function (s) { return s.home; }).length;
    return { outputs: outputs, report: rep };
  }

  function makeIco(pngs) {
    var head = new Uint8Array(6 + 16 * pngs.length);
    var hv = new DataView(head.buffer);
    hv.setUint16(0, 0, true);
    hv.setUint16(2, 1, true);
    hv.setUint16(4, pngs.length, true);
    var off = head.length, parts = [head], total = head.length;
    pngs.forEach(function (a, i) {
      var b = a instanceof Uint8Array ? a : new Uint8Array(a);
      var dim = ((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0;
      var e = 6 + 16 * i;
      head[e] = dim >= 256 ? 0 : dim;
      head[e + 1] = dim >= 256 ? 0 : dim;
      hv.setUint16(e + 4, 1, true);
      hv.setUint16(e + 6, 32, true);
      hv.setUint32(e + 8, b.length, true);
      hv.setUint32(e + 12, off, true);
      off += b.length;
      total += b.length;
      parts.push(b);
    });
    var out = new Uint8Array(total), p = 0;
    parts.forEach(function (b) { out.set(b, p); p += b.length; });
    return out;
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

  var API = { build: build, versionOf: versionOf, PAGES: PAGES, TOOLS: TOOLS };
  if (isNode) module.exports = API;
  global.SiteBuild = API;
})(typeof window !== 'undefined' ? window : globalThis);
