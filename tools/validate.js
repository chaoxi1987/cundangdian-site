/* 数据校验（生成器和 admin.html 共用这一份，避免两边规则不一致）
   接口：validate.config(cfg) / validate.sites(data)
   两者都返回 { value, errors: [], warnings: [] }
   错误用中文写清楚「哪一条、哪个字段、该怎么改」。 */
(function (global) {
  'use strict';

  var ORBS = ['teal', 'yellow', 'mint', 'sky', 'coral', 'grape'];
  var ICONS = ['gb', 'arcade', 'doc', 'gift', 'pad', 'gpu', 'all', 'chat',
    'bag', 'coin', 'tv', 'stick', 'book', 'pc', 'chip', 'chart', 'calc', 'cup'];
  var TAGS = ['external', 'bilibili', 'sponsor', 'friend'];
  /* v1.3 第九节：zh-partial = 有中文界面但不全（游戏库、文档、社区仍是英文）；
     ja = 日文站（4Gamer 这类），同样会挂「日文」角标并排在中文之后 */
  var LANGS = ['zh', 'zh-partial', 'en', 'ja'];
  /* cn-ok = 国内可直连；proxy = 需要加速；unknown = 海外站、还没实测 */
  var ACCESS = ['cn-ok', 'proxy', 'unknown'];
  var POST_CATS = ['guide', 'news', 'games', 'site'];
  /* 工具 id：和 tools/build.js 的 TOOLS 一一对应，改那边记得同步这里 */
  var TOOL_IDS = ['budget', 'build', 'psu', 'handheld', 'tier', 'screen', 'pad', 'key'];
  /* 2026-11-03（v1.3 决策 2）：第三方资源站不再单独成类，只允许挂在下面两类末尾的「更多资源」 */
  var OWNER_PICK_CATS = ['games', 'retro'];
  var MORE_SUB = '更多资源';
  /* 2026-11-03（5.16 A2）：站点核验状态三档。
     seed = 种子条目、还没人工核过（默认，新收的站一律从 seed 起步）；
     review = 看过一遍、还没上线；live = 已核验、可以对外。
     上线开关 config.live 打开时，不能还有 seed 留着（check.cjs 会红）。 */
  var SITE_STATUS = ['seed', 'review', 'live'];
  /* 排头小格的类型（2026-11-03 5.14）：演示 / 推荐 / 推广。
     演示和推荐外观一样，只是后台备注不同；只有推广显示「推广」两个字并加 nofollow。 */
  var CHIP_TYPES = ['demo', 'rec', 'promo'];
  var CHIP_TYPE_CN = { demo: '演示', rec: '推荐', promo: '推广' };
  /* 排头文字：卡里那一格比站点表宽松，但仍是有限的。
     中文最多 7 个汉字（“腾讯先锋云游戏”这种必须能显示全）；
     英文最多 16 个字符（“Mod Organizer 2” 这类品牌名放得下）。
     引用了站点的排头，名字跟着站点走，这里量的是站名。 */
  var CHIP_LABEL_CJK = 7;
  var CHIP_LABEL_EN = 16;

  function isStr(v) { return typeof v === 'string'; }
  function trim(v) { return isStr(v) ? v.trim() : ''; }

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
    v.defaultPalette = /^(teal|indigo|candy)$/.test(raw.defaultPalette) ? raw.defaultPalette : 'indigo';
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
    v.analytics = { provider: trim(an.provider), id: trim(an.id) };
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
        orb: ORBS.indexOf(q.orb) > -1 ? q.orb : ORBS[i % ORBS.length]
      });
    });
    if (v.quickLinks.length > 12) {
      warnings.push('快捷入口有 ' + v.quickLinks.length + ' 个，超过 12 个会排到三行，建议只留最常用的 6–10 个。');
    }

    var pcs = Array.isArray(raw.postCategories) ? raw.postCategories : [];
    v.postCategories = pcs.filter(function (c) { return c && POST_CATS.indexOf(c.id) > -1 && c.name; })
      .map(function (c) { return { id: c.id, name: String(c.name) }; });
    if (!v.postCategories.length) {
      v.postCategories = [
        { id: 'guide', name: '装机指南' }, { id: 'news', name: '新机资讯' },
        { id: 'games', name: '游戏推荐' }, { id: 'site', name: '站务' }
      ];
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
    if (v.analytics.provider && !/^(baidu|umami)$/.test(v.analytics.provider)) errors.push('analytics.provider 只能填 baidu 或 umami，现在是「' + v.analytics.provider + '」。');
    if (v.analytics.provider && !v.analytics.id) errors.push('已经选了统计服务商，但 analytics.id 是空的。');

    return { value: v, errors: errors, warnings: warnings };
  }

  /* ---------------- sites.json ---------------- */
  function sites(data, cfg) {
    var errors = [], warnings = [];
    if (!data || typeof data !== 'object') {
      errors.push('sites.json 读不出来，请检查文件是不是合法的 JSON（括号、逗号、引号）。');
      return { value: { categories: [], sites: [] }, errors: errors, warnings: warnings };
    }
    var catsIn = Array.isArray(data.categories) ? data.categories : [];
    var sitesIn = Array.isArray(data.sites) ? data.sites : [];
    if (!catsIn.length) errors.push('sites.json 里 categories 是空的，至少要有一个分类。');
    if (!sitesIn.length) warnings.push('sites.json 里一个站点都没有，首页会是空的。');

    var catIds = {};
    var cats = [];
    /* 排头（chips）要引用站点 id，而站点在下面才逐条校验。
       这里先扫一遍建立索引，只取 id / name / cat 三个字段，够校验用了。 */
    var siteById = {}, catByIdIn = {};
    catsIn.forEach(function (c) { if (c && c.id) catByIdIn[c.id] = c; });
    sitesIn.forEach(function (s) {
      if (s && s.id && !siteById[s.id]) {
        siteById[s.id] = { id: s.id, name: trim(s.name), cat: s.cat, url: trim(s.url), owner_pick: s.owner_pick === true };
      }
    });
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
      if (isCard) {
        /* 2026-11-03（5.14）：四格改成「排头」——后台从本类站点里挑，排在最前 4 个进首页。
           数量不再要求正好 4：可以少于 4（类目站点少），也可以多于 4（多出来的排在后面，
           前面挪走才露出来）。每条带一个类型：demo 演示 / rec 推荐 / promo 推广。
           只有推广会显示「推广」两个字并加 nofollow。

           每条排头两种写法：
           ① 带 siteId —— 引用本类某个已收录站点。名字和网址跟着站点走，改站点名两边一起变，
              「卡片上的名字」和「下面列表里的名字」永远对得上（5.8 验收表第 3 条）。
           ② 只写 label + url —— 站内工具页（tools/handheld/）或同站不同页面用这种。 */
        var chips = Array.isArray(c.chips) ? c.chips : [];
        if (!chips.length) {
          errors.push('分类「' + name + '」一条排头都没有，首页这张卡会空着。至少放 1 条。');
        } else if (chips.length > 12) {
          errors.push('分类「' + name + '」的排头有 ' + chips.length + ' 条，太多了，最多 12 条。');
        }
        chips.forEach(function (ch, k) {
          var where = '分类「' + name + '」第 ' + (k + 1) + ' 格';
          if (!ch || typeof ch !== 'object') { errors.push(where + '不是对象。'); return; }
          if (ch.siteId) {
            var ref = siteById[trim(ch.siteId)];
            if (!ref) {
              errors.push(where + '引用的站点 id「' + trim(ch.siteId) + '」不存在。');
            } else if (ref.cat !== c.id) {
              errors.push(where + '引用的「' + ref.name + '」不在「' + name + '」这一类里（它在「' +
                (catByIdIn[ref.cat] ? catByIdIn[ref.cat].name : ref.cat) + '」）。排头只能放本类的站。');
            }
            /* 名字用站点的，除非单独写了一个更短的 */
            var shown = trim(ch.label) || ref.name;
            var le = labelError(shown, CHIP_LABEL_CJK, CHIP_LABEL_EN);
            if (le) errors.push(where + '的文字（' + shown + '）：' + le + '。');
            if (!trim(ch.url) && !/^https?:/i.test(ref.url || '')) {
              errors.push(where + '的链接不能为空。');
            }
          } else {
            var le2 = labelError(ch.label, CHIP_LABEL_CJK, CHIP_LABEL_EN);
            if (le2) errors.push(where + '的文字：' + le2 + '。');
            var ue = urlError(ch.url);
            if (ue) errors.push(where + '的链接：' + ue + '。');
          }
          if (ch.type && CHIP_TYPES.indexOf(ch.type) < 0) {
            errors.push(where + '的类型只能是 ' + CHIP_TYPES.join(' / ') + '，现在是「' + ch.type + '」。');
          }
        });
      }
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
      /* 2026-11-03 R1：「更多资源」必须是最后一个二级标题，后面不能再接别的段 */
      if (Array.isArray(c.subs)) {
        var subsClean = c.subs.map(trim).filter(Boolean);
        var mi = subsClean.indexOf(MORE_SUB);
        if (mi > -1 && mi !== subsClean.length - 1) {
          errors.push('分类「' + name + '」的 subs 里「' + MORE_SUB + '」必须是最后一个，现在它后面还有：' +
            subsClean.slice(mi + 1).join(' / ') + '。');
        }
      }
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
        /* 排头小格：siteId 指向本类某个站点，type 是 demo / rec / promo。
           带了 siteId 时，名字和网址以站点数据为准——站长改站名，两边一起变，
           不会出现「卡片上叫 Epic 周免、列表里叫 Epic 免费游戏」这种对不上。 */
        chips: (Array.isArray(c.chips) ? c.chips : []).map(function (ch) {
          if (!ch || typeof ch !== 'object') return { label: '', url: '', siteId: '', type: 'demo' };
          var sid = trim(ch.siteId);
          var ref = sid ? siteById[sid] : null;
          return {
            label: trim(ch.label) || (ref ? ref.name : ''),
            url: trim(ch.url) || (ref ? trim(ref.url) : ''),
            siteId: sid,
            type: CHIP_TYPES.indexOf(ch.type) > -1 ? ch.type : 'demo'
          };
        }),
        intro: trim(c.intro),
        tools: Array.isArray(c.tools) ? c.tools : [],
        postCats: Array.isArray(c.postCats) ? c.postCats : [],
        /* 二级标题：类目内允许的子分组名（有序）。空数组 = 这一类不分组 */
        subs: Array.isArray(c.subs) ? c.subs.map(trim).filter(Boolean) : []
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
      var catSubs = catById[s.cat].subs || [];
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
      if (s.accessCheckedAt && !/^\d{4}-\d{2}-\d{2}$/.test(s.accessCheckedAt)) errors.push(at + '的 accessCheckedAt 要写成 YYYY-MM-DD。');
      if (s.verified && !/^\d{4}-\d{2}$/.test(s.verified)) errors.push(at + '的 verified 要写成 YYYY-MM（例如 2026-11）。');
      /* 2026-11-03（5.16 A2）：核验状态三档。缺省当 seed（没核过），
         不报错——老数据没这个字段是常态；但写错档位要拦下来，
         不然「上线前必须清空 seed」这条就形同虚设。 */
      if (s.status && SITE_STATUS.indexOf(s.status) < 0) errors.push(at + '的 status 只能是 ' + SITE_STATUS.join(' / ') + '，现在是「' + trim(s.status) + '」。');
      /* 2026-11-03 R1：资源站不再单独成类，只能作为 platform / retro 末尾的「更多资源」 */
      if (s.owner_pick) {
        if (OWNER_PICK_CATS.indexOf(s.cat) < 0) {
          errors.push(at + '标了 owner_pick（站长自选），只能放在「单机游戏」和「复古与掌机」的「更多资源」里，现在是「' +
            (catById[s.cat] ? catById[s.cat].name : s.cat) + '」。');
        } else if (trim(s.sub) !== MORE_SUB) {
          errors.push(at + '标了 owner_pick，sub 必须写成「' + MORE_SUB + '」，现在是「' + (trim(s.sub) || '空') + '」。');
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
        url: trim(s.url),
        desc: trim(s.desc),
        tags: (Array.isArray(s.tags) ? s.tags : ['external']).filter(function (t) { return TAGS.indexOf(t) > -1; }),
        icon: trim(s.icon),
        order: typeof s.order === 'number' ? s.order : 999,
        sub: trim(s.sub),
        home: s.home !== false,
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
        added: /^\d{4}-\d{2}-\d{2}$/.test(String(s.added || '')) ? trim(s.added) : '',
        owner_pick: s.owner_pick === true,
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

    /* 2026-11-03 R1：第三方资源站不能排在任何组的第一位，也不能进四格 chips */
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
    });
    cats.forEach(function (c) {
      (c.chips || []).forEach(function (ch, k) {
        /* 资源站既不能靠网址混进来，也不能靠 siteId 混进来 */
        if (ch.siteId) {
          var ref = outSites.filter(function (s) { return s.id === ch.siteId; })[0];
          if (ref && ref.owner_pick) {
            errors.push('分类「' + c.name + '」第 ' + (k + 1) + ' 格是第三方资源站「' + ref.name + '」，资源站不能进排头。');
          }
          return;
        }
        var u = trim(ch && ch.url).replace(/\/+$/, '').toLowerCase();
        if (!u) return;
        outSites.forEach(function (s) {
          if (!s.owner_pick) return;
          if (trim(s.url).replace(/\/+$/, '').toLowerCase() !== u) return;
          errors.push('分类「' + c.name + '」第 ' + (k + 1) + ' 格是第三方资源站「' + s.name + '」，资源站不能进排头。');
        });
      });
    });

    cats.forEach(function (c) {
      var n = outSites.filter(function (s) { return s.cat === c.id; }).length;
      if (!n) warnings.push('分类「' + c.name + '」下面一个站点都没有，首页不会显示这一组。');
    });

    /* P1-1：简介撞车会让「搜索结果」和分类页看起来像坏了，这里点名 */
    var descSeen = {}, descDup = [];
    outSites.forEach(function (s) {
      var d = trim(s.desc);
      if (!d) return;
      if (descSeen[d]) { if (descDup.indexOf(d) < 0) descDup.push(d); }
      else descSeen[d] = true;
    });
    if (descDup.length) {
      warnings.push('有 ' + descDup.length + ' 组简介一字不差地重复了：' +
        descDup.slice(0, 8).map(function (d) { return '「' + d + '」'; }).join('、') +
        '。卡片并排时像复制粘贴，改成各自的一句话。');
    }

    var cards = cats.filter(function (c) { return c.homeCard; });
    if (cards.length > 12) errors.push('首页卡片最多 12 张，现在有 ' + cards.length + ' 张。');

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

    /* 首页是 4 列栅格（≤1000px 改 3 列、≤640px 改 2 列），除 12 / 8 张外，
       末行多少会差一两格。11 类时末行 3/4，是四种列数里最满的，所以只提示不拦。 */
    if (cards.length % 4 !== 0 && cards.length % 2 !== 0 && cards.length % 3 !== 0) {
      warnings.push('首页分类卡有 ' + cards.length + ' 张，4 列时末行会差 ' + (4 - cards.length % 4) + ' 格（不是错误，提示一下排布）。');
    }

    return { value: { categories: cats, sites: outSites, catById: catById, cards: cards }, errors: errors, warnings: warnings };
  }

  var API = {
    config: config, sites: sites,
    ORBS: ORBS, ICONS: ICONS, TAGS: TAGS, LANGS: LANGS, POST_CATS: POST_CATS, TOOL_IDS: TOOL_IDS,
    CHIP_TYPES: CHIP_TYPES, CHIP_TYPE_CN: CHIP_TYPE_CN,
    urlError: urlError, siteUrlError: siteUrlError, labelError: labelError
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.SiteValidate = API;
})(typeof window !== 'undefined' ? window : globalThis);
