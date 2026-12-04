/* 设置页签：站点信息、联系方式、广告与统计开关、文章分类与标签、跳转表 */
(function (global) {
  'use strict';
  var ADM = global.ADM;
  var $ = ADM.$, $$ = ADM.$$, esc = ADM.esc;

  function C() { return ADM.data.config; }

  /* 广告位：id 必须和 tools/build.js 的 adSlot(id) 对得上 */
  var AD_SLOTS = [
    ['home-side', '首页右栏（今日小工具下面）'],
    ['home-end', '首页末尾（站外快捷入口上面）'],
    ['cat-intro', '分类页介绍下面'],
    ['post-end', '文章末尾'],
    ['tool-below', '工具页下方']
  ];

  function render() {
    var box = $('#setPane');
    if (!box) return;
    var c = C();
    c.ads = c.ads || { enabled: false, provider: '', snippets: {} };
    c.analytics = c.analytics || { provider: '', id: '', outlinkEventId: '' };
    c.redirects = c.redirects || {};
    c.postCategories = c.postCategories || [];
    c.postTags = c.postTags || {};
    c.quickLinks = c.quickLinks || [];
    c.friendLinks = c.friendLinks || [];
    c.promos = c.promos || [];

    box.innerHTML =
      '<h3 class="adm-sub">站点信息</h3>' +
      '<div class="adm-grid2">' +
        field('siteName', '站名（页头显示）', c.siteName) +
        field('siteNameCN', '英文名 / 副名（可空）', c.siteNameCN) +
      '</div>' +
      '<div class="adm-grid2">' +
        field('tagline', '首页定位句（大标题）', c.tagline, '把常用的游戏站记在一起') +
        field('subline', '首页副标题（定位句下面一行）', c.subline, '本站只做导航，不提供游戏文件。') +
      '</div>' +
      '<p class="adm-hint">定位句和副标题就是首页第一屏的那两行，改完点保存，重新生成网站就会变。</p>' +
      '<div class="adm-grid2">' +
        field('domain', '正式域名（带 https://）', c.domain, 'https://你的域名') +
        field('contactEmail', '联系邮箱（页脚和关于页显示，做了防爬）', c.contactEmail) +
      '</div>' +
      '<p class="adm-hint">域名留空是允许的（还没拿到真域名就别硬填）。留空时：页面不输出 canonical、' +
        '站点地图与订阅里的地址是相对路径、<b>配置单分享图上不印网址</b>——不会把假域名发到群里。' +
        '填上真域名后这三处一起生效。</p>' +
      '<label class="adm-field"><span>站点描述（首页 title 和分享卡片用，建议 60–120 字）' +
        '<b id="descN" class="num-note">' + String(c.description || '').length + ' 字</b></span>' +
        '<textarea class="inp" id="fDescription" rows="3">' + esc(c.description || '') + '</textarea></label>' +
      '<div class="adm-grid3">' +
        field('icp', 'ICP 备案号', c.icp) +
        field('psb', '公安备案号', c.psb) +
        field('psbCode', '公安备案代码（可选）', c.psbCode) +
      '</div>' +
      '<div class="adm-grid3">' +
        '<label class="adm-field"><span>默认配色</span><select class="inp" id="fPalette">' +
          [['indigo', 'indigo · 靛蓝'], ['teal', 'teal · 青绿'], ['candy', 'candy · 糖果'], ['mustard', 'mustard · 芥末黄']].map(function (p) {
            return '<option value="' + p[0] + '"' + (c.defaultPalette === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
          }).join('') + '</select></label>' +
        '<label class="adm-field"><span>默认明暗</span><select class="inp" id="fTheme">' +
          '<option value="light"' + (c.defaultTheme !== 'dark' ? ' selected' : '') + '>白天</option>' +
          '<option value="dark"' + (c.defaultTheme === 'dark' ? ' selected' : '') + '>夜间</option></select></label>' +
        field('startYear', '开站年份', c.startYear) +
      '</div>' +
      '<label class="adm-field"><span>公告（留空就不显示）</span>' +
        '<input class="inp" id="fNotice" value="' + esc(c.notice || '') + '"></label>' +
      '<label class="adm-field"><span>首页滚动公告（留空就不显示，会横着滚）</span>' +
        '<textarea class="inp" id="fAnnounce" rows="2" placeholder="网站刚上线，完善中，请见谅">' + esc(c.announce || '') + '</textarea></label>' +
      '<p class="adm-hint">「公告」是首页右栏里的一句话小字；「滚动公告」是首页顶部那条会横向滚动的横幅。两个独立，可只填一个。</p>' +

      '<h3 class="adm-sub">上线开关</h3>' +
      '<div class="ck-grid ck-grid--row">' +
        '<label class="ck"><input type="checkbox" id="fLive"' + (c.live ? ' checked' : '') + '> 正式上线（live）</label>' +
      '</div>' +
      '<p class="adm-hint"><b>打开前必须先做三件事：</b>① 填好上面的 ICP 备案号；' +
        '② 去「站点」页签把每个站的核验状态从 seed 改成 review 或 live（还有 seed 时生成网站会被拦下来，这是故意的）；' +
        '③ 服务器上配好 404 页（nginx：<code>error_page 404 /404.html;</code>）。' +
        '打开后 robots.txt 放开、页面去掉 noindex、站点地图和 RSS 开始对外。<b>没准备好之前保持关闭。</b></p>' +

      '<h3 class="adm-sub">站长自选与广告</h3>' +
      '<div class="ck-grid ck-grid--row">' +
        '<label class="ck"><input type="checkbox" id="fAds"' + (c.ads.enabled ? ' checked' : '') + '> 开广告位</label>' +
      '</div>' +
      '<p class="adm-hint">' + (c.ads.enabled
        ? '广告位现在开着。只有填了广告代码的位置才会真的出现内容。'
        : '广告位现在是关的：所有 .ad-slot 都不会输出，页面上看不到任何广告痕迹。') + '</p>' +
      '<label class="adm-field"><span>广告服务商（只是备注，不影响输出）</span>' +
        '<input class="inp" id="fAdProvider" value="' + esc(c.ads.provider || '') + '" placeholder="例如 adsense"></label>' +
      '<p class="adm-hint">下面是每个广告位的代码，直接粘贴 HTML（比如 Google AdSense 的 &lt;ins&gt; 段）。' +
        '只有「开广告位」打开、且这个位置填了代码，页面上才会出现；留空的位置什么都不输出。</p>' +
      AD_SLOTS.map(function (s) {
        return '<label class="adm-field"><span>' + s[0] + ' · ' + s[1] + '</span>' +
          '<textarea class="inp" rows="3" data-snip="' + s[0] + '" placeholder="留空就不显示这个位置">' +
          esc(c.ads.snippets[s[0]] || '') + '</textarea></label>';
      }).join('') +
      '<p class="adm-hint">「站长自选」是站点上的一个标记，在「站点」页签里勾：这类站只出现在单机游戏末尾，不进首页排头，也不占首页推荐位。' +
        '整站下架用下面的「下架三个资源站」，它和广告开关是两回事。</p>' +

      '<h3 class="adm-sub">首页推荐位（4 格）</h3>' +
      '<p class="adm-hint">首页「站点导航」上面固定 4 格，现在是占位。这里填了网址才占一格，没填的格子显示「预留」，不能点，也不会用站点里的「推荐标」去补。勾了「推广」才在格子上出这两个字。</p>' +
      (Array.isArray(c.promos) ? c.promos : []).map(function (p, i) {
        return '<div class="promo-row" data-pi="' + i + '">' +
          '<input class="inp" data-promo="name" placeholder="名字" value="' + esc(p.name || '') + '" maxlength="16">' +
          '<input class="inp mono" data-promo="url" placeholder="https://… 空着就是预留" value="' + esc(p.url || '') + '">' +
          '<input class="inp" data-promo="desc" placeholder="一句话说明（可选）" value="' + esc(p.desc || '') + '" maxlength="30">' +
          '<label class="ck"><input type="checkbox" data-promo-flag' + (p.promo ? ' checked' : '') + '> 推广</label>' +
          '<button type="button" class="mini mini--danger" data-promo-del="' + i + '" title="删掉">×</button>' +
          '</div>';
      }).join('') +
      '<div class="adm-acts adm-acts--tight">' +
        '<button type="button" class="px-btn px-frame" id="addPromo">加一条</button>' +
      '</div>' +

      '<h3 class="adm-sub">本周史低</h3>' +
      '<p class="adm-hint">单独一页，地址 week/。首页搜索区下面有一条入口，游戏史低分类页有「看本周史低」。名单不在这里填。采集工具改 data/week-deals.json，每一条写 name、price、url，空着的格子不写字。改完重新生成。四个商店链接是站里已有的，不用采。</p>' +
      '<div class="ck-grid ck-grid--row">' +
        '<label class="ck"><input type="checkbox" id="fShowRes"' + (c.showResources === false ? '' : ' checked') + '> 保留三个第三方资源站</label>' +
      '</div>' +
      '<p class="adm-hint">' + (c.showResources === false
        ? '<b>三个资源站现在已整站下架</b>（页面、搜索、复核清单都跟着消失）。要在站点列表里看到它们，把上面的勾打回去。'
        : '三个资源站（gamer520 / 单游仓鼠 / 游戏 360）现在挂在单机游戏末尾，站长已拍板保留。' +
          '接广告联盟前建议先取消勾选，审核期看到资源站风险自负。') + '</p>' +

      '<h3 class="adm-sub">访问统计</h3>' +
      '<div class="adm-grid3">' +
        '<label class="adm-field"><span>服务商</span><select class="inp" id="fAnProvider">' +
          [['', '不开'], ['51la', '51LA'], ['baidu', '百度统计'], ['umami', 'Umami'], ['cloudflare', 'Cloudflare']].map(function (x) {
            return '<option value="' + x[0] + '"' + (c.analytics.provider === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
          }).join('') + '</select></label>' +
        field('analytics.id', '站点 ID', c.analytics.id) +
        field('analytics.outlinkEventId', '站外点击事件标识（51LA）', c.analytics.outlinkEventId, 'outlink') +
      '</div>' +
      '<p class="adm-hint">页面访问统计按服务商配置加载；51LA 的站外点击事件要另外在后台「事件管理 → 代码埋点事件」创建。' +
        '这里填 outlink 后，站点卡和首页便捷入口会统一上报，cat 记分类、site 记入口；留空则只统计访问，不发送点击事件。' +
        '修改现有统计配置前请先保留原站点 ID。</p>' +

      '<h3 class="adm-sub">快捷入口（首页那一排自用链接）</h3>' +
      '<p class="adm-hint">显示名的第一个字会做成小方块图标，所以名字尽量把中文放前面（「码云 Gitee」显示「码」）。最多 12 个，超过会排两行以上。</p>' +
      '<table class="adm-table"><thead><tr><th style="width:140px">显示名</th><th>用途说明</th><th>链接</th><th style="width:104px">底色</th><th style="width:36px"></th></tr></thead><tbody>' +
        (c.quickLinks || []).map(function (q, i) {
          return '<tr><td><input class="inp" data-ql="name" data-i="' + i + '" value="' + esc(q.name) + '"></td>' +
            '<td><input class="inp" data-ql="desc" data-i="' + i + '" value="' + esc(q.desc || '') + '" maxlength="24" placeholder="例如：收发邮件"></td>' +
            '<td><input class="inp mono" data-ql="url" data-i="' + i + '" value="' + esc(q.url) + '"></td>' +
            '<td><select class="inp" data-ql="orb" data-i="' + i + '">' +
              ['teal', 'yellow', 'mint', 'sky', 'coral', 'grape'].map(function (o) {
                return '<option value="' + o + '"' + (q.orb === o ? ' selected' : '') + '>' + o + '</option>';
              }).join('') + '</select></td>' +
            '<td><button type="button" class="mini mini--danger" data-qldel="' + i + '">×</button></td></tr>';
        }).join('') + '</tbody></table>' +
      '<div class="adm-acts"><button type="button" class="px-btn px-frame" id="addQuick">加一个入口</button></div>' +

      '<h3 class="adm-sub">友情链接（页脚那一行）</h3>' +
      '<p class="adm-hint">填了就排在页脚「工具」后面，一行里跟着显示；一个都没填就只显示「友情链接：」。最多 8 个，建议填同类站点。</p>' +
      '<table class="adm-table"><thead><tr><th style="width:180px">名字</th><th>网址</th><th style="width:36px"></th></tr></thead><tbody>' +
        (c.friendLinks || []).map(function (f, i) {
          return '<tr><td><input class="inp" data-fl="name" data-i="' + i + '" value="' + esc(f.name || '') + '"></td>' +
            '<td><input class="inp mono" data-fl="url" data-i="' + i + '" value="' + esc(f.url || '') + '"></td>' +
            '<td><button type="button" class="mini mini--danger" data-fldel="' + i + '">×</button></td></tr>';
        }).join('') + '</tbody></table>' +
      '<div class="adm-acts"><button type="button" class="px-btn px-frame" id="addFriend">加一个友联</button></div>' +

      '<h3 class="adm-sub">文章分类</h3>' +
      '<table class="adm-table"><thead><tr><th style="width:180px">名字</th><th style="width:140px">id</th><th style="width:76px">排序</th><th></th></tr></thead><tbody>' +
        c.postCategories.map(function (x, i) {
          return '<tr><td><input class="inp" data-pc="name" data-i="' + i + '" value="' + esc(x.name) + '"></td>' +
            '<td><input class="inp mono" data-pc="id" data-i="' + i + '" value="' + esc(x.id) + '"></td>' +
            '<td><button type="button" class="mini" data-pcmove="' + i + '" data-dir="-1" title="上移"' +
              (i === 0 ? ' disabled' : '') + '>↑</button> ' +
            '<button type="button" class="mini" data-pcmove="' + i + '" data-dir="1" title="下移"' +
              (i === c.postCategories.length - 1 ? ' disabled' : '') + '>↓</button></td>' +
            '<td><button type="button" class="mini mini--danger" data-pcdel="' + i + '">×</button></td></tr>';
        }).join('') + '</tbody></table>' +

      '<h3 class="adm-sub">文章标签（名字 → 英文 slug）</h3>' +
      '<table class="adm-table"><thead><tr><th style="width:180px">中文名</th><th style="width:160px">slug</th><th></th></tr></thead><tbody>' +
        Object.keys(c.postTags).map(function (k) {
          return '<tr><td><input class="inp" data-pt="k" data-k="' + esc(k) + '" value="' + esc(k) + '"></td>' +
            '<td><input class="inp mono" data-pt="v" data-k="' + esc(k) + '" value="' + esc(c.postTags[k]) + '"></td>' +
            '<td><button type="button" class="mini mini--danger" data-ptdel="' + esc(k) + '">×</button></td></tr>';
        }).join('') + '</tbody></table>' +

      '<h3 class="adm-sub">自定义跳转（旧地址 → 新地址）</h3>' +
      '<table class="adm-table"><thead><tr><th>旧路径</th><th>新路径</th><th style="width:36px"></th></tr></thead><tbody>' +
        Object.keys(c.redirects).map(function (k) {
          return '<tr><td><input class="inp mono" data-rd="k" data-k="' + esc(k) + '" value="' + esc(k) + '"></td>' +
            '<td><input class="inp mono" data-rd="v" data-k="' + esc(k) + '" value="' + esc(c.redirects[k]) + '"></td>' +
            '<td><button type="button" class="mini mini--danger" data-rddel="' + esc(k) + '">×</button></td></tr>';
        }).join('') + '</tbody></table>' +
      '<div class="adm-acts"><button type="button" class="px-btn px-frame" id="addRedirect">加一条跳转</button>' +
      '<button type="button" class="px-btn px-frame" id="addPostCat">加文章分类</button></div>';

    bind();
  }

  function field(path, label, val, ph) {
    var id = 'f_' + path.replace(/\./g, '_');
    return '<label class="adm-field"><span>' + esc(label) + '</span>' +
      '<input class="inp" id="' + id + '" data-cfg="' + path + '" value="' + esc(val == null ? '' : val) + '"' +
      (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>';
  }

  function setPath(path, v) {
    var p = path.split('.');
    var o = C();
    for (var i = 0; i < p.length - 1; i++) { o[p[i]] = o[p[i]] || {}; o = o[p[i]]; }
    o[p[p.length - 1]] = v;
  }

  function bind() {
    var box = $('#setPane');
    var c = C();   // 推荐位 / 广告位代码直接读写 config，这里取一次

    $$('[data-cfg]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        ADM.dirty = true;
        var v = inp.value;
        if (inp.type === 'number') v = Number(v) || 0;
        setPath(inp.dataset.cfg, v);
        ADM.validate();
      });
    });

    var d = $('#fDescription');
    if (d) d.addEventListener('input', function () {
      ADM.dirty = true;
      C().description = this.value;
      $('#descN').textContent = this.value.length + ' 字';
    });

    [['#fAds', 'ads.enabled'], ['#fLive', 'live']].forEach(function (pair) {
      var n = $(pair[0]);
      if (n) n.addEventListener('change', function () {
        ADM.dirty = true;
        setPath(pair[1], this.checked);
        render();
        if (pair[1] === 'live') {
          ADM.toast(this.checked
            ? '上线开关已打开。还有 seed 状态的站点时，生成网站会被拦下来——先去「站点」页签改核验状态。'
            : '已退回未上线：robots.txt 继续封站，页面继续带 noindex。',
            this.checked ? 'warn' : '');
        }
      });
    });

    /* 三个第三方资源站的一键下架。勾 = 保留，取消勾 = 整站消失（config.json 的 showResources）。
       这个开关和广告开关无关：广告关的是广告位，这里关的是三个资源站。 */
    var fsr = $('#fShowRes');
    if (fsr) fsr.addEventListener('change', function () {
      ADM.dirty = true;
      setPath('showResources', this.checked);
      render();
      ADM.toast(this.checked ? '三个资源站保留在「更多资源」分组里' : '三个资源站已整站下架（保存后重新生成才生效）',
        this.checked ? '' : 'warn');
    });

    /* 首页推荐位（4 格）：名字 / 网址 / 说明 */
    (Array.isArray(c.promos) ? c.promos : []).forEach(function (p, i) {
      var row = box.querySelector('[data-pi="' + i + '"]');
      if (!row) return;
      $$('[data-promo]', row).forEach(function (inp) {
        var sync = function () {
          ADM.dirty = true;
          c.promos = c.promos || [];
          c.promos[i] = c.promos[i] || {};
          c.promos[i][inp.dataset.promo] = inp.value;
        };
        inp.addEventListener('input', sync);
        inp.addEventListener('change', sync);
      });
    });
    $$('[data-promo-del]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.promoDel);
        if (!confirm('删掉第 ' + (i + 1) + ' 条推荐？')) return;
        ADM.snapshot('删除推荐位');
        c.promos = c.promos || [];
        c.promos.splice(i, 1);
        render();
      });
    });
    $$('[data-promo-flag]', box).forEach(function (inp) {
      inp.addEventListener('change', function () {
        var row = inp.closest('[data-pi]');
        if (!row) return;
        var i = Number(row.dataset.pi);
        ADM.dirty = true;
        c.promos = c.promos || [];
        c.promos[i] = c.promos[i] || {};
        c.promos[i].promo = inp.checked;
      });
    });
    var addPromo = $('#addPromo');
    if (addPromo) addPromo.addEventListener('click', function () {
      c.promos = c.promos || [];
      if (c.promos.length >= 4) { ADM.toast('最多 4 条，再多首页也放不下。', 'warn'); return; }
      ADM.snapshot('加推荐位');
      c.promos.push({ name: '', url: '', desc: '' });
      render();
    });

    /* 广告位代码：每个 textarea 写回 config.ads.snippets[位置 id] */
    $$('[data-snip]', box).forEach(function (ta) {
      var sync = function () {
        ADM.dirty = true;
        var snips = c.ads.snippets = c.ads.snippets || {};
        snips[ta.dataset.snip] = ta.value;
      };
      ta.addEventListener('input', sync);
      ta.addEventListener('change', sync);
    });

    [['#fPalette', 'defaultPalette'], ['#fTheme', 'defaultTheme'], ['#fNotice', 'notice'],
     ['#fAnnounce', 'announce'],
     ['#fAdProvider', 'ads.provider'], ['#fAnProvider', 'analytics.provider']].forEach(function (pair) {
      var n = $(pair[0]);
      if (n) n.addEventListener('change', function () { ADM.dirty = true; setPath(pair[1], this.value); });
      if (n) n.addEventListener('input', function () { ADM.dirty = true; setPath(pair[1], this.value); });
    });

    /* 快捷入口 */
    $$('[data-ql]', box).forEach(function (n) {
      var sync = function () {
        ADM.dirty = true;
        var q = C().quickLinks[Number(n.dataset.i)];
        if (q) q[n.dataset.ql] = n.value;
        ADM.validate();
      };
      n.addEventListener('input', sync);
      n.addEventListener('change', sync);
    });
    $$('[data-qldel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.qldel);
        var q = C().quickLinks[i];
        if (!confirm('删掉快捷入口「' + q.name + '」？')) return;
        ADM.snapshot('删除快捷入口');
        C().quickLinks.splice(i, 1);
        render();
      });
    });
    var aq = $('#addQuick');
    if (aq) aq.addEventListener('click', function () {
      ADM.snapshot('新增快捷入口');
      C().quickLinks.push({ name: '新入口', desc: '', url: 'https://', orb: 'teal' });
      render();
    });

    /* 友情链接 */
    $('[data-fl]', box).forEach(function (n) {
      var sync = function () {
        ADM.dirty = true;
        var f = C().friendLinks[Number(n.dataset.i)];
        if (f) f[n.dataset.fl] = n.value;
        ADM.validate();
      };
      n.addEventListener('input', sync);
      n.addEventListener('change', sync);
    });
    $('[data-fldel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.fldel);
        var f = C().friendLinks[i];
        if (!f) return;
        if (!confirm('删掉友情链接「' + (f.name || f.url || '这一条') + '」？')) return;
        ADM.snapshot('删除友情链接');
        C().friendLinks.splice(i, 1);
        render();
      });
    });
    var af = $('#addFriend');
    if (af) af.addEventListener('click', function () {
      if (C().friendLinks.length >= 8) { ADM.toast('友情链接最多 8 个'); return; }
      ADM.snapshot('新增友情链接');
      C().friendLinks.push({ name: '', url: '' });
      render();
    });

    /* 文章分类 */
    $$('[data-pc]', box).forEach(function (inp) {
      inp.addEventListener('input', function () {
        ADM.dirty = true;
        var i = Number(inp.dataset.i);
        C().postCategories[i][inp.dataset.pc] = inp.value;
      });
    });
    /* 文章分类排序（2026-11-15）：上移 / 下移，顺序就是前台显示顺序。
       写法沿用 cats.js：先 snapshot 进撤销栈，改数组再 render。 */
    $$('[data-pcmove]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.pcmove), j = i + Number(b.dataset.dir);
        var list = C().postCategories;
        if (j < 0 || j >= list.length) return;
        ADM.snapshot('调整文章分类顺序');
        var t = list[i]; list[i] = list[j]; list[j] = t;
        render();
      });
    });
    $$('[data-pcdel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.pcdel);
        var item = C().postCategories[i];
        if (!confirm('删掉文章分类「' + item.name + '」？已有文章不会跟着删。')) return;
        ADM.snapshot('删除文章分类');
        C().postCategories.splice(i, 1);
        render();
      });
    });

    /* 标签 */
    $$('[data-pt]', box).forEach(function (inp) {
      inp.addEventListener('change', function () {
        var oldKey = inp.dataset.k;
        if (inp.dataset.pt === 'k') {
          if (!inp.value.trim()) return;
          ADM.dirty = true;
          var v = C().postTags[oldKey];
          delete C().postTags[oldKey];
          C().postTags[inp.value.trim()] = v;
          render();
        } else {
          ADM.dirty = true;
          C().postTags[oldKey] = inp.value.trim();
        }
      });
    });
    $$('[data-ptdel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        ADM.snapshot('删除标签');
        delete C().postTags[b.dataset.ptdel];
        render();
      });
    });

    /* 跳转 */
    $$('[data-rd]', box).forEach(function (inp) {
      inp.addEventListener('change', function () {
        var oldKey = inp.dataset.k;
        ADM.dirty = true;
        if (inp.dataset.rd === 'k') {
          var v = C().redirects[oldKey];
          delete C().redirects[oldKey];
          C().redirects[inp.value.trim()] = v;
          render();
        } else {
          C().redirects[oldKey] = inp.value.trim();
        }
      });
    });
    $$('[data-rddel]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        ADM.snapshot('删除跳转');
        delete C().redirects[b.dataset.rddel];
        render();
      });
    });

    var ar = $('#addRedirect');
    if (ar) ar.addEventListener('click', function () {
      ADM.snapshot('新增跳转');
      C().redirects['old/path/'] = 'new/path/';
      render();
    });
    var ap = $('#addPostCat');
    if (ap) ap.addEventListener('click', function () {
      ADM.snapshot('新增文章分类');
      C().postCategories.push({ id: 'newcat', name: '新分类' });
      render();
    });
  }

  /* 2026-11-05（MUSE 执行文件 5.2）：「站长自填」这一页 = 站点设置 + 页面编辑 */
  ADM.onTab('settings', function () {
    render();
    if (window.ADM_Pages && window.ADM_Pages.render) window.ADM_Pages.render();
  });
})(window);
