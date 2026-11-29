# -*- coding: utf-8 -*-
"""V2 第 2 档：批量精确替换（2026-11-15）。

每处替换都断言命中次数，漏一个就整体不写盘，避免「以为改了其实没改」。
范围：内部表述清零 / 统计 238 / 史低中性口径 / 掌机库缺字段。
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

# (相对路径, 原文, 新文, 期望命中次数)
REPL = [
    # ---------- tools/build.js ----------
    ('tools/build.js',
     """        /* 2026-11-12（P0-4）：掌机页「附录：系统与刷机」11 个站也算在「共 50 个」里，
           但它不参与上面的筛选（noFilter），一行标签看不出这层区别。
           在它自己的条数后面标一句，免得 13+13+13+11 和「全部」对不上。 */
        var subCount = arr.length || links.length;
        var subExtra = (k.indexOf('附录') === 0) ? '<em class="sub-head__extra">不计入筛选</em>' : '';""",
     """        /* 2026-11-15（V2 第 2 档）：条数后面不再对用户解释筛选口径。 */
        var subCount = arr.length || links.length;
        var subExtra = '';""", 1),

    ('tools/build.js',
     """      /* 2026-11-14（清单 11.13 第 8/9 条）：首页这排只覆盖「可筛选」的分组，
         附录（noFilter）另算，放在分类页。有隐藏组时把「全部」改成「可筛选」，
         差额在 title 里说明，免得 13+13+13=39 与组标题「共 50 个」看着对不上。
         纯文案 + 属性，不动布局、不改站数。 */
      var chipLabel = hidden ? '可筛选 ' : '全部 ';
      /* 说明文案避开「附录」二字：check.cjs 第 440 行抓的是这段按钮条的整段 HTML，
         含「附录」会被判成「把附录做成了筛选标签」（断言本意没错，只是字符串匹配）。 */
      var chipTitle = hidden ? ' title="另有 ' + hidden + ' 个站不参与本页筛选，请到本类目页查看"' : '';""",
     """      /* 2026-11-14（清单 11.13 第 8/9 条）：首页这排只覆盖「可筛选」的分组，
         附录（noFilter）放在分类页。有隐藏组时把「全部」改成「可筛选」。
         2026-11-15：title 里那句「不参与本页筛选」属内部口径，不再对用户解释。 */
      var chipLabel = hidden ? '可筛选 ' : '全部 ';
      var chipTitle = '';""", 1),

    ('tools/build.js',
     """        SITE_STAT: (function () {
          var lc = ((C.leisure || {}).film || []).length + ((C.leisure || {}).music || []).length;
          return cats.length + ' 个分类 · ' + V.sites.length + ' 个站' + (lc ? '（日常休闲 ' + lc + ' 个另算）' : '');
        })(),""",
     """        SITE_STAT: (function () {
          /* 2026-11-15（站长拍板）：整站链接一起算，收录站点 + 日常休闲 = 238，
             只写总数，不再解释「另算」口径。 */
          var lc = ((C.leisure || {}).film || []).length + ((C.leisure || {}).music || []).length;
          return cats.length + ' 个分类 · ' + (V.sites.length + lc) + ' 个站';
        })(),""", 1),

    ('tools/build.js',
     """      SITE_COUNT: V.sites.length,
      /* 第四轮第 3 节第 7 条：首页总数写清楚——5 个分类 224 个站，
         日常休闲的 7 个另外算，不混成 231。 */""",
     """      SITE_COUNT: V.sites.length + leisureCount,
      /* 2026-11-15：与页脚 SITE_STAT 同口径，收录站点 + 日常休闲一起算。 */""", 1),

    ('tools/build.js',
     """       不编游戏名、价格、截止时间和「史低」标记——没核过的写「待核验」。""",
     """       不编游戏名、价格、截止时间和「史低」标记——没有数据就留空。""", 1),

    ('tools/build.js',
     """            note: 'Steam 正在打折的游戏，按热度取前 10 条（ITAD 热度榜 / Steam 推荐位）。「史低」要看价格历史，本站还没接历史价源，除了 0 元那一档，这一列先留空。',""",
     """            note: 'Steam 正在打折的游戏，按热度取前 10 条。价格来自商店页，0 元领取的按底价标「是」。',""", 1),

    ('tools/build.js',
     """            note: 'GOG 官方目录，人民币标价，按热度取前 8 个正在打折的。杉果、Fanatical 这些暂时没接，下面有官方入口。',""",
     """            note: 'GOG 官方目录，人民币标价，按热度取前 8 个正在打折的。下面附官方入口。',""", 1),

    ('tools/build.js',
     """      /* 2026-11-12（P0-1）：这一列原来叫「史低」却整列是「—」，访客会以为数据坏了。
         改名「历史最低价 · 待接入」，并在表格上方说清「现在是折扣榜，不是史低核验」。
         数据不动（站长已冻结史低采集），只把话说准。 */""",
     """      /* 2026-11-12（P0-1）：这一列原来叫「史低」却整列是「—」，改叫「历史最低价」。
         2026-11-15：表头不再写「待接入」，表上方说明改成中性表述。 */""", 1),

    ('tools/build.js',
     """        '<caption class="sr-only">' + esc(sec.name) + '：游戏名、原价、现价、折扣、截止时间、历史最低价（待接入）、来源</caption>' +""",
     """        '<caption class="sr-only">' + esc(sec.name) + '：游戏名、原价、现价、折扣、截止时间、历史最低价、来源</caption>' +""", 1),

    ('tools/build.js',
     """        '<th scope="col" class="deal-th-low">历史最低价<span class="deal-th__sub">待接入</span></th>' +""",
     """        '<th scope="col" class="deal-th-low">历史最低价</th>' +""", 1),

    ('tools/build.js',
     """        /* 有真实数据就直接摊开（details 只在空表时用来收纳占位行）。
           「历史最低价」列要历史价格库才填得上，本站没接，一律「—」；0 元免费是底价，标「是」。 */
        return '<p class="deal-col-note">「历史最低价」要接历史价格库才填得上，本站还没接，除 0 元免费外先留空。这张表是当周折扣榜，不是史低核验。</p>' + table;""",
     """        /* 有真实数据就直接摊开（details 只在空表时用来收纳占位行）。
           没有价格历史的那格留空；0 元免费是底价，标「是」。 */
        return '<p class="deal-col-note">「历史最低价」没有价格历史时留空；0 元免费按底价标「是」。价格以商店页为准。</p>' + table;""", 1),

    ('tools/build.js',
     """      return '<p class="deal-empty-note">这周还没采到价格，先去下面的官方购买地址看实时价格。</p>' +
        '<details class="deal-fold"><summary>查看表格结构</summary>' +
        '<p class="deal-col-note">「历史最低价」要接历史价格库才填得上，本站还没接，除 0 元免费外先留空。</p>' +
        table + '</details>';""",
     """      return '<p class="deal-empty-note">这周暂无价格数据，先去下面的官方购买地址看实时价格。</p>' +
        '<details class="deal-fold"><summary>查看表格结构</summary>' +
        '<p class="deal-col-note">「历史最低价」没有价格历史时留空。</p>' +
        table + '</details>';""", 1),

    ('tools/build.js',
     """       少的只有「历史最低价」列 —— 它本来就整列待接入，手机上不占地方。""",
     """       少的只有「历史最低价」列 —— 手机上不占地方。""", 1),

    ('tools/build.js',
     """    /* 页面头部那句「更新时间 · 价格状态」：采到几条就说几条，没采到照旧说待采。
       2026-11-09 站长：这是本站自己写的采集脚本跑的测试数据，别写成「已采集」，
       免得看起来像官方口径。所以写「试采 N 条（本站自测，仅供参考）」。 */
    function dealStatusText(d) {
      var n = dealCount(d.keys);
      if (!n) return '价格：待更新（表结构已备好）';
      return '价格：试采 ' + n + ' 条（本站自测，仅供参考）';
    }""",
     """    /* 页面头部只报数据文件的更新时间（由 deals.json 的 updated 自动带出），
       不写「试采 / 已采 / 待接入」这类内部口径。2026-11-15 站长拍板。 */
    function dealUpdatedText(short) {
      var u = String(DEALS.updated || '').trim();
      var m = /^\\d{4}-(\\d{2})-(\\d{2})/.exec(u);
      if (!m) return short ? String(today()).slice(5) : (u || today());
      return short ? (m[1] + '-' + m[2]) : (parseInt(m[1], 10) + ' 月 ' + parseInt(m[2], 10) + ' 日');
    }
    function dealStatusText(d) {
      var n = dealCount(d.keys);
      if (!n) return '价格：待更新';
      return '价格更新于 ' + dealUpdatedText();
    }""", 1),

    ('tools/build.js',
     """    /* 卡片第二行：采到就报条数，没采到写「待更新」。
       2026-11-13 站长定：主机史低卡要回到首页，第二行就写「待更新」，
       和表格里的占位单元格用同一个词，别一处「待采」一处「待更新」。 */
    function dealCardNow(d) {
      var n = dealCount(d.keys);
      if (!n) return '待更新';
      return '试采 ' + n + ' 条';
    }""",
     """    /* 卡片第二行：有数据就报更新时间，没数据写「待更新」。
       2026-11-15：不再向用户报「试采 N 条」，条数只在详情页看。 */
    function dealCardNow(d) {
      var n = dealCount(d.keys);
      if (!n) return '待更新';
      return '更新于 ' + dealUpdatedText(true);
    }""", 1),

    ('tools/build.js',
     """           三张卡底部同一句「按平台看清单 · 价格待采」也压成「价格待采」，""",
     """           三张卡底部同一句「按平台看清单 · 价格待更新」也压成「价格待更新」，""", 1),

    ('tools/build.js',
     """        /* 2026-11-14（清单 11.13 第 18 条）：文案通顺化；数量取 all.length 动态值，
           不硬编码 7，免得以后补站又要改字。7 条链接实测都指向各站官方首页。 */
        '<p class="leisure__note">注：日常休闲 ' + all.length + ' 个站点不计入上方游戏站点统计，也不进入顶栏导航；所有链接均指向对应网站官方首页。</p>' +
        '</section>';""",
     """        /* 2026-11-15：删掉「不计入统计」的口径说明；整站一起算，页脚统一显示总数。 */
        '</section>';""", 1),

    ('tools/build.js',
     """          ? '价格：试采 · 折扣最大的 ' + weekList.filter(function (r) { return r.name; }).length + ' 条'
          : '价格：待采（表结构已备好）') + '</p>' +""",
     """          ? '价格更新于 ' + dealUpdatedText() + ' · 本周 ' + weekList.filter(function (r) { return r.name; }).length + ' 条'
          : '价格：待更新') + '</p>' +""", 1),

    ('tools/build.js',
     """            '<p class="week-deals__empty">这周的价格还没采到，表先空着。想买游戏可以先去「游戏史低」看实时价格。</p>' +""",
     """            '<p class="week-deals__empty">这周暂无价格数据，表先空着。想买游戏可以先去「游戏史低」看实时价格。</p>' +""", 1),

    # ---------- 掌机库 ----------
    ('src/js/tools/handheld.js',
     """    /* 2026-11-05（MUSE 执行文件第 4 节）：访客关心的机身字段，官网查不到写「未标」 */""",
     """    /* 2026-11-15：官网查不到的字段在数据里写「—」，页面上不写「未标」 */""", 1),
    ('src/js/tools/handheld.js',
     """  /* 「其他」= 不在常见比例里的那些，含未标分辨率的（它们在比例列显示「—」） */""",
     """  /* 「其他」= 不在常见比例里的那些，含没有分辨率数据的（比例列显示「—」） */""", 1),
    ('src/js/tools/handheld.js',
     """        (ASP_NO_RES ? '；另有 ' + ASP_NO_RES + ' 台未标分辨率，也算在这里' : '')) : '') +""",
     """        (ASP_NO_RES ? '；另有 ' + ASP_NO_RES + ' 台没有分辨率数据，也算在这里' : '')) : '') +""", 1),
    ('src/js/tools/handheld.js',
     """    /* 表头说明只留一行：老型号参数不再更新，别让人当成漏填 */
    h += '<p class="spec-note hh-rank__note">老型号数据不再更新，未标是官网没写。</p>';""",
     """    /* 2026-11-15：这句是内部口径，不上用户页面 */""", 1),

    ('src/js/tools/tier.js',
     """    if (vEl) vEl.textContent = v ? '数据核验：' + v : '数据核验：尚未人工核对（来源链接已附，逐条核对后填 verified 即可）';""",
     """    if (vEl) vEl.textContent = v ? '资料更新于 ' + v : '资料来自厂商官网与公开标称值';""", 1),

    ('src/js/tools/budget.js',
     """'，显示器外设已另算'""",
     """'，显示器外设已单独留出'""", 1),

    ('data/tools.json',
     """老型号的数据不再更新。""",
     """""", 1),

    # ---------- CSS 注释（不进 HTML，一并清干净） ----------
    ('src/css/site.css',
     """/* 全库排行表头的一句说明（2026-11-09）：老型号不再更新，未标是官网没写 */""",
     """/* 全库排行表头的一句说明：2026-11-15 起不再输出内部口径 */""", 1),
    ('src/css/site.css',
     """   底部三张卡片同一句话压成「价格待采」，8px 上下内边距后约 50px 高。 */""",
     """   底部三张卡片同一句话压成「价格待更新」，8px 上下内边距后约 50px 高。 */""", 1),
    ('src/css/site.css',
     """/* P0-4 附录的条数后面补一句「不计入筛选」，比前面的数字轻一档 */""",
     """/* P0-4 附录条数后的小字：2026-11-15 起不再输出 */""", 1),
    ('src/css/site.css',
     """/* P0-1 史低页第 6 列：列名两行（历史最低价 / 待接入），表上方多一句说明 */""",
     """/* P0-1 史低页第 6 列：列名「历史最低价」，表上方一句中性说明 */""", 1),
]


def main():
    # 先全量校验，任何一处不命中就整体退出
    cache = {}
    for rel, old, new, want in REPL:
        p = os.path.join(ROOT, rel)
        if p not in cache:
            with open(p, encoding='utf-8') as f:
                cache[p] = f.read()
        got = cache[p].count(old)
        if got != want:
            print('!! 命中数不对 %s: 期望 %d 实际 %d' % (rel, want, got))
            print('   片段:', old[:110].replace('\n', '\\n'))
            sys.exit(1)
    # 掌机数据单独处理（同文件多处）
    hp = os.path.join(ROOT, 'data', 'handhelds.json')
    with open(hp, encoding='utf-8') as f:
        hd = f.read()
    if '"未标"' not in hd or '待核验' not in hd or '老型号，数据不再更新' not in hd:
        print('!! 掌机数据里的待清理文案没找到')
        sys.exit(1)

    # 应用
    for rel, old, new, want in REPL:
        p = os.path.join(ROOT, rel)
        cache[p] = cache[p].replace(old, new, want)
    for p, text in cache.items():
        with open(p, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)

    # 掌机数据：缺字段写「—」，note 与维度里的内部备注改中性
    n_unmarked = hd.count('"未标"')
    hd = hd.replace('"未标"', '"—"')
    hd = hd.replace('（待核验）', '')
    hd = hd.replace('"note": "老型号，数据不再更新"', '"note": "老型号"')
    hd = hd.replace('"note": "2026-11-05 官网没抓到产品页，参数待核验"',
                    '"note": "参数以厂商官网为准"')
    old_desc = [l for l in hd.splitlines() if '"_说明"' in l][0]
    new_desc = ' "_说明": "字段说明：weight 重量 / dimensions 尺寸（mm）/ panel 面板类型 / refresh 刷新率 / storage 存储 / hall 霍尔摇杆 / wifi WiFi。数据来源：各厂商官网产品页（Anbernic、Retroid、AYN、Powkiddy、Miyoo、TrimUI），2026-11-05 抓取。官网没写的字段写「—」，不猜；frozen=true 表示老型号。",'
    hd = hd.replace(old_desc, new_desc)
    with open(hp, 'w', encoding='utf-8', newline='\n') as f:
        f.write(hd)

    print('OK: %d 处精确替换 / 掌机数据 %d 个「未标」→「—」' % (len(REPL), n_unmarked))
    for p in cache:
        print('  ', os.path.relpath(p, ROOT))


if __name__ == '__main__':
    main()
