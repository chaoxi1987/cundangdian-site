/* 分类页签：增删改、拖拽排序、合并、四格编辑、介绍与关联 */
(function (global) {
  'use strict';
  var ADM = global.ADM, V = global.SiteValidate;
  var $ = ADM.$, $$ = ADM.$$, esc = ADM.esc;

  /* 工具清单：和 tools/build.js 的 TOOLS 保持一致（validate.js 会交叉检查 id） */
  /* 2026-11-09：budget / psu / tier 并进 build「装机向导」，后台只列还在的工具 */
  var TOOLS = [
    { id: 'build', name: '装机向导' },
    { id: 'handheld', name: '掌机数据库' },
    { id: 'screen', name: '屏幕分辨率计算' },
    { id: 'pad', name: '手柄测试' },
    { id: 'key', name: '键盘测试' }
  ];
  /* 文章分类从 config.json 读，不写死，改了设置页这里跟着变 */
  function postCats() {
    var arr = (ADM.data.config && ADM.data.config.postCategories) || [];
    return arr.length ? arr : [{ id: 'guide', name: '装机指南' }];
  }

  function cats() { return ADM.data.categories.categories || []; }
  function allSites() { return ADM.data.sites.sites || []; }
  function byOrder(a, b) { return (a.order || 0) - (b.order || 0); }
  function sorted() { return cats().slice().sort(byOrder); }
  function find(id) {
    for (var i = 0; i < cats().length; i++) if (cats()[i].id === id) return cats()[i];
    return null;
  }
  function countOf(id) {
    return allSites().filter(function (s) { return s.cat === id; }).length;
  }
  function normOrder() {
    sorted().forEach(function (c, i) { c.order = (i + 1) * 10; });
  }

  /* 本类已收录的站点（子分组改名 / 合并时要顺着站点走） */
  function sitesOf(catId) {
    return allSites().filter(function (s) { return s.cat === catId; });
  }

  function subName(x) { return typeof x === 'string' ? x : (x && x.name) || ''; }
  function subNames(list) { return (list || []).map(subName); }
  function hasSub(list, name) { return subNames(list).indexOf(name) > -1; }

  /* ---------------- 渲染 ---------------- */
  function render() {
    var box = $('#catLeft');
    if (!box) return;
    var list = sorted();
    if (!ADM.sel.cat && list.length) ADM.sel.cat = list[0].id;
    if (ADM.sel.cat && !find(ADM.sel.cat)) ADM.sel.cat = list.length ? list[0].id : null;

    box.innerHTML = list.map(function (c, i) {
      var n = countOf(c.id);
      var mark = c.homeCard ? '<span class="pill pill--card">卡</span>' : '';
      return '<li class="cat-item' + (c.id === ADM.sel.cat ? ' is-sel' : '') + '" draggable="true" data-id="' + esc(c.id) + '">' +
        '<span class="cat-item__orb orb--' + esc(c.orb || 'teal') + '"></span>' +
        '<span class="cat-item__name">' + esc(c.name) + '</span>' + mark +
        '<span class="cat-item__n ui">' + n + '</span>' +
        '<span class="cat-item__mv">' +
        '<button type="button" class="mini" data-mv="-1" title="上移" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
        '<button type="button" class="mini" data-mv="1" title="下移" ' + (i === list.length - 1 ? 'disabled' : '') + '>↓</button>' +
        '</span></li>';
    }).join('') || '<li class="adm-muted">还没有类目。</li>';

    renderForm();
    bindList();
  }

  function renderForm() {
    var box = $('#catForm');
    var c = ADM.sel.cat ? find(ADM.sel.cat) : null;
    if (!c) { box.innerHTML = '<p class="adm-muted">左边选一个类目，或者新建一个。</p>'; return; }
    box.innerHTML =
      '<div class="adm-grid2">' +
        '<label class="adm-field"><span>中文名（首页卡和分组标题用）</span>' +
          '<input class="inp" id="fName" value="' + esc(c.name) + '" maxlength="10"></label>' +
        '<label class="adm-field"><span>页签名（顶栏那行，一般和中文名写一样）</span>' +
          '<input class="inp" id="fTab" value="' + esc(c.tab || '') + '" maxlength="10"></label>' +
      '</div>' +
      '<div class="adm-grid3">' +
        '<label class="adm-field"><span>id（决定网址，建好别改）</span>' +
          '<div class="inp-row"><input class="inp mono" id="fId" value="' + esc(c.id) + '" readonly>' +
          '<button type="button" class="px-btn" id="fIdUnlock">改</button></div></label>' +
        '<label class="adm-field"><span>图标底座色</span><select class="inp" id="fOrb">' +
          V.ORBS.map(function (o) { return '<option value="' + o + '"' + (c.orb === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') +
          '</select></label>' +
        '<label class="adm-field"><span>图标</span><select class="inp" id="fIcon">' +
          V.ICONS.map(function (o) { return '<option value="' + o + '"' + (c.icon === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') +
          '</select></label>' +
      '</div>' +
      '<div class="adm-grid3">' +
        '<label class="adm-field"><span>分组 id（空格分隔，可对应多个导航组）</span>' +
          '<input class="inp mono" id="fDataCat" value="' + esc(c.dataCat || '') + '" placeholder="hardware os"></label>' +
        '<label class="adm-field adm-field--check"><span>首页</span>' +
          '<label class="ck"><input type="checkbox" id="fHomeCard"' + (c.homeCard ? ' checked' : '') + '> 出首页卡片</label>' +
        '</label>' +
        '<label class="adm-field"><span>排序（保存时按 10/20/30 重排）</span>' +
          '<input class="inp mono" id="fOrder" type="number" step="10" value="' + (c.order || 0) + '"></label>' +
      '</div>' +

      '<h3 class="adm-sub">二级分组（站点列表里的小标题）</h3>' +
      '<p class="adm-hint">一行的顺序就是站点列表里的顺序。改名会把这一组里的站点一起改过去；' +
      '删组前会先把站点挪到相邻的一组，不会丢站。</p>' +
      '<div class="sub-list" id="subList">' + subRowsHtml(c) + '</div>' +
      '<div class="adm-acts adm-acts--tight">' +
        '<button type="button" class="px-btn px-frame" id="fSubAdd">加一个分组</button>' +
      '</div>' +

      leadHtml(c) +

      '<h3 class="adm-sub">分类介绍</h3>' +
      '<label class="adm-field"><span>intro（建议 80–200 字，会显示在分类落地页和 SEO 描述里）' +
        '<b id="fIntroN" class="num-note">' + String(c.intro || '').length + ' 字</b></span>' +
        '<textarea class="inp" id="fIntro" rows="5">' + esc(c.intro || '') + '</textarea></label>' +

      '<div class="adm-grid2">' +
        '<div class="adm-field"><span>相关工具（最多 2 个）</span><div class="ck-grid">' +
          TOOLS.map(function (t) {
            var on = (c.tools || []).indexOf(t.id) > -1;
            return '<label class="ck"><input type="checkbox" data-tool="' + t.id + '"' + (on ? ' checked' : '') + '> ' + esc(t.name) + '</label>';
          }).join('') + '</div></div>' +
        '<div class="adm-field"><span>相关文章分类</span><div class="ck-grid">' +
          postCats().map(function (p) {
            var on = (c.postCats || []).indexOf(p.id) > -1;
            return '<label class="ck"><input type="checkbox" data-postcat="' + p.id + '"' + (on ? ' checked' : '') + '> ' + esc(p.name) + '</label>';
          }).join('') + '</div></div>' +
      '</div>' +

      '<div class="adm-acts">' +
        '<a class="px-btn px-frame" href="../c/' + esc(c.id) + '/" target="_blank">看落地页</a>' +
        '<button type="button" class="px-btn px-frame" id="fMerge">合并到…</button>' +
        '<button type="button" class="px-btn px-frame px-btn--danger" id="fDel">删除这一类</button>' +
      '</div>';

    bindForm(c);
  }

  /* 首页排头：从本类站点里选，最多 4 个。只影响首页这一组的先后，不另画卡片。 */
  function leadHtml(c) {
    if (!Array.isArray(c.homeLead)) c.homeLead = [];
    var mine = sitesOf(c.id).filter(function (s) { return !s.owner_pick; });
    var byId = {};
    mine.forEach(function (s) { byId[s.id] = s; });
    var rows = c.homeLead.map(function (id, i) {
      var s = byId[id];
      var label = s ? s.name : (id + '（站已经不在）');
      var note = (s && !s.home) ? ' <span class="num-note">未上首页</span>' : '';
      return '<div class="sub-row">' +
        '<span class="sub-row__no ui">' + (i + 1) + '</span>' +
        '<span>' + esc(label) + note + '</span>' +
        '<button type="button" class="px-btn px-frame" data-lead-up="' + i + '"' + (i === 0 ? ' disabled' : '') + '>上移</button>' +
        '<button type="button" class="px-btn px-frame" data-lead-down="' + i + '"' + (i === c.homeLead.length - 1 ? ' disabled' : '') + '>下移</button>' +
        '<button type="button" class="px-btn px-frame px-btn--danger" data-lead-del="' + i + '">去掉</button>' +
        '</div>';
    }).join('');
    var opts = mine.filter(function (s) { return c.homeLead.indexOf(s.id) < 0; })
      .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'zh-CN'); })
      .map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
    var full = c.homeLead.length >= 4;
    return '<h3 class="adm-sub">首页排头（最多 4 个）</h3>' +
      '<p class="adm-hint">从本类已有站点里选。选中的排在首页这一组最前面，不另画一排卡片。不满 4 个不留空卡。第三方资源站不能选。没勾「上首页」的站不会出现在首页这一组。</p>' +
      '<div class="sub-list">' + (rows || '<p class="adm-muted">这一类还没设排头。</p>') + '</div>' +
      '<div class="adm-acts adm-acts--tight">' +
        '<select class="inp" id="fLeadPick"' + (full || !opts ? ' disabled' : '') + '>' +
          '<option value="">选一个站</option>' + opts + '</select>' +
        '<button type="button" class="px-btn px-frame" id="fLeadAdd"' + (full ? ' disabled' : '') + '>加入排头</button>' +
      '</div>';
  }

  /* 二级分组列表：一行一个，可改名、上移、下移、删 */
  function subRowsHtml(c) {
    var subs = c.subs || [];
    if (!subs.length) return '<p class="adm-muted">这一类还没分组，站点会平铺在列表里。</p>';
    return subs.map(function (item, i) {
      var k = subName(item);
      var intro = typeof item === 'object' && item ? item.intro || '' : '';
      var n = sitesOf(c.id).filter(function (s) { return s.sub === k; }).length;
      return '<div class="sub-row sub-row--edit">' +
        '<span class="sub-row__no ui">' + (i + 1) + '</span>' +
        '<input class="inp" data-sub-i="' + i + '" value="' + esc(k) + '" maxlength="8" aria-label="第 ' + (i + 1) + ' 组名称">' +
        '<input class="inp" data-sub-intro-i="' + i + '" value="' + esc(intro) + '" maxlength="60" placeholder="一句用途说明（可选）" aria-label="' + esc(k || '第 ' + (i + 1) + ' 组') + '的说明">' +
        '<span class="num-note">' + n + ' 站</span>' +
        '<button type="button" class="px-btn px-frame" data-sub-up="' + i + '"' + (i === 0 ? ' disabled' : '') + '>上移</button>' +
        '<button type="button" class="px-btn px-frame" data-sub-down="' + i + '"' + (i === subs.length - 1 ? ' disabled' : '') + '>下移</button>' +
        '<button type="button" class="px-btn px-frame px-btn--danger" data-sub-del="' + i + '">删</button>' +
      '</div>';
    }).join('');
  }

  /* ---------------- 绑定 ---------------- */
  function bindList() {
    var box = $('#catLeft');
    $$('.cat-item', box).forEach(function (li) {
      li.addEventListener('click', function (e) {
        if (e.target.closest('[data-mv]')) return;
        ADM.sel.cat = li.dataset.id;
        render();
      });
      $$('[data-mv]', li).forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          move(li.dataset.id, Number(b.dataset.mv));
        });
      });
      li.addEventListener('dragstart', function (e) {
        e.dataTransfer.setData('text/plain', li.dataset.id);
        e.dataTransfer.effectAllowed = 'move';
        li.classList.add('is-drag');
      });
      li.addEventListener('dragend', function () { li.classList.remove('is-drag'); });
      li.addEventListener('dragover', function (e) { e.preventDefault(); li.classList.add('is-over'); });
      li.addEventListener('dragleave', function () { li.classList.remove('is-over'); });
      li.addEventListener('drop', function (e) {
        e.preventDefault();
        li.classList.remove('is-over');
        var from = e.dataTransfer.getData('text/plain');
        var to = li.dataset.id;
        if (!from || from === to) return;
        dropBefore(from, to);
      });
    });
  }

  function move(id, dir) {
    var list = sorted();
    var i = list.findIndex(function (c) { return c.id === id; });
    var j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    ADM.snapshot('调整排序');
    var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    list.forEach(function (c, k) { c.order = (k + 1) * 10; });
    render();
  }

  function dropBefore(fromId, toId) {
    var list = sorted();
    var from = list.filter(function (c) { return c.id === fromId; })[0];
    if (!from) return;
    ADM.snapshot('拖拽排序');
    list = list.filter(function (c) { return c.id !== fromId; });
    var idx = list.findIndex(function (c) { return c.id === toId; });
    list.splice(idx < 0 ? list.length : idx, 0, from);
    list.forEach(function (c, k) { c.order = (k + 1) * 10; });
    render();
  }

  function bindForm(c) {
    var mark = function (label) {
      return function () { ADM.snapshot(label); };
    };
    var onInput = function (node, fn) {
      node.addEventListener('input', fn);
      node.addEventListener('change', fn);
    };

    onInput($('#fName'), function () {
      ADM.dirty = true;
      c.name = this.value;
      ADM.refreshDirty();
      ADM.validate();
      updateCatLabels();
    });
    onInput($('#fTab'), function () { ADM.dirty = true; c.tab = this.value; ADM.validate(); });
    onInput($('#fDataCat'), function () { ADM.dirty = true; c.dataCat = this.value.trim(); });
    onInput($('#fOrder'), function () { ADM.dirty = true; c.order = Number(this.value) || 0; });
    onInput($('#fOrb'), function () { ADM.dirty = true; c.orb = this.value; updateCatLabels(); });
    onInput($('#fIcon'), function () { ADM.dirty = true; c.icon = this.value; });
    onInput($('#fHomeCard'), function () { ADM.dirty = true; c.homeCard = this.checked; });
    onInput($('#fIntro'), function () {
      ADM.dirty = true;
      c.intro = this.value;
      $('#fIntroN').textContent = this.value.length + ' 字';
      ADM.validate();
    });

    /* 二级分组：改名 / 上移 / 下移 / 删 / 加。改的是 c.subs，站点跟着走。 */
    if (!Array.isArray(c.subs)) c.subs = [];
    var subForm = $('#catForm');
    $$('[data-sub-i]', subForm).forEach(function (inp) {
      inp.addEventListener('change', function () {
        var i = Number(inp.dataset.subI);
        var old = subName(c.subs[i]);
        var v = inp.value.trim();
        if (v === old) return;
        if (!v) { ADM.toast('分组名不能空着', 'warn'); inp.value = old; return; }
        if (hasSub(c.subs, v)) { ADM.toast('已经有同名分组了', 'warn'); inp.value = old; return; }
        ADM.snapshot('改分组名');
        ADM.dirty = true;
        if (typeof c.subs[i] === 'string') c.subs[i] = v;
        else c.subs[i].name = v;
        sitesOf(c.id).forEach(function (s) { if (s.sub === old) s.sub = v; });
        ADM.validate();
        render();
      });
    });
    $$('[data-sub-intro-i]', subForm).forEach(function (inp) {
      inp.addEventListener('change', function () {
        var i = Number(inp.dataset.subIntroI);
        var value = inp.value.trim();
        var current = c.subs[i];
        var previous = typeof current === 'string' ? '' : (current.intro || '');
        if (value === previous) return;
        ADM.snapshot('改分组说明');
        ADM.dirty = true;
        if (typeof current === 'string') {
          if (!value) return;
          c.subs[i] = { name: current, intro: value };
        } else current.intro = value;
        ADM.validate();
      });
    });
    $$('[data-sub-up]', subForm).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.subUp);
        if (i <= 0) return;
        ADM.snapshot('分组上移');
        ADM.dirty = true;
        var t = c.subs[i - 1]; c.subs[i - 1] = c.subs[i]; c.subs[i] = t;
        ADM.validate();
        render();
      });
    });
    $$('[data-sub-down]', subForm).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.subDown);
        if (i >= c.subs.length - 1) return;
        ADM.snapshot('分组下移');
        ADM.dirty = true;
        var t = c.subs[i + 1]; c.subs[i + 1] = c.subs[i]; c.subs[i] = t;
        ADM.validate();
        render();
      });
    });
    $$('[data-sub-del]', subForm).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.subDel);
        var name = subName(c.subs[i]);
        var n = sitesOf(c.id).filter(function (s) { return s.sub === name; }).length;
        if (n && c.subs.length < 2) {
          ADM.toast('这是唯一的分组，删了站就没地方放了。先加一个新组。', 'warn');
          return;
        }
        var neighbor = c.subs[i - 1] || c.subs[i + 1];
        var to = subName(neighbor);
        if (!confirm('删掉分组「' + name + '」？' + (n ? '里面的 ' + n + ' 个站会挪到「' + to + '」。' : '这一组现在是空的。'))) return;
        ADM.snapshot('删分组');
        ADM.dirty = true;
        sitesOf(c.id).forEach(function (s) { if (s.sub === name) s.sub = to; });
        c.subs.splice(i, 1);
        ADM.validate();
        render();
      });
    });
    var addSub = $('#fSubAdd');
    if (addSub) addSub.addEventListener('click', function () {
      var base = '新分组';
      var name = base;
      var k = 2;
      while (hasSub(c.subs, name)) { name = base + k; k += 1; }
      ADM.snapshot('加分组');
      ADM.dirty = true;
      c.subs.push(name);
      ADM.validate();
      render();
      var box = $$('[data-sub-i]', $('#catForm')).pop();
      if (box) { box.focus(); box.select(); }
    });

    $$('[data-lead-up]', $('#catForm')).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.leadUp);
        if (i <= 0) return;
        ADM.snapshot('排头上移');
        ADM.dirty = true;
        var t = c.homeLead[i - 1]; c.homeLead[i - 1] = c.homeLead[i]; c.homeLead[i] = t;
        ADM.validate();
        render();
      });
    });
    $$('[data-lead-down]', $('#catForm')).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.leadDown);
        if (i >= c.homeLead.length - 1) return;
        ADM.snapshot('排头下移');
        ADM.dirty = true;
        var t = c.homeLead[i + 1]; c.homeLead[i + 1] = c.homeLead[i]; c.homeLead[i] = t;
        ADM.validate();
        render();
      });
    });
    $$('[data-lead-del]', $('#catForm')).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.dataset.leadDel);
        ADM.snapshot('去掉排头');
        ADM.dirty = true;
        c.homeLead.splice(i, 1);
        ADM.validate();
        render();
      });
    });
    var addLead = $('#fLeadAdd');
    if (addLead) addLead.addEventListener('click', function () {
      var pick = $('#fLeadPick');
      var id = pick ? pick.value : '';
      if (!id) { ADM.toast('先选一个站', 'warn'); return; }
      if (c.homeLead.length >= 4) { ADM.toast('排头最多 4 个', 'warn'); return; }
      if (c.homeLead.indexOf(id) > -1) return;
      ADM.snapshot('加入排头');
      ADM.dirty = true;
      c.homeLead.push(id);
      ADM.validate();
      render();
    });

    /* 工具 / 文章分类多选 */
    $$('[data-tool]', $('#catForm')).forEach(function (cb) {
      cb.addEventListener('change', function () {
        ADM.dirty = true;
        c.tools = c.tools || [];
        if (cb.checked) {
          if (c.tools.length >= 2) {
            cb.checked = false;
            ADM.toast('相关工具最多选 2 个', 'warn');
            return;
          }
          c.tools.push(cb.dataset.tool);
        } else {
          c.tools = c.tools.filter(function (x) { return x !== cb.dataset.tool; });
        }
        ADM.validate();
      });
    });
    $$('[data-postcat]', $('#catForm')).forEach(function (cb) {
      cb.addEventListener('change', function () {
        ADM.dirty = true;
        c.postCats = c.postCats || [];
        var id = cb.dataset.postcat;
        if (cb.checked) { if (c.postCats.indexOf(id) < 0) c.postCats.push(id); }
        else c.postCats = c.postCats.filter(function (x) { return x !== id; });
        ADM.validate();
      });
    });

    /* 改 id */
    $('#fIdUnlock').addEventListener('click', function () {
      var inp = $('#fId');
      if (inp.readOnly) {
        inp.readOnly = false;
        inp.focus();
        inp.select();
        this.textContent = '锁定';
        ADM.toast('改 id 会改变 /c/…/ 的网址，保存时会自动加一条跳转');
      } else {
        inp.readOnly = true;
        this.textContent = '改';
      }
    });
    $('#fId').addEventListener('change', function () {
      var old = c.id, v = this.value.trim();
      if (v === old) return;
      if (!/^[a-z0-9-]+$/.test(v)) {
        this.value = old;
        ADM.toast('id 只能用小写字母、数字、连字符', 'bad');
        return;
      }
      if (find(v)) {
        this.value = old;
        ADM.toast('id「' + v + '」已经被占用了', 'bad');
        return;
      }
      ADM.snapshot('改 id：' + old + ' → ' + v);
      ADM.data.config.redirects = ADM.data.config.redirects || {};
      ADM.data.config.redirects['c/' + old + '/'] = 'c/' + v + '/';
      c.id = v;
      allSites().forEach(function (s) { if (s.cat === old) s.cat = v; });
      ADM.sel.cat = v;
      ADM.toast('已改 id，并加了 /c/' + old + '/ → /c/' + v + '/ 的跳转');
      render();
      ADM.validate();
    });

    /* 合并 */
    $('#fMerge').addEventListener('click', function () {
      var others = sorted().filter(function (x) { return x.id !== c.id; });
      if (!others.length) { ADM.toast('只有这一个类目，没得合并'); return; }
      openDialog('把「' + c.name + '」合并到', others.map(function (x) {
        return '<option value="' + esc(x.id) + '">' + esc(x.name) + '（' + countOf(x.id) + ' 个站点）</option>';
      }).join(''), '合并后「' + c.name + '」会被删掉，站点接到目标类目末尾，并加一条跳转。', function (targetId) {
        var target = find(targetId);
        if (!target) return;
        ADM.snapshot('合并类目：' + c.name + ' → ' + target.name);
        var mv = allSites().filter(function (s) { return s.cat === c.id; });
        var maxOrder = allSites().filter(function (s) { return s.cat === targetId; })
          .reduce(function (m, s) { return Math.max(m, s.order || 0); }, 0);
        mv.forEach(function (s, i) { s.cat = targetId; s.order = maxOrder + (i + 1) * 10; });
        ADM.data.config.redirects = ADM.data.config.redirects || {};
        ADM.data.config.redirects['c/' + c.id + '/'] = 'c/' + targetId + '/';
        ADM.data.categories.categories = cats().filter(function (x) { return x.id !== c.id; });
        ADM.sel.cat = targetId;
        ADM.toast('已合并，' + mv.length + ' 个站点移到「' + target.name + '」');
        render();
      });
    });

    /* 删除 */
    $('#fDel').addEventListener('click', function () {
      var n = countOf(c.id);
      var others = sorted().filter(function (x) { return x.id !== c.id; });
      if (!n) {
        if (!confirm('删除空类目「' + c.name + '」？')) return;
        ADM.snapshot('删除类目：' + c.name);
        ADM.data.categories.categories = cats().filter(function (x) { return x.id !== c.id; });
        ADM.sel.cat = null;
        render();
        return;
      }
      if (!others.length) { ADM.toast('这类目下面还有 ' + n + ' 个站点，至少要留一个别的类目能接收', 'bad'); return; }
      openDialog('「' + c.name + '」下面还有 ' + n + ' 个站点', others.map(function (x) {
        return '<option value="' + esc(x.id) + '">移到「' + esc(x.name) + '」</option>';
      }).join('') + '<option value="__del__">站点一起删掉</option>',
        '选「一起删掉」的话，' + n + ' 个站点会从 sites.json 里消失（备份里还在）。',
        function (targetId) {
          ADM.snapshot('删除类目：' + c.name);
          if (targetId === '__del__') {
            ADM.data.sites.sites = allSites().filter(function (s) { return s.cat !== c.id; });
          } else {
            var maxOrder = allSites().filter(function (s) { return s.cat === targetId; })
              .reduce(function (m, s) { return Math.max(m, s.order || 0); }, 0);
            allSites().filter(function (s) { return s.cat === c.id; }).forEach(function (s, i) {
              s.cat = targetId; s.order = maxOrder + (i + 1) * 10;
            });
          }
          ADM.data.config.redirects = ADM.data.config.redirects || {};
          if (targetId !== '__del__') ADM.data.config.redirects['c/' + c.id + '/'] = 'c/' + targetId + '/';
          ADM.data.categories.categories = cats().filter(function (x) { return x.id !== c.id; });
          ADM.sel.cat = null;
          ADM.toast('已删除「' + c.name + '」');
          render();
        });
    });
  }

  function updateCatLabels() {
    var c = find(ADM.sel.cat);
    if (!c) return;
    var li = $('.cat-item[data-id="' + c.id + '"]');
    if (!li) return;
    var nameEl = $('.cat-item__name', li);
    if (nameEl) {
      var mark = c.homeCard ? '<span class="pill pill--card">卡</span>' : '';
      nameEl.innerHTML = esc(c.name) + mark;
    }
    var orb = $('.cat-item__orb', li);
    if (orb) orb.className = 'cat-item__orb orb--' + (c.orb || 'teal');
  }

  /* ---------------- 通用对话框 ---------------- */
  function openDialog(title, optionsHtml, note, cb) {
    var dlg = $('#admDialog');
    $('#dlgTitle').textContent = title;
    $('#dlgNote').textContent = note || '';
    $('#dlgSel').innerHTML = optionsHtml;
    dlg.showModal();
    var ok = $('#dlgOk'), cancel = $('#dlgCancel');
    function done() {
      var v = $('#dlgSel').value;
      dlg.close();
      ok.removeEventListener('click', onOk);
      cancel.removeEventListener('click', onCancel);
      if (cb) cb(v);
    }
    function onOk() { done(); }
    function onCancel() { dlg.close(); ok.removeEventListener('click', onOk); cancel.removeEventListener('click', onCancel); }
    ok.addEventListener('click', onOk);
    cancel.addEventListener('click', onCancel);
  }

  /* ---------------- 新建 ---------------- */
  function addCat() {
    var n = 1, id;
    do { id = 'cat' + n++; } while (find(id));
    ADM.snapshot('新建类目');
    var maxOrder = cats().reduce(function (m, c) { return Math.max(m, c.order || 0); }, 0);
    var c = {
      id: id, name: '新类目', tab: '新类目', orb: 'teal', icon: 'doc',
      order: maxOrder + 10, homeCard: false, page: '',
      intro: '', tools: [], postCats: [], dataCat: id
    };
    cats().push(c);
    ADM.sel.cat = id;
    render();
    ADM.toast('新建了「新类目」，改个名字吧');
  }

  ADM.onTab('cats', render);
  ADM.cats = { add: addCat, render: render, sorted: sorted, countOf: countOf };
  document.addEventListener('DOMContentLoaded', function () {
    var b = $('#addCatBtn');
    if (b) b.addEventListener('click', addCat);
  });
  global.ADMCats = { TOOLS: TOOLS, postCats: postCats };
})(window);
