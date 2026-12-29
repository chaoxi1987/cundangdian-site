/* 数据校验（生成器和 admin.html 共用这一份，避免两边规则不一致）
   接口：validate.config(cfg) / validate.sites(data)
   两者都返回 { value, errors: [], warnings: [] }
   错误用中文写清楚「哪一条、哪个字段、该怎么改」。 */
(function (global) {
  'use strict';

  var ORBS = ['teal', 'yellow', 'mint', 'sky', 'coral', 'grape'];
  var ICONS = ['gb', 'arcade', 'doc', 'gift', 'pad', 'gpu', 'all', 'chat',
    'bag', 'coin', 'tv', 'stick', 'book', 'pc', 'chip', 'chart', 'calc', 'cup'];
  var TAGS = ['external', 'bilibili', 'sponsor', 'friend', 'free'];
  /* v1.3 第九节：zh-partial = 有中文界面但不全（游戏库、文档、社区仍是英文）；
     ja = 日文站（4Gamer 这类），es = 西语站（PokeSurvivor 官网），
     非中文站同样挂语言角标并排在中文之后。 */
  var LANGS = ['zh', 'zh-partial', 'en', 'ja', 'es'];
  /* cn-ok = 国内可直连；proxy = 需要加速；unknown = 海外站、还没实测 */
  var ACCESS = ['cn-ok', 'proxy', 'unknown'];
  /* 2026-11-15（V2 第 2 档 / 站长「铁律不对就删除」）：文章分类由后台自由增删，
     不再写死 3 个 id。这里只管 id 格式与唯一性，新增的分类会原样透传给生成器。 */
  /* 工具 id：和 tools/build.js 的 TOOLS 一一对应，改那边记得同步这里。
     2026-11-09：budget / psu / tier 并进 build「装机向导」，旧地址由跳转页保留。
     2026-11-15（站长拍板）：宝可梦图鉴算第 6 个工具，注册进 data/tools.json；
     它带 standalone 标记、页面在 /dex/，不生成 /tools/dex/。 */
  var TOOL_IDS = ['build', 'handheld', 'screen', 'pad', 'key', 'dex'];
  /* 2026-11-15（V2 第 1 档）：第三方资源 3 张卡改成每站一句功能介绍，
     不再要求三张卡共用同一句 desc。sub 必须是「第三方资源」、不能带 sponsor 仍照旧。 */
  var OWNER_PICK_DESC_MIN = 8;
  /* 2026-11-03（5.16 A2）：站点核验状态三档。
     seed = 种子条目、还没人工核过（默认，新收的站一律从 seed 起步）；
     review = 看过一遍、还没上线；live = 已核验、可以对外。
     上线开关 config.live 打开时，不能还有 seed 留着（check.cjs 会红）。 */
  var SITE_STATUS = ['seed', 'review', 'live'];
  /* 2026-11-05：排头小格（chips）整套代码已删——生成器不再读它，后台也不再编辑它。
     历史数据还留在 sites.json 里不碍事，只是不再读。 */

  function isStr(v) { return typeof v === 'string'; }
  function trim(v) { return isStr(v) ? v.trim() : ''; }
  function realDate(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trim(value));
    if (!m) return false;
    var y = Number(m[1]), mo = Number(m[2]), da = Number(m[3]);
    var d = new Date(Date.UTC(y, mo - 1, da));
    return d.getUTCFullYear() === y && d.getUTCMonth() === mo - 1 && d.getUTCDate() === da;
  }

  /* URL：外链必须是 http(s)；站内页面写成相对路径（不带开头的 /） */
  function urlError(u) {
    var s = trim(u);
    if (!s) return '不能为空';
    if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return '';
    if (/^[a-z0-9][a-z0-9/._#?=&%-]*$/i.test(s)) return '';
    return '必须以 https:// 或 http:// 开头，或者写成站内相对路径（例如 tools/budget/）';
  }

  /* 站点的网址必须是完整外链（不能写成站内相对路径），漏了协议头时直接给改法 */
  function siteUrlError(u) {
    var s = trim(u);
    if (!s) return '不能为空';
    if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return '';
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(s)) {
      return '少了协议头，应该写成 https://' + s.replace(/^\/+|\/+$/g, '') + '/';
    }
    return '必须以 https:// 或 http:// 开头（站内相对路径只能用在四格里，不能用在站点网址上）';
  }

  /* 四格文字：汉字不超过 5 个、英文不超过 10 个字符（品牌名如 CrazyGames 需要 10 个） */
  function labelError(s, maxCjk, maxEn) {
    var t = trim(s);
    maxCjk = maxCjk || 5; maxEn = maxEn || 10;
    if (!t) return '不能为空';

    var cjk = (t.match(/[\u3400-\u9fff]/g) || []).length;
    var en = t.replace(/[\u3400-\u9fff\s]/g, '').length;
    if (cjk > maxCjk) return '最多 ' + maxCjk + ' 个汉字，现在是 ' + cjk + ' 个';
    if (en > maxEn) return '最多 ' + maxEn + ' 个英文字符，现在是 ' + en + ' 个';
    return '';
  }

  /* ---------------- config.json ---------------- */
  function config(raw) {
    var errors = [], warnings = [];
    var v = {};
    if (!raw || typeof raw !== 'object') {
      errors.push('config.json 读不出来，请检查是不是合法的 JSON。');
      return { value: v, errors: errors, warnings: warnings };
    }

    v.siteName = trim(raw.siteName) || '未命名站点';
    v.siteNameCN = trim(raw.siteNameCN);
    v.domain = trim(raw.domain).replace(/\/+$/, '');
    v.description = trim(raw.description);
    v.defaultPalette = /^(teal|indigo|candy|mustard)$/.test(raw.defaultPalette) ? raw.defaultPalette : 'indigo';
    v.defaultTheme = raw.defaultTheme === 'dark' ? 'dark' : 'light';
    v.ogImage = trim(raw.ogImage) || '/assets/img/og-default.png';
    v.icp = trim(raw.icp);
    /* 2026-11-03（5.16 B1）：上线开关。为 false 时构建会全站加 noindex、
       robots.txt 直接 Disallow: /——还没上线的站别让搜索引擎收进去。
       为 true 时才输出 canonical、才生成可抓的站点地图。 */
    v.live = raw.live === true;
    v.psb = trim(raw.psb);
    v.psbCode = trim(raw.psbCode);
    v.startYear = Number(raw.startYear) || new Date().getFullYear();
    v.contactEmail = trim(raw.contactEmail);
    /* 2026-11-03：showOwnerPicks 随 /picks/ 一起取消，换成资源站的一键下架开关 */
    v.showResources = raw.showResources !== false;
    /* 2026-11-03：首页类目区改回平权栅格，所有类目同一张卡，不再有「主推 / 次推」之分。
       原来这里校验 primaryCategories 必须有 4 个，配置项已删。 */
    v.notice = trim(raw.notice);
    v.announce = trim(raw.announce);
    v.promoSlots = Number(raw.promoSlots) || 0;
    v.navTagline = trim(raw.navTagline);
    /* 2026-11-03（v1.3 第六节）：首屏一句话定位。措辞归站长，模板只读这两项，不写死。
       留空时给个兜底，免得首页 h1 变成空的。 */
    v.tagline = trim(raw.tagline) || '把常用的游戏站记在一起';
    v.subline = trim(raw.subline) || '本站只做导航，不提供游戏文件。';

    var ads = raw.ads && typeof raw.ads === 'object' ? raw.ads : {};
    v.ads = {
      enabled: ads.enabled === true,
      provider: trim(ads.provider),
      snippets: (ads.snippets && typeof ads.snippets === 'object') ? ads.snippets : {}
    };
    var an = raw.analytics && typeof raw.analytics === 'object' ? raw.analytics : {};
    v.analytics = { provider: trim(an.provider), id: trim(an.id), outlinkEventId: trim(an.outlinkEventId) };
    v.redirects = (raw.redirects && typeof raw.redirects === 'object') ? raw.redirects : {};

    /* 快捷入口：首页那一排自用高频链接 */
    var ql = Array.isArray(raw.quickLinks) ? raw.quickLinks : [];
    v.quickLinks = [];
    ql.forEach(function (q, i) {
      if (!q || typeof q !== 'object') { errors.push('快捷入口第 ' + (i + 1) + ' 项不是对象，检查括号。'); return; }
      var qn = trim(q.name);
      if (!qn) { errors.push('快捷入口第 ' + (i + 1) + ' 项缺 name（显示名）。'); return; }
      var qu = siteUrlError(q.url);
      if (qu) { errors.push('快捷入口「' + qn + '」的链接：' + qu + '。'); return; }
      v.quickLinks.push({
        name: qn,
        url: trim(q.url),
        orb: ORBS.indexOf(q.orb) > -1 ? q.orb : ORBS[i % ORBS.length],
        track: trim(q.track),
        desc: trim(q.desc)
      });
    });
    if (v.quickLinks.length > 12) {
      warnings.push('快捷入口有 ' + v.quickLinks.length + ' 个，超过 12 个会排到三行，建议只留最常用的 6–10 个。');
    }

    /* 2026-11-05：首页推荐位（4 格）。站长自己的推广网址优先占格，可以填任意网址。
       每条只要 name + url；desc / orb / icon 可选。最多留 4 条。 */
    var pm = Array.isArray(raw.promos) ? raw.promos : [];
    v.promos = [];
    pm.forEach(function (p, i) {
      if (!p || typeof p !== 'object') return;
      var pn = trim(p.name);
      var pu = trim(p.url);
      if (!pn && !pu) return;   /* 整条空的跳过（后台里没填完的行） */
      var ue = pu ? siteUrlError(pu) : '';
      if (ue) { errors.push('推荐位第 ' + (i + 1) + ' 条（' + (pn || pu) + '）的网址：' + ue + '。'); return; }
      v.promos.push({
        name: pn || pu,
        url: pu,
        desc: trim(p.desc),
        promo: p.promo === true,
        orb: ORBS.indexOf(p.orb) > -1 ? p.orb : ORBS[i % ORBS.length],
        icon: trim(p.icon)
      });
    });
    if (v.promos.length > 4) {
      warnings.push('推荐位最多 4 格，config.json 里填了 ' + v.promos.length + ' 条，多出来的不会显示。');
      v.promos = v.promos.slice(0, 4);
    }
    /* 没填网址的不算一格，首页那个位置继续显示「预留」。 */
    v.promos = v.promos.filter(function (p) { return p.url; });

    /* 2026-11-05（修正文件第 8 条）：搜索框下面那排「大家常找」。
       站长在 config.json 里改词、重新生成就行，不用动代码。
       这个函数是白名单式的（var v = {} 之后逐个字段赋值），
       忘了在这里接一下，build.js 拿到的就是 undefined——跟 promos 当初一样。 */
    var hw = Array.isArray(raw.hotWords) ? raw.hotWords : [];
    v.hotWords = hw.map(function (w) { return trim(w); }).filter(Boolean).slice(0, 8);
    if (!v.hotWords.length) {
      /* 2026-12-14（B 方案）：图里的词换成真能在首页筛出站点卡片的 6 个。
         旧的 Steam 史低 / 掌机对比 / GBA 在线玩 / 免费领游戏 / 装机预算 / 红警
         是 2026-11-05 拍脑袋定的，八个星期没动，且红警 0 张卡、免费领游戏被
         拆成「游戏」二字命中 30/74 张——一个死词一个过宽，顺手一起换掉。 */
      v.hotWords = ['掌机', '模拟器', '宝可梦', '在线玩', '攻略', '显卡'];
    }

    /* 2026-11-05 第二轮第 2 / 10 / 18 条：三块新内容。
       友情链接（8 个空位）、日常休闲（两组，填了才变卡片）、文章区主推哪一篇。
       同样是白名单，不在这里接一下 build.js 就拿不到。 */
    var fl = Array.isArray(raw.friendLinks) ? raw.friendLinks : [];
    v.friendLinks = fl.filter(function (x) { return x && trim(x.name) && trim(x.url); })
      .map(function (x) { return { name: trim(x.name), url: trim(x.url) }; })
      .slice(0, 8);
    if (fl.length > 8) warnings.push('友情链接最多 8 个位置，config.json 里填了 ' + fl.length + ' 条，多出来的不会显示。');

    var le = raw.leisure && typeof raw.leisure === 'object' ? raw.leisure : {};
    v.leisure = {};
    ['film', 'music'].forEach(function (k) {
      var arr = Array.isArray(le[k]) ? le[k] : [];
      v.leisure[k] = arr.filter(function (x) { return x && trim(x.name) && trim(x.url); })
        .map(function (x) {
          return {
            name: trim(x.name), url: trim(x.url), desc: trim(x.desc),
            orb: trim(x.orb) || 'mint', icon: trim(x.icon) || 'star'
          };
        }).slice(0, 8);   /* 影视/音乐最多 8 条（2026-12-08 加抖音、红果短剧、喜马拉雅后放宽） */
    });

    v.featurePost = trim(raw.featurePost) || '';

    /* 2026-11-05：首页天气框。白名单式，忘了在这里接一下，build.js 拿到的是 undefined。
       fallback 是「IP 定位失败时」用的坐标与城市名，不是写死给所有访客看的。 */
    var wh = (raw.weather && typeof raw.weather === 'object') ? raw.weather : {};
    v.weather = {
      enabled: wh.enabled !== false,
      fallbackCity: trim(wh.fallbackCity) || '本地',
      fallbackLat: Number(wh.fallbackLat) || 39.9042,
      fallbackLon: Number(wh.fallbackLon) || 116.4074,
      cacheMinutes: Math.max(5, Math.min(1440, Number(wh.cacheMinutes) || 30))
    };

    /* 白名单已撤：后台加的第 4 类、第 5 类都要能保存到产物里。
       id 只允许小写字母 / 数字 / 连字符，且不能重名；名字不能空。 */
    var pcs = Array.isArray(raw.postCategories) ? raw.postCategories : [];
    var seenPc = {};
    v.postCategories = pcs.filter(function (c) {
      if (!c || !isStr(c.id) || !/^[a-z0-9][a-z0-9-]*$/.test(c.id)) return false;
      if (seenPc[c.id] || !trim(c.name)) return false;
      seenPc[c.id] = 1;
      return true;
    }).map(function (c) { return { id: c.id, name: String(c.name).trim() }; });
    if (!v.postCategories.length) {
      v.postCategories = [{ id: 'guide', name: '文章' }];
    }
    var pt = raw.postTags && typeof raw.postTags === 'object' ? raw.postTags : {};
    v.postTags = {};
    Object.keys(pt).forEach(function (k) {
      var slug = trim(pt[k]);
      if (/^[a-z0-9-]+$/.test(slug)) v.postTags[k] = slug;
    });

    if (!v.domain || /example\.(com|org)/i.test(v.domain)) {
      warnings.push('config.json 的 domain 还没填成真实域名：页面能生成，但分享卡片、站点地图和 canonical 里的网址会不对。');
    } else if (!/^https?:\/\/[^\s]+$/i.test(v.domain)) {
      errors.push('config.json 的 domain 要以 https:// 开头，现在是「' + v.domain + '」。');
    }
    if (!v.icp) warnings.push('还没填 ICP 备案号（config.json 的 icp），页脚会显示「ICP 备案号待填写」。');
    if (!v.contactEmail) warnings.push('还没填联系邮箱（config.json 的 contactEmail）。免责声明、收录规则、关于页都需要它，上线前必须填。');
    else if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.contactEmail)) errors.push('config.json 的 contactEmail 不是有效的邮箱地址：「' + v.contactEmail + '」。');
    if (v.ads.enabled && !Object.keys(v.ads.snippets).length) warnings.push('ads.enabled 打开了，但 ads.snippets 里没有任何广告片段，页面不会显示广告位。');
    /* 2026-11-22：加 51la（站长注册的 51LA 统计）。 */
    if (v.analytics.provider && !/^(baidu|umami|51la)$/.test(v.analytics.provider)) errors.push('analytics.provider 只能填 baidu、umami 或 51la，现在是「' + v.analytics.provider + '」。');
    if (v.analytics.provider && !v.analytics.id) errors.push('已经选了统计服务商，但 analytics.id 是空的。');

    return { value: v, errors: errors, warnings: warnings };
  }

  /* 2026-11-28（P1-3）：站数不再设置旧标准，也不把正常增减当警告。
     实际数量由构建报告和首页显示；这里只保留真正异常的数据警告。 */

  /* ---------------- sites.json + categories.json ----------------
     2026-11-05：分类从 sites.json 里拆出来单独放 data/categories.json。
     分类结构（id / name / subs / 顺序）跟站点数据没关系，分开更好维护，
     也避免改分类时误碰 190 条站点。catsData 可以是 {categories:[…]} 或直接是数组。 */
  function sites(data, cfg, catsData) {
    var errors = [], warnings = [];
    if (!data || typeof data !== 'object') {
      errors.push('data/sites.json 读不出来，请检查文件是不是合法的 JSON（括号、逗号、引号）。');
      return { value: { categories: [], sites: [] }, errors: errors, warnings: warnings };
    }
    var catsIn = Array.isArray(catsData) ? catsData
      : (catsData && Array.isArray(catsData.categories) ? catsData.categories : []);
    var sitesIn = Array.isArray(data) ? data : (Array.isArray(data.sites) ? data.sites : []);
    if (!catsIn.length) errors.push('data/categories.json 里 categories 是空的，至少要有一个分类。');
    if (!sitesIn.length) warnings.push('data/sites.json 里一个站点都没有，首页会是空的。');

    var catIds = {};
    var cats = [];
    catsIn.forEach(function (c, i) {
      var at = '第 ' + (i + 1) + ' 个分类';
      if (!c || typeof c !== 'object') { errors.push(at + '不是对象，检查有没有写错括号。'); return; }
      var name = trim(c.name) || c.id || '';
      if (!c.id || !/^[a-z0-9-]+$/.test(c.id)) {
        errors.push(at + '（' + name + '）的 id「' + (c.id || '空') + '」不合规：只能用小写英文、数字、短横线。');
        return;
      }
      if (catIds[c.id]) { errors.push(at + '的 id「' + c.id + '」和前面的分类重复了。'); return; }
      catIds[c.id] = true;
      if (!trim(c.name)) errors.push('分类 ' + c.id + ' 缺 name（分类名）。');
      if (ORBS.indexOf(c.orb) < 0) errors.push('分类「' + name + '」的 orb 只能是 ' + ORBS.join(' / ') + '，现在是「' + (c.orb || '空') + '」。');
      if (c.icon && ICONS.indexOf(c.icon) < 0) errors.push('分类「' + name + '」的 icon「' + c.icon + '」不在图标库里，可选：' + ICONS.join(' / ') + '。');
      if (typeof c.order !== 'number' || isNaN(c.order)) errors.push('分类「' + name + '」的 order 必须是数字。');
      /* 2026-11-03：/picks/ 独立页已取消（v1.3 决策 5），任何分类都不该再写 page */
      if (c.page) errors.push('分类「' + name + '」写了 page「' + c.page + '」，但独立页（站长自选）已在 v1.3 取消，请删掉 page 字段。');
      var isCard = c.homeCard !== false;
      if (isCard && !trim(c.tab)) warnings.push('分类「' + name + '」没有填 tab（顶栏页签用的短名），会用分类名代替，可能太长。');
      if (c.intro && trim(c.intro).length > 220) warnings.push('分类「' + name + '」的 intro 超过 220 字，建议压到 80–200 字。');
      if (c.tools && !Array.isArray(c.tools)) errors.push('分类「' + name + '」的 tools 必须是数组（工具 id 列表）。');
      if (Array.isArray(c.tools)) {
        c.tools.forEach(function (t) {
          if (TOOL_IDS.indexOf(t) < 0) {
            errors.push('分类「' + name + '」写的工具 id「' + t + '」不存在，只能是：' + TOOL_IDS.join(' / ') + '。');
          }
        });
        if (c.tools.length > 2) errors.push('分类「' + name + '」的相关工具最多 2 个，现在有 ' + c.tools.length + ' 个。');
      }
      if (c.postCats && !Array.isArray(c.postCats)) errors.push('分类「' + name + '」的 postCats 必须是数组（文章分类 id 列表）。');
      /* 2026-11-03 R1：原「更多资源」必须是最后一个二级标题。
         2026-11-05：新分类里已经没有「更多资源」这一段了（第三方资源站并进「资讯厂商」末尾），
         这条断言随之删除。subs 里除了字符串，还可以写 { name, links:[站点id…] }
         （「社区」那种链过去、不重复计数的分组）。 */
      cats.push({
        id: c.id,
        name: trim(c.name),
        tab: trim(c.tab) || trim(c.name),
        orb: ORBS.indexOf(c.orb) > -1 ? c.orb : 'teal',
        icon: c.icon || 'doc',
        order: typeof c.order === 'number' ? c.order : 99,
        homeCard: isCard,

        scope: trim(c.scope || ''),
        showTab: c.showTab === true || isCard,
        dataCat: trim(c.dataCat) || c.id,
        intro: trim(c.intro),
        tools: Array.isArray(c.tools) ? c.tools : [],
        postCats: Array.isArray(c.postCats) ? c.postCats : [],
        /* 2026-11-05（修正文件第 15 / 16 条）：首页组内的强制置顶 / 垫底名单。
           这个函数是白名单式的，没在这里接一下，build.js 拿到的就是 undefined，
           排序会悄悄退回「按 order」——4399 那批就又跑到中间去了。 */
        homeLead: Array.isArray(c.homeLead) ? c.homeLead.map(trim).filter(Boolean) : [],
        homeLast: Array.isArray(c.homeLast) ? c.homeLast.map(trim).filter(Boolean) : [],
        /* 2026-11-30：首页只保留指定二级；专业工具与厂商仍在分类页。
           homeTools 是首页组内的站内实用入口，不新增导航大类。 */
        homeTools: Array.isArray(c.homeTools) ? c.homeTools.filter(function (x) {
          return x && trim(x.label) && trim(x.href);
        }).map(function (x) { return { label: trim(x.label), href: trim(x.href) }; }).slice(0, 4) : [],
        /* 2026-11-12（P0-7）：分类页顶部「常用先看」名单 + 副标题。
           这一层也是白名单，不接一手 build.js 读到的是 undefined，
           那一行会悄悄不出现（跟 homeLead 同一个坑）。 */
        lead: Array.isArray(c.lead) ? c.lead.map(trim).filter(Boolean) : [],
        leadNote: trim(c.leadNote || ''),
        /* 二级标题：类目内允许的子分组名（有序）。空数组 = 这一类不分组。
           2026-11-05：也可以写 { name, links:[站点id…] }——自己没有站点、
           只放几个指向别类目的入口（掌机复古的「社区」）。 */
        subs: Array.isArray(c.subs) ? c.subs.map(function (x) {
          if (typeof x === 'string') return trim(x);
          if (x && typeof x === 'object') {
            var o = { name: trim(x.name) };
            if (Array.isArray(x.links)) o.links = x.links.map(trim).filter(Boolean);
            /* 2026-11-05（修正文件第 3 条）：附录那种「只在页尾单独一块、不当筛选标签」
               的二级，靠 noFilter 标出来。丢了它，附录就又变回一个筛选项。 */
            if (x.noFilter === true) o.noFilter = true;
            /* 2026-11-05（MUSE 执行文件 3.5）：二级标题可以挂一个延伸页入口。
               2026-12-01：入口渲染成组内专题卡，白名单补 icon / desc（以前只放 href / label，
               卡片描述和像素图标会被这一层静默吃掉）。 */
            if (x.link && typeof x.link === 'object') {
              o.link = { href: trim(x.link.href), label: trim(x.link.label) };
              if (trim(x.link.icon)) o.link.icon = trim(x.link.icon);
              if (trim(x.link.desc)) o.link.desc = trim(x.link.desc);
            }
            /* 2026-11-26：个别二级可以只露前 N 张，其余收进原生 details。
               只接受正整数；默认仍是全局 16，避免误写 0 把整组藏掉。 */
            if (typeof x.preview === 'number' && isFinite(x.preview) && x.preview >= 1) {
              o.preview = Math.floor(x.preview);
            }
            if (x.previewLabel) o.previewLabel = trim(x.previewLabel);
            if (x.intro) o.intro = trim(x.intro);
            if (x.home === false) o.home = false;
            /* 2026-12-09：首页该二级露几张卡（不设则用全局 4）。只接受正整数，
               掌机复古的工具/厂商设 2，首页少露、分类页仍完整。 */
            if (typeof x.homeLimit === 'number' && isFinite(x.homeLimit) && x.homeLimit >= 1) {
              o.homeLimit = Math.floor(x.homeLimit);
            }
            /* 第三方资源可以按内容拆到不同大类；这类二级仍用统一面板与组级提醒。 */
            if (x.thirdParty === true) o.thirdParty = true;
            return o;
          }
          return '';
        }).filter(function (x) { return typeof x === 'string' ? x : x.name; }) : []
      });
    });

    cats.sort(function (a, b) { return a.order - b.order; });
    var catById = {};
    cats.forEach(function (c) { catById[c.id] = c; });

    var seenId = {}, seenUrl = {};
    var outSites = [];
    sitesIn.forEach(function (s, i) {
      var at = '第 ' + (i + 1) + ' 个站点' + (s && s.name ? '（' + s.name + '）' : '');
      if (!s || typeof s !== 'object') { errors.push(at + '不是对象，检查有没有写错括号。'); return; }
      if (!s.id || !/^[a-z0-9-]+$/.test(s.id)) { errors.push(at + '的 id「' + (s.id || '空') + '」不合规：只能用小写英文、数字、短横线。'); return; }
      if (seenId[s.id]) { errors.push(at + '的 id「' + s.id + '」和前面的站点重复了。'); return; }
      seenId[s.id] = true;
      if (!s.cat || !catById[s.cat]) {
        errors.push(at + '的 cat「' + (s.cat || '空') + '」在分类里找不到，只能是：' + cats.map(function (c) { return c.id; }).join(' / ') + '。');
        return;
      }
      if (!trim(s.name)) errors.push(at + '缺 name（站名）。');
      else if (Array.from(trim(s.name)).length > 20) errors.push(at + '的站名太长了（' + Array.from(trim(s.name)).length + ' 字），最多 20 字。');
      var ue = siteUrlError(s.url);
      if (ue) errors.push(at + '的 url：' + ue + '。');
      if (!trim(s.desc)) errors.push(at + '缺 desc（一行简介）。');
      else if (Array.from(trim(s.desc)).length > 24) warnings.push(at + '的简介有 ' + Array.from(trim(s.desc)).length + ' 字，建议压到 20 字以内。');
      if (!Array.isArray(s.tags) || !s.tags.length) errors.push(at + '的 tags 至少写一个，可选：' + TAGS.join(' / ') + '。');
      else s.tags.forEach(function (t) {
        if (TAGS.indexOf(t) < 0) errors.push(at + '的 tags 里出现了「' + t + '」，只能填 ' + TAGS.join(' / ') + '。');
      });
      if (typeof s.order !== 'number' || isNaN(s.order)) errors.push(at + '的 order 必须是数字（越小越靠前）。');
      var catSubs = (catById[s.cat].subs || []).map(function (x) {
        return typeof x === 'string' ? x : ((x && x.name) || '');
      }).filter(Boolean);
      if (catSubs.length) {
        /* 只有一段（如 platform / retro 的「更多资源」）时不提醒：绝大多数站点本来就不属于这一段，
           sub 留空、排在页面前面即可，逐条警告只会刷屏。 */
        if (!trim(s.sub)) {
          if (catSubs.length > 1) warnings.push(at + '没写 sub，在「' + catById[s.cat].name + '」里会排在没有小标题的那一档。可选：' + catSubs.join(' / ') + '。');
        } else if (catSubs.indexOf(trim(s.sub)) < 0) errors.push(at + '的 sub「' + trim(s.sub) + '」不在「' + catById[s.cat].name + '」的子分组里，只能是：' + catSubs.join(' / ') + '。');
      } else if (trim(s.sub)) {
        warnings.push(at + '写了 sub，但分类「' + catById[s.cat].name + '」没配 subs，小标题不会显示。');
      }
      if (s.lang && LANGS.indexOf(s.lang) < 0) errors.push(at + '的 lang 只能是 ' + LANGS.join(' / ') + '。');
      /* 2026-11-03（v1.3 第九节）：access 决定排序和「需加速」徽标，写错了会静默当 cn-ok */
      if (s.access && ACCESS.indexOf(s.access) < 0) errors.push(at + '的 access 只能是 ' + ACCESS.join(' / ') + '。');
      if (trim(s.added) && !realDate(s.added)) errors.push(at + '的 added 不是真实日期，请写成 YYYY-MM-DD（例如 2026-11-30）。');
      if (s.accessCheckedAt && !realDate(s.accessCheckedAt)) errors.push(at + '的 accessCheckedAt 要写成真实日期 YYYY-MM-DD。');
      if (s.verified && !/^\d{4}-\d{2}$/.test(s.verified)) errors.push(at + '的 verified 要写成 YYYY-MM（例如 2026-11）。');
      /* 2026-11-03（5.16 A2）：核验状态三档。缺省当 seed（没核过），
         不报错——老数据没这个字段是常态；但写错档位要拦下来，
         不然「上线前必须清空 seed」这条就形同虚设。 */
      if (s.status && SITE_STATUS.indexOf(s.status) < 0) errors.push(at + '的 status 只能是 ' + SITE_STATUS.join(' / ') + '，现在是「' + trim(s.status) + '」。');
      /* 2026-11-05 第二轮第 7 条：3 个资源站从「掌机复古 / 资讯厂商」挪到
         「单机游戏 / 第三方资源」，单独成组、放在这一组最末尾。
         2026-11-15：每站写一句自己的功能介绍，组级说明仍由生成器统一给。 */
      if (s.owner_pick) {
        /* 2026-11-21：位置限制放开——站长要求这些站按内容归类（有的进复古合集、
           有的进复古资讯），所以不再强制二级名必须是「第三方资源」。
           但「简介要写清楚是干什么的」这条保留，徽标 / nofollow / 排组末
           由 build.js 按 owner_pick 自动给，不受位置影响。 */
        if (Array.from(trim(s.desc)).length < OWNER_PICK_DESC_MIN) {
          errors.push(at + '是第三方资源站，desc 要写一句能说明它是干什么的介绍（至少 ' +
            OWNER_PICK_DESC_MIN + ' 字），现在是「' + trim(s.desc) + '」。');
        }
        if ((Array.isArray(s.tags) ? s.tags : []).indexOf('sponsor') > -1) {
          errors.push(at + '是第三方资源站，不能标 sponsor（推广位）。');
        }
      }
      /* 2026-11-03（5.15）：置顶位与推广标。
         置顶 = 放到首页 hero 区那一排小格子；推广标是站长自己决定要不要挂。
         pinPromo 单独勾但没勾 pin 属于写错，提示一次就行。 */
      if (s.pin !== undefined && typeof s.pin !== 'boolean') {
        errors.push(at + '的 pin 只能是 true / false（首页置顶位）。');
      }
      if (s.pinPromo !== undefined && typeof s.pinPromo !== 'boolean') {
        errors.push(at + '的 pinPromo 只能是 true / false（置顶位的推广标）。');
      }
      if (s.pinPromo === true && s.pin !== true) {
        warnings.push(at + '勾了「推广标」但没勾「置顶」，这个标不会显示。');
      }
      if (s.pin === true && s.owner_pick) {
        warnings.push(at + '是第三方资源站，放到置顶位要自己确认，资源站不做推广。');
      }

      var key = trim(s.url).replace(/\/+$/, '').toLowerCase();
      if (key) {
        if (seenUrl[key]) warnings.push(at + '的网址和另一条重复了：' + trim(s.url));
        else seenUrl[key] = true;
      }

      outSites.push({
        id: s.id,
        cat: s.cat,
        name: trim(s.name),
        /* 中文显示名只负责卡片与读屏；原 name 完整保留在数据、title 与搜索索引中。 */
        displayName: Array.from(trim(s.displayName)).length <= 20 ? trim(s.displayName) : '',
        url: trim(s.url),
        desc: trim(s.desc),
        /* 风险提示短句：卡片挂警示徽标，悬停与读屏给出完整说明 */
        risk: trim(s.risk),
        /* 2026-12-10：卡片上放不下的长简介，只给搜索索引和 hover 提示用 */
        seo: trim(s.seo),
        groupLast: s.groupLast === true,
        tags: (Array.isArray(s.tags) ? s.tags : ['external']).filter(function (t) { return TAGS.indexOf(t) > -1; }),
        icon: trim(s.icon),
        order: typeof s.order === 'number' ? s.order : 999,
        sub: trim(s.sub),
        home: s.home !== false,
        /* 2026-12-16：站长明确不上首页推荐卡的站，只在分类页 / 搜索出现 */
        noHome: s.noHome === true,
        lang: LANGS.indexOf(s.lang) > -1 ? s.lang : '',
        /* 没写 access 时按 cn-ok 处理：老数据只有 lang，不会因为缺字段就全变成「未知」 */
        access: ACCESS.indexOf(s.access) > -1 ? s.access : 'cn-ok',
        accessCheckedAt: trim(s.accessCheckedAt),
        verified: trim(s.verified),

        emulator: s.emulator === true || s.emulator === 'true' || s.emulator === 1,
        /* 2026-11-03（5.16 A2）：核验状态，缺省按 seed（没核过）算 */
        status: SITE_STATUS.indexOf(s.status) > -1 ? s.status : 'seed',
        /* 2026-11-04：收录日期（YYYY-MM-DD），首页「本周新增」靠它算；
           留空就是「早于这个机制上线」，不参与统计 */
        added: realDate(s.added) ? trim(s.added) : '',
        owner_pick: s.owner_pick === true,
        /* 2026-11-05 第二轮第 7 条：资源站卡片右上角那行短标签，后台可改，缺省用统一文案 */
        badge: trim(s.badge),
        /* 2026-11-03（5.15）：置顶位。首页 hero 区那一排小格子就是这里来的，
           网址用站内收录的网址；pinPromo 只在 pin 为真时生效，由站长自己决定加不加。 */
        pin: s.pin === true,
        pinPromo: s.pin === true && s.pinPromo === true,
        buyUrl: trim(s.buyUrl)
      });
    });

    outSites.sort(function (a, b) {
      if (a.cat !== b.cat) return catById[a.cat].order - catById[b.cat].order;
      if (a.order !== b.order) return a.order - b.order;
      return String(a.name).localeCompare(String(b.name), 'zh-CN');
    });

    /* 2026-11-03 R1 / 2026-11-05：第三方资源站不能排在本组的第一位，
       而且必须全部待在本组最末尾（2026-11-05 起固定放「掌机复古 / 资讯厂商」）
       （2026-11-05：原来还查「不能进四格 chips」，排头删了，这条也删了） */
    var byCatSites = {};
    outSites.forEach(function (s) { (byCatSites[s.cat] = byCatSites[s.cat] || []).push(s); });
    Object.keys(byCatSites).forEach(function (cid) {
      if (!catById[cid]) return;
      var list = byCatSites[cid].filter(function (s) { return s.home; });
      if (!list.length) list = byCatSites[cid];
      if (list[0] && list[0].owner_pick) {
        errors.push('「' + catById[cid].name + '」的第一条是第三方资源站「' + list[0].name +
          '」，资源站不能排在任何组的第一位（把它的 order 调大）。');
      }
      /* 资源站之后不许再出现别的站 —— 按「二级分组」分别看，因为它们各自成段。
         2026-11-05：资源站固定放「掌机复古 / 资讯厂商」末尾，后面还有
         「老游戏 / 游戏工具 / 系统与固件」三段，不能算它后面有站。 */
      var bySub = {};
      list.forEach(function (s) { (bySub[s.sub || ''] = bySub[s.sub || ''] || []).push(s); });
      Object.keys(bySub).forEach(function (sub) {
        var g = bySub[sub];
        var tailPick = false, tailBad = false;
        g.forEach(function (s) {
          if (s.owner_pick) tailPick = true;
          else if (tailPick) tailBad = true;
        });
        if (tailBad) errors.push('第三方资源站必须排在「' + catById[cid].name + ' / ' + sub + '」这一组的最末尾。');
      });
    });
    cats.forEach(function (c) {
      var picks = outSites.filter(function (s) { return s.cat === c.id && s.pin === true; });
      if (picks.length > 2) {
        errors.push('分类「' + c.name + '」有 ' + picks.length + ' 个推荐标，最多 2 个；请取消「' +
          picks.slice(2).map(function (s) { return s.name; }).join('、') + '」等多余推荐。');
      }
      var n = outSites.filter(function (s) { return s.cat === c.id; }).length;
      if (!n) warnings.push('分类「' + c.name + '」下面一个站点都没有，首页不会显示这一组。');
      var seenLead = {};
      c.homeLead = (c.homeLead || []).filter(function (id) {
        if (seenLead[id]) return false;
        seenLead[id] = true;
        var s = null;
        for (var i = 0; i < outSites.length; i++) if (outSites[i].id === id) { s = outSites[i]; break; }
        if (!s) { warnings.push('分类「' + c.name + '」的排头「' + id + '」在站点里找不到，已忽略。'); return false; }
        if (s.cat !== c.id) { warnings.push('「' + s.name + '」不在「' + c.name + '」里，不能当这一类的排头。'); return false; }
        if (s.owner_pick) { warnings.push('「' + s.name + '」是第三方资源站，不能进排头。'); return false; }
        return true;
      });
      if (c.homeLead.length > 4) {
        warnings.push('分类「' + c.name + '」的排头超过 4 个，多出来的不排到最前。');
        c.homeLead = c.homeLead.slice(0, 4);
      }
    });

    /* P1-1：简介撞车会让「搜索结果」和分类页看起来像坏了，这里点名。
       第三方资源站按设计用同一句话（MUSE 执行文件第 1 节），不参与撞车检查。 */
    var descSeen = {}, descDup = [];
    outSites.forEach(function (s) {
      var d = trim(s.desc);
      if (!d || s.owner_pick) return;
      if (descSeen[d]) { if (descDup.indexOf(d) < 0) descDup.push(d); }
      else descSeen[d] = true;
    });
    if (descDup.length) {
      warnings.push('有 ' + descDup.length + ' 组简介一字不差地重复了：' +
        descDup.slice(0, 8).map(function (d) { return '「' + d + '」'; }).join('、') +
        '。卡片并排时像复制粘贴，改成各自的一句话。');
    }

    var cards = cats.filter(function (c) { return c.homeCard; });
    /* 2026-11-05：首页不再渲染类目卡/胶囊（跟顶栏页签重复，已整排撤掉），
       原先「首页最多 12 张」和「4 列栅格末行差几格」两条检查没有对象了，一并去掉。 */

    /* 2026-11-03（5.16 A2）：上线闸门。config.live 打开 = 这个站要对外了，
       那就不能还有 status 为 seed 的条目留着——seed 的意思是「还没人工核过」，
       没核过的站直接对外，等于把没验证的链接挂给搜索引擎。
       单独调用 sites()（不传 cfg）时不查这条。 */
    if (cfg && cfg.live) {
      var seeds = outSites.filter(function (s) { return s.status === 'seed'; });
      if (seeds.length) {
        errors.push('config.live 已经打开，但还有 ' + seeds.length + ' 个条目是 status "seed"（没人工核过），' +
          '上线前必须逐条核验并把 status 改成 review 或 live。剩下的：' +
          seeds.slice(0, 6).map(function (s) { return s.name; }).join('、') +
          (seeds.length > 6 ? ' 等 ' + seeds.length + ' 条' : '') + '。');
      }
    }

    /* 2026-11-05：首页那排类目卡/胶囊已撤，原先按 4 列栅格算「末行差几格」的
       排布提示没有对象了，去掉。 */

    return { value: { categories: cats, sites: outSites, catById: catById, cards: cards }, errors: errors, warnings: warnings };
  }

  var API = {
    config: config, sites: sites,
    ORBS: ORBS, ICONS: ICONS, TAGS: TAGS, LANGS: LANGS, TOOL_IDS: TOOL_IDS,
    urlError: urlError, siteUrlError: siteUrlError, labelError: labelError
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.SiteValidate = API;
})(typeof window !== 'undefined' ? window : globalThis);
