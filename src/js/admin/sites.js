/* 站点页签：筛选、行内编辑、批量移动、排序、重复 URL 提示 */
(function (global) {
  'use strict';
  var ADM = global.ADM, V = global.SiteValidate;
  var $ = ADM.$, $$ = ADM.$$, esc = ADM.esc;

  var st = { cat: '', q: '', tag: '', page: 1, per: 30, open: null, picked: {}, bulkCat: '', bulkSub: '' };

  var TAG_LABEL = { external: '外链', bilibili: 'B站', sponsor: '广告', friend: '友链', free: '免费' };

  function cats() { return (ADM.data.categories && ADM.data.categories.categories || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
  function sites() { return ADM.data.sites.sites || []; }
  function subName(x) { return typeof x === 'string' ? x : (x && x.name) || ''; }
  function subNames(list) { return (list || []).map(subName); }

  /* 2026-11-05 第二轮第 16 条：卡片标签的四个底层字段 */
  function cardTags(x) {
    var out = [];
    if ((x.tags || []).indexOf('hot') > -1) out.push('hot');
    if (x.pin) out.push('pick');
    if (x.lang === 'en') out.push('en');
    if (x.owner_pick) out.push('third');
    return out;
  }
  function hotCount() { return sites().filter(function (x) { return (x.tags || []).indexOf('hot') > -1; }).length; }
  function pickCount(catId) { return sites().filter(function (x) { return x.pin === true && (!catId || x.cat === catId); }).length; }
  function catName(id) {
    var c = cats().filter(function (x) { return x.id === id; })[0];
    return c ? c.name : id;
  }
  /* 2026-11-03（5.10 第 9 条）：v1.3 里「站长自选」已经不再单独成类，
     ownerpick 这个类目不存在了。以前勾一下就把站点挪过去，
     现在只改「更多资源」这个分组，类目原地不动。 */
  var MORE_SUB = '更多资源';
  /* 2026-11-03：类目从 12 个并到 6 个，platform 已经不存在了，
     这里没跟着改会让「单机游戏」下的站点一勾 owner_pick 就报「类目不对」。 */
  var OWNER_PICK_CATS = ['games', 'retro'];
  function moreSubOf(catId) {
    var c = cats().filter(function (x) { return x.id === catId; })[0];
    if (!c) return '';
    var subs = subNames(c.subs);
    return subs.indexOf(MORE_SUB) > -1 ? MORE_SUB : '';
  }

  function filtered() {
    var q = st.q.trim().toLowerCase();
    return sites().filter(function (s) {
      if (st.cat && s.cat !== st.cat) return false;
      if (st.tag && (s.tags || []).indexOf(st.tag) < 0) return false;
      if (q) {
        var hay = (s.name + ' ' + s.url + ' ' + s.desc + ' ' + s.id + ' ' + (s.sub || '') + ' ' + catName(s.cat)).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) {
      if (a.cat !== b.cat) return catName(a.cat).localeCompare(catName(b.cat), 'zh');
      return (a.order || 0) - (b.order || 0);
    });
  }

  /* 批量条：没选站时显示「全选当前筛选」，选了站再展开移动/删除。
     移动要能同时指定「类目 + 二级分组」——只改类目会把站点留在一个
     新类目里不存在的分组名下（比如从「复古掌机·掌机系统」挪到「单机游戏」）。 */
  function bulkBarHtml(totalN, pickedN) {
    var catOpts = cats().map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (st.bulkCat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var target = cats().filter(function (c) { return c.id === st.bulkCat; })[0];
    var subs = subNames(target && target.subs);
    var subOpts = '<option value="">不分组</option>' + subs.map(function (k) {
      return '<option value="' + esc(k) + '"' + (st.bulkSub === k ? ' selected' : '') + '>' + esc(k) + '</option>';
    }).join('');
    return '<div class="bulk-bar' + (pickedN ? '' : ' bulk-bar--idle') + '">' +
      '<span>' + (pickedN ? '选了 ' + pickedN + ' 条' : '本页 ' + totalN + ' 条') + '</span>' +
      (pickedN ?
        '<select class="inp" id="bulkTo" style="max-width:150px">' + catOpts + '</select>' +
        '<select class="inp" id="bulkSub" style="max-width:150px"' + (subs.length ? '' : ' disabled') + '>' + subOpts + '</select>' +
        '<button type="button" class="px-btn px-frame" id="bulkGo">移动</button>' :
        '') +
      '<button type="button" class="px-btn px-frame" id="bulkAll">全选当前 ' + totalN + ' 条</button>' +
      (pickedN ?
        '<button type="button" class="px-btn px-frame px-btn--danger" id="bulkDel">删掉</button>' +
        '<button type="button" class="px-btn" id="bulkClear">取消选择</button>' : '') +
      '</div>';
  }

  function render() {
    var box = $('#sitePane');
    if (!box) return;

    var list = filtered();
    if (!st.bulkCat) st.bulkCat = st.cat || (cats()[0] || {}).id || '';
    var pages = Math.max(1, Math.ceil(list.length / st.per));
    if (st.page > pages) st.page = pages;
    var slice = list.slice((st.page - 1) * st.per, st.page * st.per);
    var pickedN = Object.keys(st.picked).filter(function (k) { return st.picked[k]; }).length;

    box.innerHTML =
      '<div class="site-bar">' +
        '<select class="inp" id="sCat" style="max-width:190px">' +
          '<option value="">全部类目（' + sites().length + '）</option>' +
          cats().map(function (c) {
            var n = sites().filter(function (s) { return s.cat === c.id; }).length;
            return '<option value="' + esc(c.id) + '"' + (st.cat === c.id ? ' selected' : '') + '>' +
              esc(c.name) + '（' + n + '）</option>';
          }).join('') + '</select>' +
        '<select class="inp" id="sTag" style="max-width:130px">' +
          '<option value="">全部标记</option>' +
          Object.keys(TAG_LABEL).map(function (t) {
            return '<option value="' + t + '"' + (st.tag === t ? ' selected' : '') + '>' + TAG_LABEL[t] + '</option>';
          }).join('') + '</select>' +
        '<input class="inp grow" id="sQ" value="' + esc(st.q) + '" placeholder="搜名字、网址、描述…">' +
        '<select class="inp" id="sBulkStatus" style="max-width:180px" title="把当前筛选出来的站点整批改核验状态">' +
          '<option value="">把筛选出的 ' + list.length + ' 条标成…</option>' +
          '<option value="seed">seed · 还没人工核过</option>' +
          '<option value="review">review · 看过一遍</option>' +
          '<option value="live">live · 已核验</option>' +
        '</select>' +
        '<select class="inp" id="sBulkAccess" style="max-width:180px" title="把当前筛选出来的站点整批改国内访问标记">' +
          '<option value="">把筛选出的 ' + list.length + ' 条标成…</option>' +
          '<option value="direct">直连 · 国内直接能开</option>' +
          '<option value="proxy">需加速 · 国内打不开</option>' +
          '<option value="unknown">没标 · 还没查过</option>' +
        '</select>' +
        '<button type="button" class="px-btn px-frame" id="sAdd">新增站点</button>' +
      '</div>' +
      bulkBarHtml(list.length, pickedN) +
      '<div class="site-list">' + (slice.map(rowHtml).join('') || '<p class="adm-muted">这个筛选下没有站点。</p>') + '</div>' +
      '<div class="site-foot"><span class="ui">共 ' + list.length + ' 条 · 第 ' + st.page + ' / ' + pages + ' 页</span>' +
        '<span class="pager">' +
        '<button type="button" class="mini" data-pg="-1"' + (st.page <= 1 ? ' disabled' : '') + '>上一页</button>' +
        '<button type="button" class="mini" data-pg="1"' + (st.page >= pages ? ' disabled' : '') + '>下一页</button>' +
        '</span></div>';

    bind();
  }

  function rowHtml(s) {
    var isOpen = st.open === s.id;
    var dup = duplicateOf(s);
    var tags = (s.tags || []);
    /* 二级标题：只有配了 subs 的类目（如掌机）才显示这一栏 */
    var catSubs = subNames((cats().filter(function (c) { return c.id === s.cat; })[0] || {}).subs);
    return '<div class="srow' + (isOpen ? ' is-open' : '') + '" data-id="' + esc(s.id) + '">' +
      '<div class="srow__main">' +
        '<label class="ck ck--sq"><input type="checkbox" data-pick="' + esc(s.id) + '"' + (st.picked[s.id] ? ' checked' : '') + '></label>' +
        '<input class="inp srow__name" data-f="name" value="' + esc(s.name) + '" maxlength="24">' +
        '<input class="inp mono srow__url' + (dup ? ' bad' : '') + '" data-f="url" value="' + esc(s.url) + '"' +
          ' title="' + (dup ? '和「' + esc(dup) + '」重复' : '') + '">' +
        '<select class="inp srow__cat" data-f="cat">' +
          cats().map(function (c) {
            return '<option value="' + esc(c.id) + '"' + (s.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
          }).join('') + '</select>' +
        '<span class="srow__flags">' +
          (s.home ? '<span class="pill pill--card">首页</span>' : '') +
          (tags.indexOf('sponsor') > -1 ? '<span class="pill pill--promo">广告</span>' : '') +
          (tags.indexOf('bilibili') > -1 ? '<span class="pill pill--bili">B站</span>' : '') +
          (s.owner_pick ? '<span class="pill pill--pick">自选</span>' : '') +
          (s.pin ? '<span class="pill pill--card">置顶</span>' : '') +
          (s.pinPromo ? '<span class="pill pill--promo">推广</span>' : '') +
          (s.status && s.status !== 'seed' ? '<span class="pill pill--status">核验:' + esc(s.status) + '</span>' : '') +
          (s.access === 'proxy' ? '<span class="pill pill--warn">需加速</span>' : '') +
          (s.access === 'unknown' ? '<span class="pill pill--muted">没标</span>' : '') +
        '</span>' +
        '<span class="srow__acts">' +
        '<button type="button" class="mini" data-act="open" title="展开编辑">' + (isOpen ? '收起' : '编辑') + '</button>' +
        '<button type="button" class="mini" data-act="up" title="上移">↑</button>' +
        '<button type="button" class="mini" data-act="down" title="下移">↓</button>' +
        '<button type="button" class="mini mini--danger" data-act="del" title="删除">×</button>' +
        '</span>' +
      '</div>' +
      (isOpen ? '<div class="srow__more">' +
        '<label class="adm-field"><span>一句话描述（最多 30 字，卡片上显示）</span>' +
          '<input class="inp" data-f="desc" value="' + esc(s.desc || '') + '" maxlength="34"></label>' +
        '<div class="adm-grid2">' +
          '<div class="adm-field"><span>标记（至少选一个）</span><div class="ck-grid ck-grid--row">' +
            V.TAGS.map(function (t) {
              return '<label class="ck"><input type="checkbox" data-tag="' + t + '"' + (tags.indexOf(t) > -1 ? ' checked' : '') + '> ' + TAG_LABEL[t] + '</label>';
            }).join('') + '</div></div>' +
          '<div class="adm-field"><span>卡片标签（手动最多两个；新标按收录日期自动显示）</span>' +
            '<div class="tagpick" id="sCardTags">' +
              [['hot', '火热'], ['pick', '推荐'], ['en', '英文'], ['third', '第三方']].map(function (p) {
                var on = cardTags(s).indexOf(p[0]) > -1;
                return '<button type="button" class="tagpick__b" data-ctag="' + p[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + p[1] + '</button>';
              }).join('') +
            '</div>' +
            '<p class="adm-muted">本类推荐 ' + pickCount(s.cat) + ' / 2；近两周新收自动加「新」，不占手动名额。</p></div>' +
          '<div class="adm-field"><span>其他</span><div class="ck-grid ck-grid--row">' +
            '<label class="ck"><input type="checkbox" data-f="home"' + (s.home ? ' checked' : '') + '> 上首页</label>' +
            '<label class="ck"><input type="checkbox" data-f="owner_pick"' + (s.owner_pick ? ' checked' : '') + '> 站长自选</label>' +
            '<label class="ck"><input type="checkbox" data-f="pin"' + (s.pin ? ' checked' : '') + '> 推荐标（只出在卡片上）</label>' +
            '<label class="ck"><input type="checkbox" data-f="pinPromo"' + (s.pinPromo ? ' checked' : '') + '> 推广标（不占首页那 4 格）</label>' +
          '</div></div>' +
        '</div>' +
        '<div class="adm-grid3">' +
          '<label class="adm-field"><span>语言（非中文才出角标：英 / 日 / 西）</span><select class="inp" data-f="lang">' +
            '<option value="zh"' + (!s.lang || s.lang === 'zh' ? ' selected' : '') + '>中文</option>' +
            '<option value="zh-partial"' + (s.lang === 'zh-partial' ? ' selected' : '') + '>中文(部分)</option>' +
            '<option value="en"' + (s.lang === 'en' ? ' selected' : '') + '>英文</option>' +
            '<option value="ja"' + (s.lang === 'ja' ? ' selected' : '') + '>日文</option>' +
            '<option value="es"' + (s.lang === 'es' ? ' selected' : '') + '>西语</option></select></label>' +
          /* 2026-11-05：access 以前只能手改 JSON，现在后台能改。
             proxy = 国内要加速；unknown = 没查过；留空 = 直连。它决定「需加速」角标和同组排序。 */
          '<label class="adm-field"><span>国内访问（决定「需加速」角标和同组排序）</span><select class="inp" data-f="access">' +
            '<option value=""' + (!s.access ? ' selected' : '') + '>直连 · 国内直接能开</option>' +
            '<option value="proxy"' + (s.access === 'proxy' ? ' selected' : '') + '>需加速 · 国内打不开</option>' +
            '<option value="unknown"' + (s.access === 'unknown' ? ' selected' : '') + '>没标 · 还没查过</option>' +
          '</select></label>' +
          '<label class="adm-field"><span>核验月份（YYYY-MM，留空显示待核验）</span>' +
            '<input class="inp mono" data-f="verified" value="' + esc(s.verified || '') + '" placeholder="2026-11" maxlength="7"></label>' +
          '<label class="adm-field"><span>核验状态（上线开关打开时不许还有 seed）</span><select class="inp" data-f="status">' +
            '<option value="seed"' + (!s.status || s.status === 'seed' ? ' selected' : '') + '>seed · 还没人工核过</option>' +
            '<option value="review"' + (s.status === 'review' ? ' selected' : '') + '>review · 看过一遍、还没上线</option>' +
            '<option value="live"' + (s.status === 'live' ? ' selected' : '') + '>live · 已核验、可以对外</option>' +
          '</select></label>' +
          '<label class="adm-field"><span>购买链接 buyUrl（可选，仅推广位用）</span>' +
            '<input class="inp mono" data-f="buyUrl" value="' + esc(s.buyUrl || '') + '" placeholder="留空就行"></label>' +
          '<label class="adm-field"><span>收录日期（YYYY-MM-DD，首页「本周新增」按它算）</span>' +
            '<input class="inp mono" data-f="added" value="' + esc(s.added || '') + '" placeholder="2026-11-04" maxlength="10"></label>' +
        '</div>' +
        (catSubs.length ? '<label class="adm-field"><span>二级标题（这一类的小标题，不选就排在没标题那一档）</span>' +
          '<select class="inp" data-f="sub">' +
            '<option value=""' + (!s.sub ? ' selected' : '') + '>不分组</option>' +
            catSubs.map(function (k) {
              return '<option value="' + esc(k) + '"' + (s.sub === k ? ' selected' : '') + '>' + esc(k) + '</option>';
            }).join('') +
          '</select></label>' : '') +
        '<p class="adm-hint">id：<code>' + esc(s.id) + '</code>' + (dup ? ' · <b class="txt-bad">网址和「' + esc(dup) + '」重复</b>' : '') + '</p>' +
        '<div class="adm-acts adm-acts--tight">' +
          '<button type="button" class="px-btn px-frame" data-act="favicon">打开图标地址</button>' +
          '<label class="px-btn px-frame file-btn">上传图标<input type="file" accept="image/*" data-act="upload" hidden></label>' +
          '<span class="adm-muted" data-icon-state>' +
            (iconState(s.id)) +
          '</span>' +
        '</div>' +
      '</div>' : '') +
      '</div>';
  }

  function duplicateOf(s) {
    var u = String(s.url || '').trim().toLowerCase().replace(/\/+$/, '');
    if (!u) return '';
    var hit = sites().filter(function (x) {
      return x.id !== s.id && String(x.url || '').trim().toLowerCase().replace(/\/+$/, '') === u;
    })[0];
    return hit ? hit.name : '';
  }

  function bind() {
    var box = $('#sitePane');
    var sCat = $('#sCat');
    if (sCat) sCat.addEventListener('change', function () { st.cat = this.value; st.page = 1; render(); });
    var sTag = $('#sTag');
    if (sTag) sTag.addEventListener('change', function () { st.tag = this.value; st.page = 1; render(); });
    var sQ = $('#sQ');
    if (sQ) {
      var t = null;
      sQ.addEventListener('input', function () {
        var v = this.value;
        clearTimeout(t);
        t = setTimeout(function () { st.q = v; st.page = 1; render(); var n = $('#sQ'); if (n) { n.focus(); n.setSelectionRange(v.length, v.length); } }, 260);
      });
    }
    var add = $('#sAdd');
    if (add) add.addEventListener('click', addSite);

    /* 整批改核验状态：上线开关打开时不许还有 seed，一条条点太慢，所以给个批量的 */
    var sBulk = $('#sBulkStatus');
    if (sBulk) sBulk.addEventListener('change', function () {
      var v = this.value;
      if (!v) return;
      var list = filtered();
      if (!list.length) { ADM.toast('当前筛选下没有站点', 'warn'); this.value = ''; return; }
      if (!confirm('把当前筛选出的 ' + list.length + ' 个站点标成「' + v + '」？')) { this.value = ''; return; }
      ADM.snapshot('批量核验状态：' + v);
      list.forEach(function (s) { s.status = v; });
      ADM.dirty = true;
      this.value = '';
      render();
      ADM.toast('已把 ' + list.length + ' 个站点标成 ' + v + '（保存后写进 sites.json）');
    });

    /* 整批改国内访问标记：一次抓回来发现一批站要加速，一条条点太慢 */
    var sBulkAccess = $('#sBulkAccess');
    if (sBulkAccess) sBulkAccess.addEventListener('change', function () {
      var v = this.value;
      if (!v) return;
      var list = filtered();
      if (!list.length) { ADM.toast('当前筛选下没有站点', 'warn'); this.value = ''; return; }
      var label = v === 'direct' ? '直连' : (v === 'proxy' ? '需加速' : '没标');
      if (!confirm('把当前筛选出的 ' + list.length + ' 个站点标成「' + label + '」？')) { this.value = ''; return; }
      ADM.snapshot('批量国内访问：' + label);
      list.forEach(function (s) { s.access = v === 'direct' ? '' : v; });
      ADM.dirty = true;
      this.value = '';
      render();
      ADM.toast('已把 ' + list.length + ' 个站点标成 ' + label);
    });

    $$('[data-pg]', box).forEach(function (b) {
      b.addEventListener('click', function () { st.page += Number(b.dataset.pg); render(); });
    });

    /* 批量 */
    var toSel = $('#bulkTo');
    if (toSel) toSel.addEventListener('change', function () {
      st.bulkCat = this.value;
      st.bulkSub = '';
      render();
    });
    var subSel = $('#bulkSub');
    if (subSel) subSel.addEventListener('change', function () { st.bulkSub = this.value; });
    var ba = $('#bulkAll');
    if (ba) ba.addEventListener('click', function () {
      st.picked = {};
      filtered().forEach(function (s) { st.picked[s.id] = true; });
      render();
    });
    var go = $('#bulkGo');
    if (go) go.addEventListener('click', function () {
      var to = st.bulkCat;
      var wantSub = st.bulkSub;
      var ids = Object.keys(st.picked).filter(function (k) { return st.picked[k]; });
      if (!ids.length || !to) return;
      var target = cats().filter(function (c) { return c.id === to; })[0] || {};
      var subs = subNames(target.subs);
      ADM.snapshot('批量移动 ' + ids.length + ' 条');
      var maxOrder = sites().filter(function (s) { return s.cat === to; })
        .reduce(function (m, s) { return Math.max(m, s.order || 0); }, 0);
      ids.forEach(function (id, i) {
        var s = byId(id);
        if (!s) return;
        /* 分组落点：优先用批量条里选的那个；没选就沿用原名（目标类目里也有这个名字时），
           否则清空，避免留下一个目标类目里不存在的分组名。 */
        var keep = subs.indexOf(s.sub) > -1 ? s.sub : '';
        s.cat = to;
        s.sub = wantSub && subs.indexOf(wantSub) > -1 ? wantSub : keep;
        s.order = maxOrder + (i + 1) * 10;
      });
      st.picked = {};
      ADM.toast(ids.length + ' 条移到「' + catName(to) + (wantSub ? ' · ' + wantSub : '') + '」');
      render();
      ADM.validate();
    });
    var bd = $('#bulkDel');
    if (bd) bd.addEventListener('click', function () {
      var ids = Object.keys(st.picked).filter(function (k) { return st.picked[k]; });
      if (!ids.length) return;
      if (!confirm('删掉这 ' + ids.length + ' 个站点？')) return;
      ADM.snapshot('批量删除 ' + ids.length + ' 条');
      ADM.data.sites.sites = sites().filter(function (s) { return ids.indexOf(s.id) < 0; });
      st.picked = {};
      render();
      ADM.validate();
    });
    var bc = $('#bulkClear');
    if (bc) bc.addEventListener('click', function () { st.picked = {}; render(); });

    /* 行内 */
    $$('.srow', box).forEach(function (row) {
      var id = row.dataset.id;
      var s = byId(id);
      if (!s) return;

      var pick = $('[data-pick]', row);
      if (pick) pick.addEventListener('change', function () {
        st.picked[id] = this.checked;
        render();
      });

      $$('[data-act]', row).forEach(function (b) {
        b.addEventListener('click', function () {
          var act = b.dataset.act;
          if (act === 'open') { st.open = st.open === id ? null : id; render(); return; }
          if (act === 'del') {
            if (!confirm('删掉「' + s.name + '」？')) return;
            ADM.snapshot('删除站点：' + s.name);
            ADM.data.sites.sites = sites().filter(function (x) { return x.id !== id; });
            render(); ADM.validate(); return;
          }
          if (act === 'up' || act === 'down') {
            moveSite(s, act === 'up' ? -1 : 1);
          }
        });
      });

      $('[data-ctag]', row).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var k = btn.dataset.ctag;
          var cur = cardTags(s);
          var on = cur.indexOf(k) > -1;
          if (!on && cur.length >= 2) { ADM.toast('一张卡最多挂两个标签', 'bad'); return; }
          if (k === 'pick' && !on && pickCount(s.cat) >= 2) {
            ADM.toast('本类推荐最多 2 个，请先取消一个推荐', 'bad'); return;
          }
          ADM.snapshot('改卡片标签：' + s.name);
          ADM.dirty = true;
          if (k === 'hot') {
            var tg = (s.tags || []).filter(function (t) { return t !== 'hot'; });
            if (!on) tg.push('hot');
            s.tags = tg;
          }
          if (k === 'pick') s.pin = !on;
          if (k === 'en') s.lang = on ? 'zh' : 'en';
          if (k === 'third') {
            s.owner_pick = !on;
            if (!on && String(s.sub || '') !== '第三方资源') {
              ADM.toast('第三方资源站要放在「单机游戏 / 第三方资源」里，否则生成时会报错', 'bad');
            }
          }
          render();
        });
      });

      $('[data-f]', row).forEach(function (inp) {
        var f = inp.dataset.f;
        if (inp.type === 'checkbox') {
          inp.addEventListener('change', function () {
            if (f === 'pin' && inp.checked && !s.pin && pickCount(s.cat) >= 2) {
              ADM.toast('本类推荐最多 2 个，请先取消一个推荐', 'bad');
              inp.checked = false; return;
            }
            if (f === 'pinPromo' && inp.checked && !s.pin && pickCount(s.cat) >= 2) {
              ADM.toast('本类推荐最多 2 个，推广标也会占一个推荐名额', 'bad');
              inp.checked = false; return;
            }
            ADM.snapshot('改站点：' + s.name);
            ADM.dirty = true;
            s[f] = inp.checked;
            /* 2026-11-03（5.15）：置顶位与推广标。
               推广标只在置顶位才有意义，所以勾推广标就顺手把置顶也勾上；
               取消置顶则连带取消推广标，免得留一个永远不显示的开关。 */
            if (f === 'pinPromo' && inp.checked && !s.pin) {
              s.pin = true;
              var pinBox = row.querySelector('[data-f="pin"]');
              if (pinBox) pinBox.checked = true;
              ADM.toast('推广标只在置顶位显示，已顺便勾上「置顶」');
            }
            if (f === 'pin' && !inp.checked && s.pinPromo) {
              s.pinPromo = false;
              var promoBox = row.querySelector('[data-f="pinPromo"]');
              if (promoBox) promoBox.checked = false;
            }
            if (f === 'owner_pick' && inp.checked) {
              /* 资源站只能待在「单机游戏」「复古专区」末尾的「更多资源」里。
                 勾上就把分组挪过去；当前类目没有这一段时不硬挪，
                 提示站长先改类目，免得把人塞进一个不存在的类目。 */
              var sub2 = moreSubOf(s.cat);
              if (sub2) {
                s.sub = sub2;
                ADM.toast('已放进「' + catName(s.cat) + '」的「' + sub2 + '」');
              } else {
                s.owner_pick = false;
                inp.checked = false;
                ADM.toast('「站长自选」只能放在「单机游戏」或「复古专区」的「更多资源」里，请先把类目改成这两个之一', 'bad');
              }
            }
            render();
            ADM.validate();
          });
        } else {
          inp.addEventListener('input', function () {
            ADM.dirty = true;
            var v = inp.value;
            if (f === 'url') v = v.trim();
            s[f] = v;
            ADM.validate();
          });
          inp.addEventListener('change', function () {
            if (f === 'cat') {
              var maxOrder = sites().filter(function (x) { return x.cat === s.cat && x.id !== s.id; })
                .reduce(function (m, x) { return Math.max(m, x.order || 0); }, 0);
              s.order = maxOrder + 10;
            }
            render();
          });
        }
      });

      $$('[data-tag]', row).forEach(function (cb) {
        cb.addEventListener('change', function () {
          ADM.dirty = true;
          var t = cb.dataset.tag;
          s.tags = s.tags || [];
          if (cb.checked) { if (s.tags.indexOf(t) < 0) s.tags.push(t); }
          else s.tags = s.tags.filter(function (x) { return x !== t; });
          ADM.validate();
          render();
        });
      });

      /* 图标：打开 favicon 地址 / 上传自定义图标 */
      var fav = $('[data-act="favicon"]', row);
      if (fav) fav.addEventListener('click', function () {
        var u = String(s.url || '');
        if (!/^https?:/i.test(u)) { ADM.toast('这个站还没有网址', 'bad'); return; }
        var base;
        try { base = new URL(u).origin; } catch (e) { base = u; }
        window.open(base + '/favicon.ico', '_blank', 'noopener');
        ADM.toast('新标签页打开后右键「图片另存为」，再点「上传图标」');
      });

      var up = $('[data-act="upload"]', row);
      if (up) up.addEventListener('change', async function () {
        var f = up.files && up.files[0];
        if (!f) return;
        if (!ADM.dir) { ADM.toast('先打开项目文件夹', 'bad'); return; }
        if (!window.SiteIcons) { ADM.toast('图标处理脚本没加载', 'bad'); return; }
        try {
          var bytes = await window.SiteIcons.toPng(f, 64);
          await ADM.writeFile('src/site-icons-custom/' + s.id + '.png', bytes);
          ADM.fileIndex = ADM.fileIndex || {};
          ADM.fileIndex['src/site-icons-custom/' + s.id + '.png'] = true;
          render();
          ADM.toast('图标已存到 src/site-icons-custom/' + s.id + '.png，重新生成后生效');
        } catch (e) {
          ADM.toast('这个图片打不开：' + (e && e.message ? e.message : e), 'bad');
        }
      });
    });
  }

  function byId(id) {
    return sites().filter(function (s) { return s.id === id; })[0] || null;
  }

  function iconState(id) {
    var f = (ADM.fileIndex || {});
    if (f['src/site-icons-custom/' + id + '.png']) return '已用自定义图标';
    if (f['src/site-icons/' + id + '.png']) return '已用抓取的图标';
    if (f['src/site-icons-raw/' + id + '.png'] || f['src/site-icons-raw/' + id + '.ico']) return '有原图，重新生成后会处理';
    return '还没有图标，显示首字方块';
  }

  function moveSite(s, dir) {
    var list = sites().filter(function (x) { return x.cat === s.cat; })
      .sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var i = list.findIndex(function (x) { return x.id === s.id; });
    var j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) { ADM.toast('已经到头了'); return; }
    ADM.snapshot('调整站点顺序');
    var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    list.forEach(function (x, k) { x.order = (k + 1) * 10; });
    render();
  }

  function addSite() {
    var cat = st.cat || (cats()[0] && cats()[0].id) || 'platform';
    var n = 1, id;
    do { id = 'site' + n++; } while (byId(id));
    ADM.snapshot('新增站点');
    var maxOrder = sites().filter(function (x) { return x.cat === cat; })
      .reduce(function (m, x) { return Math.max(m, x.order || 0); }, 0);
    var catSubs0 = subNames((cats().filter(function (c) { return c.id === cat; })[0] || {}).subs);
    var today = new Date();
    var todayStr = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
    var s = {
      id: id, cat: cat, name: '新站点', url: 'https://', desc: '',
      tags: ['external'], icon: '', order: maxOrder + 10, home: false,
      lang: 'zh', verified: '', owner_pick: false,
      pin: false, pinPromo: false,
      /* 收录日期：首页「本周新增 N 个站」靠它算，新增站点默认填今天 */
      added: todayStr,
      sub: catSubs0[0] || ''
    };
    sites().push(s);
    st.open = id;
    st.q = '';
    st.page = 1;
    render();
    ADM.toast('加了一条，把名字和网址填上');
  }

  ADM.onTab('sites', render);
  ADM.sitesPane = { render: render, setCat: function (c) { st.cat = c; st.page = 1; } };
})(window);
