/* 文章页签：标题 + 正文 + 分类三样就能发，其余收进「更多设置」
   改过一版：原来 8 个字段平铺，摘要要手摘、标签要手打还要记字典、题图要手填路径；
   而且中文标题会被剥成 20261102-post.md，写第二篇就撞名。这一版把这些都自动了。
   2026-11-05（MUSE 执行文件第 5 节）：加了「顺序」字段 + 上移/下移、5 套文章模板、
   图片上传（自动存 content/blog/images/，按日期+序号命名）。 */
(function (global) {
  'use strict';
  var ADM = global.ADM;
  var $ = ADM.$, $$ = ADM.$$, esc = ADM.esc;

  var st = {
    file: '',            // 正在编辑的已有文件（空 = 新建）
    title: '', date: ADM.today(), cat: 'guide',
    tags: [], summary: '', cover: '', draft: false, body: '',
    order: ''            // 顺序号（留空 = 按日期排）
  };
  var existing = [];     // content/blog/*.md
  var meta = {};         // name -> { order: number|null, date: string }
  var images = [];       // content/blog/images/*

  /* 2026-11-05：文章目录从 posts/ 挪到 content/blog/（MUSE 执行文件第 5.5 节） */
  async function blogDir(create) {
    var cdir = await ADM.dir.getDirectoryHandle('content', { create: !!create });
    return cdir.getDirectoryHandle('blog', { create: !!create });
  }

  function cats() { return (ADM.data.config.postCategories || []); }
  function tagDict() { return (ADM.data.config.postTags || {}); }

  /* ---------- 读目录 ---------- */
  async function loadList() {
    existing = []; meta = {}; images = [];
    if (!ADM.dir) return;
    try {
      var pdir = await blogDir();
      for await (var entry of pdir.values()) {
        if (entry.kind === 'file' && /\.md$/.test(entry.name)) {
          if (entry.name.charAt(0) === '_' || /模板/.test(entry.name)) continue;
          existing.push(entry.name);
          /* 顺序号要读文件才知道，顺手把日期也读了（列表按顺序号 → 日期排） */
          try {
            var f = await entry.getFile();
            var m = parseMd(await f.text()).meta;
            meta[entry.name] = {
              order: (m.order == null || m.order === '') ? null : Number(m.order),
              date: m.date || ''
            };
          } catch (e) { meta[entry.name] = { order: null, date: '' }; }
        }
      }
      existing.sort(function (a, b) {
        var ma = meta[a] || {}, mb = meta[b] || {};
        var oa = ma.order, ob = mb.order;
        if (oa != null && ob != null) { if (oa !== ob) return oa - ob; }
        else if (oa != null) return -1;
        else if (ob != null) return 1;
        return String(mb.date || '').localeCompare(String(ma.date || '')) || b.localeCompare(a);
      });
    } catch (e) {}
    try {
      var idir = await blogDir().then(function (d) {
        return d.getDirectoryHandle('images');
      });
      for await (var f of idir.values()) {
        if (f.kind === 'file' && /\.(png|jpe?g|gif|webp)$/i.test(f.name)) images.push(f.name);
      }
      images.sort();
    } catch (e) {}
  }

  /* ---------- front matter 解析（只认后台自己写的键，够用） ---------- */
  var KEY = {
    '标题': 'title', 'title': 'title', '日期': 'date', 'date': 'date',
    '摘要': 'summary', 'summary': 'summary', '题图': 'cover', 'cover': 'cover',
    '分类': 'category', 'category': 'category', '标签': 'tags', 'tags': 'tags',
    '草稿': 'draft', 'draft': 'draft',
    '顺序': 'order', 'order': 'order'
  };
  function parseMd(raw) {
    var m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
    if (!m) return { meta: {}, body: raw };
    var meta = {};
    m[1].split(/\r?\n/).forEach(function (line) {
      var i = line.indexOf(':');
      if (i < 0) i = line.indexOf('：');
      if (i < 0) return;
      var k = line.slice(0, i).trim();
      var v = line.slice(i + 1).trim();
      if (KEY[k]) meta[KEY[k]] = v;
    });
    return { meta: meta, body: m[2] };
  }

  /* ---------- 摘要自动取正文首段 ---------- */
  function autoSummary() {
    var t = String(st.body || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^>\s?/gm, '')
      .replace(/[*_`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!t) return '';
    return t.length > 60 ? t.slice(0, 60) + '…' : t;
  }

  /* ---------- 文件名：中文标题也能用，重名自动加序号 ---------- */
  function makeName() {
    var d = String(st.date || ADM.today()).replace(/-/g, '');
    var tail = String(st.title || '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
    if (!tail) tail = 'post';
    var base = d + '-' + tail, name = base, i = 2;
    while (existing.indexOf(name + '.md') > -1) { name = base + '-' + i; i++; }
    return name;
  }
  function currentName() {
    return st.file ? st.file.replace(/\.md$/, '') : makeName();
  }

  function buildMd() {
    var lines = ['---'];
    lines.push('标题: ' + (st.title.trim() || '未命名'));
    lines.push('日期: ' + (st.date || ADM.today()));
    lines.push('分类: ' + (st.cat || 'guide'));
    if (String(st.order).trim() !== '') lines.push('顺序: ' + String(st.order).trim());
    if (st.tags.length) lines.push('标签: ' + st.tags.join('，'));
    lines.push('摘要: ' + (st.summary.trim() || autoSummary()));
    if (st.cover.trim()) lines.push('题图: ' + st.cover.trim());
    lines.push('草稿: ' + (st.draft ? 'true' : 'false'));
    lines.push('---', '');
    lines.push(st.body || '');
    return lines.join('\n').replace(/\n{3,}$/, '\n');
  }

  /* ---------- 5 套文章模板（MUSE 执行文件 5.3） ---------- */
  var TEMPLATES = [
    { id: 'tutorial', name: '新手教程', body: [
      '## 这篇讲什么',
      '（一句话说清楚：给谁看、解决什么问题）',
      '',
      '## 开始前先准备',
      '- ',
      '- ',
      '',
      '## 第一步：',
      '1. ',
      '2. ',
      '',
      '## 第二步：',
      '1. ',
      '2. ',
      '',
      '## 常见报错',
      '- **现象**：',
      '  **怎么办**：',
      '',
      '## 相关工具',
      '- ',
      '',
      '## 相关分类',
      '- '
    ].join('\n') },
    { id: 'compare', name: '选购对照', body: [
      '## 这篇讲什么',
      '（一句话说清楚：预算 / 人群 / 场景）',
      '',
      '## 先看这三个参数',
      '1. ',
      '2. ',
      '3. ',
      '',
      '## 档位对照',
      '| 预算 | 能买到什么 | 适合谁 |',
      '| --- | --- | --- |',
      '|  |  |  |',
      '',
      '## 具体型号',
      '- ',
      '  - 优点：',
      '  - 缺点：',
      '',
      '## 避坑',
      '- ',
      '',
      '## 相关工具',
      '- ',
      '',
      '## 相关分类',
      '- '
    ].join('\n') },
    { id: 'pitfall', name: '避坑清单', body: [
      '## 这篇讲什么',
      '（一句话说清楚：买什么、容易踩什么坑）',
      '',
      '## 坑一：',
      '**现象**：',
      '**怎么办**：',
      '',
      '## 坑二：',
      '**现象**：',
      '**怎么办**：',
      '',
      '## 下单前对一遍',
      '- [ ] ',
      '- [ ] ',
      '',
      '## 相关工具',
      '- '
    ].join('\n') },
    { id: 'news', name: '新机新闻', body: [
      '## 一句话结论',
      '（这台机器最大的变化是什么）',
      '',
      '## 主要规格',
      '- ',
      '- ',
      '',
      '## 和上一代比',
      '- 变了：',
      '- 没变：',
      '',
      '## 值不值得买',
      '- 适合：',
      '- 不适合：',
      '',
      '## 相关工具',
      '- '
    ].join('\n') },
    { id: 'collection', name: '收藏清单', body: [
      '## 这篇讲什么',
      '（一句话说清楚：收什么、怎么收）',
      '',
      '## 先分三类',
      '- **必收**：',
      '- **看情况**：',
      '- **别收**：',
      '',
      '## 具体清单',
      '| 名称 | 说明 | 备注 |',
      '| --- | --- | --- |',
      '|  |  |  |',
      '',
      '## 相关工具',
      '- '
    ].join('\n') }
  ];

  /* ---------- 渲染 ---------- */
  function render() {
    var box = $('#postPane');
    if (!box) return;
    var dict = Object.keys(tagDict());

    box.innerHTML =
      '<div class="adm-field"><span>标题</span>' +
        '<input class="inp" id="pTitle" value="' + esc(st.title) + '" placeholder="一篇讲一件事，20 字以内最好读"></div>' +

      '<div class="adm-field"><span>分类</span><div class="pcat" id="pCat">' +
        cats().map(function (c) {
          return '<button type="button" data-cat="' + esc(c.id) + '" aria-pressed="' +
            (st.cat === c.id ? 'true' : 'false') + '">' + esc(c.name) + '</button>';
        }).join('') + '</div></div>' +

      '<div class="adm-field"><span>正文（Markdown，空一行就是新段落；图片写 ![](images/xxx.png)）</span>' +
        '<textarea class="inp" id="pBody" rows="12" placeholder="直接写就行。## 是标题，- 是列表，> 是引用。">' + esc(st.body) + '</textarea></div>' +
      '<div class="md-preview" id="pPreviewBox" hidden></div>' +

      '<div class="adm-field"><span>套个模板（会把正文替换成模板，写之前先想好）</span>' +
        '<div class="pcat" id="pTpl">' +
          TEMPLATES.map(function (t) {
            return '<button type="button" data-tpl="' + esc(t.id) + '">' + esc(t.name) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="adm-acts adm-acts--tight">' +
          '<button type="button" class="px-btn px-frame" id="pUpload">上传图片（存 content/blog/images/）</button>' +
          '<button type="button" class="px-btn px-frame" id="pLink">插入链接</button>' +
          '<button type="button" class="px-btn px-frame" id="pPreview">预览</button>' +
        '</div>' +
      '</div>' +

      '<p class="adm-muted" id="pSumNote">摘要会自动取正文开头：' + esc(autoSummary() || '（正文还空着）') + '</p>' +

      '<details class="fold">' +
        '<summary>更多设置（不填也能发）</summary>' +
        '<div class="adm-grid3">' +
          '<label class="adm-field"><span>日期</span>' +
            '<input class="inp mono" id="pDate" type="date" value="' + esc(st.date) + '"></label>' +
          '<label class="adm-field"><span>顺序号（填了按顺序排，留空按日期排）</span>' +
            '<input class="inp mono" id="pOrder" value="' + esc(st.order) + '" placeholder="留空 = 按日期"></label>' +
          '<label class="adm-field"><span>摘要（留空就自动取开头）</span>' +
            '<input class="inp" id="pSummary" value="' + esc(st.summary) + '" maxlength="80" placeholder="' + esc(autoSummary()) + '"></label>' +
          '<label class="adm-field"><span>题图（可空）</span>' +
            '<select class="inp" id="pCover"><option value="">不用题图</option>' +
              images.map(function (n) {
                return '<option value="images/' + esc(n) + '"' +
                  (st.cover === 'images/' + n ? ' selected' : '') + '>' + esc(n) + '</option>';
              }).join('') +
              (st.cover && images.indexOf(st.cover.replace(/^images\//, '')) < 0
                ? '<option value="' + esc(st.cover) + '" selected>' + esc(st.cover) + '（手填）</option>' : '') +
            '</select></label>' +
        '</div>' +
        '<div class="adm-field"><span>标签（点一下选中，只能从字典里挑）</span>' +
          '<div class="tagpick" id="pTagPick">' +
            dict.map(function (n) {
              return '<button type="button" data-tag="' + esc(n) + '" aria-pressed="' +
                (st.tags.indexOf(n) > -1 ? 'true' : 'false') + '">' + esc(n) + '</button>';
            }).join('') + '</div></div>' +
      '</details>' +

      '<div class="adm-acts">' +
        '<button type="button" class="px-btn px-frame px-btn--primary" id="pSave">' +
          (st.file ? '保存修改' : '保存到 content/blog/') + '</button>' +
        '<button type="button" class="px-btn px-frame" id="pDraftSave">存成草稿</button>' +
        '<button type="button" class="px-btn px-frame" id="pCopy">复制全文</button>' +
        '<button type="button" class="px-btn px-frame" id="pNew">清空重写</button>' +
      '</div>' +
      '<p class="adm-hint" id="pName">文件名：<code>' + esc(currentName()) + '.md</code>' +
        (st.file ? '（正在改已有文章）' : '（中文标题会变成 post，重名自动加序号，不影响显示）') + '</p>' +

      '<details class="fold"><summary>看看生成出来的文件</summary>' +
        '<div class="md-out"><pre class="md-out__pre" id="pPre">' + esc(buildMd()) + '</pre></div></details>' +

      '<h3 class="adm-sub">已有文章（' + existing.length + '）　<span class="adm-muted">顺序号越小越靠前；↑↓ 调换顺序</span></h3>' +
      '<div class="doclist doclist--rows" id="pList">' + (existing.map(function (n, i) {
        var m = meta[n] || {};
        var ord = (m.order == null ? '' : ' <span class="doclist__ord">#' + m.order + '</span>');
        return '<div class="doclist__row">' +
          '<button type="button" data-file="' + esc(n) + '"' +
            (st.file === n ? ' aria-current="true"' : '') + '>' +
            esc(n.replace(/\.md$/, '')) + ord + '</button>' +
          '<span class="doclist__acts">' +
            '<button type="button" data-mv="up" data-mv-file="' + esc(n) + '"' + (i === 0 ? ' disabled' : '') + ' title="上移">↑</button>' +
            '<button type="button" data-mv="down" data-mv-file="' + esc(n) + '"' + (i === existing.length - 1 ? ' disabled' : '') + ' title="下移">↓</button>' +
          '</span>' +
        '</div>';
      }).join('') || '<p class="adm-muted">打开项目文件夹后，这里会列出 content/blog/ 里的文章，点一下就能改。</p>') + '</div>';

    bind();
  }

  function sync() {
    st.title = $('#pTitle').value;
    st.body = $('#pBody').value;
    var note = $('#pSumNote');
    if (note) note.textContent = '摘要会自动取正文开头：' + (autoSummary() || '（正文还空着）');
    var pre = $('#pPre');
    if (pre) pre.textContent = buildMd();
    var nm = $('#pName');
    if (nm) nm.innerHTML = '文件名：<code>' + esc(currentName()) + '.md</code>' +
      (st.file ? '（正在改已有文章）' : '（中文标题会变成 post，重名自动加序号，不影响显示）');
    var sm = $('#pSummary');
    if (sm && !sm.value) sm.placeholder = autoSummary();
  }

  function bind() {
    var box = $('#postPane');

    $$('#pTitle,#pBody', box).forEach(function (n) { n.addEventListener('input', sync); });
    $('#pDate').addEventListener('change', function () { st.date = this.value; sync(); });
    $('#pOrder').addEventListener('input', function () { st.order = this.value; sync(); });
    $('#pSummary').addEventListener('input', function () { st.summary = this.value; sync(); });
    $('#pCover').addEventListener('change', function () { st.cover = this.value; sync(); });

    $$('#pCat button', box).forEach(function (b) {
      b.addEventListener('click', function () {
        st.cat = b.dataset.cat;
        $$('#pCat button', box).forEach(function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        sync();
      });
    });

    $$('#pTpl button', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var t = TEMPLATES.filter(function (x) { return x.id === b.dataset.tpl; })[0];
        if (!t) return;
        if (st.body.trim() && !confirm('正文会被模板替换掉，确定？')) return;
        st.body = t.body;
        sync();
        render();
        ADM.toast('已套用「' + t.name + '」模板，把括号里的内容换成你的');
      });
    });

    $$('#pTagPick button', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.dataset.tag;
        var i = st.tags.indexOf(t);
        if (i > -1) st.tags.splice(i, 1); else st.tags.push(t);
        b.setAttribute('aria-pressed', i > -1 ? 'false' : 'true');
        sync();
      });
    });

    $$('#pList button[data-file]', box).forEach(function (b) {
      b.addEventListener('click', function () { openFile(b.dataset.file); });
    });

    $$('#pList button[data-mv]', box).forEach(function (b) {
      b.addEventListener('click', function () { move(b.dataset.mvFile, b.dataset.mv); });
    });

    $('#pUpload').addEventListener('click', uploadImage);
    $('#pLink').addEventListener('click', insertLink);
    $('#pPreview').addEventListener('click', togglePreview);

    $('#pCopy').addEventListener('click', async function () {
      var text = buildMd();
      try {
        await navigator.clipboard.writeText(text);
        ADM.toast('已复制。粘到 content/blog/ 里新建一个 .md 文件就行');
      } catch (e) {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        ADM.toast('已复制');
      }
    });

    $('#pSave').addEventListener('click', function () { save(false); });
    $('#pDraftSave').addEventListener('click', function () { save(true); });

    $('#pNew').addEventListener('click', function () {
      if (st.title.trim() || st.body.trim()) {
        if (!confirm('清空当前内容，重新写一篇？')) return;
      }
      st.file = ''; st.title = ''; st.body = ''; st.summary = ''; st.order = '';
      st.cover = ''; st.tags = []; st.draft = false; st.date = ADM.today();
      render();
      $('#pTitle').focus();
    });
  }

  /* ---------- 顺序号 ---------- */
  async function setOrder(name, value) {
    var pdir = await blogDir();
    var fh = await pdir.getFileHandle(name);
    var raw = await (await fh.getFile()).text();
    var lines = raw.split(/\r?\n/);
    var inMeta = false, done = false;
    for (var k = 0; k < lines.length; k++) {
      if (k === 0 && lines[k].trim() === '---') { inMeta = true; continue; }
      if (inMeta && lines[k].trim() === '---') break;
      if (inMeta && /^\s*(顺序|order)\s*[:：]/.test(lines[k])) {
        if (value === '' || value == null) lines.splice(k, 1);
        else lines[k] = '顺序: ' + value;
        done = true; break;
      }
    }
    if (!done && value !== '' && value != null) {
      for (var k2 = 1; k2 < lines.length; k2++) {
        if (lines[k2].trim() === '---') { lines.splice(k2, 0, '顺序: ' + value); break; }
      }
    }
    var w = await fh.createWritable();
    await w.write(lines.join('\n'));
    await w.close();
  }

  async function move(name, dir) {
    if (!ADM.dir) { ADM.toast('先打开项目文件夹', 'bad'); return; }
    var i = existing.indexOf(name);
    var j = dir === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= existing.length) return;
    var a = existing[i], b = existing[j];
    var oa = (meta[a] && meta[a].order != null) ? meta[a].order : null;
    var ob = (meta[b] && meta[b].order != null) ? meta[b].order : null;
    if (oa == null && ob == null) {
      /* 两个都没顺序号：按当前位置补一个，这样以后能继续调 */
      await setOrder(a, i + 1);
      await setOrder(b, j + 1);
    } else {
      await setOrder(a, ob == null ? (i + 1) : ob);
      await setOrder(b, oa == null ? (j + 1) : oa);
    }
    await loadList();
    render();
    ADM.toast('顺序已调，生成后生效');
  }

  /* ---------- 插入链接（第二轮第 17 条） ---------- */
  function insertLink() {
    var ta = $('#pBody');
    if (!ta) return;
    var label = prompt('链接上显示的文字（留空就用网址本身）', '');
    if (label === null) return;
    var url = prompt('网址（http:// 或 https:// 开头）', 'https://');
    if (url === null || !url.trim()) return;
    url = url.trim();
    if (!/^https?:\/\//i.test(url)) { ADM.toast('网址要以 http:// 或 https:// 开头', 'bad'); return; }
    var md = '[' + (label.trim() || url) + '](' + url + ')';
    var a = ta.selectionStart || 0, b = ta.selectionEnd || 0;
    st.body = st.body.slice(0, a) + md + st.body.slice(b);
    sync();
    render();
    var pos = a + md.length;
    requestAnimationFrame(function () {
      var t2 = $('#pBody');
      if (t2) { t2.focus(); t2.setSelectionRange(pos, pos); }
    });
  }

  /* ---------- 预览（第二轮第 17 条）：把正文渲染出来看一眼 ---------- */
  function togglePreview() {
    var box = $('#pPreviewBox');
    if (!box) return;
    if (!box.hidden) { box.hidden = true; $('#pPreview').textContent = '预览'; return; }
    var html = '';
    try {
      if (window.MD && window.MD.toHtml) html = window.MD.toHtml(st.body || '');
    } catch (e) {
      html = '<p>预览生成失败：' + esc(String(e && e.message || e)) + '</p>';
    }
    box.innerHTML = html || '<p class="adm-muted">正文还空着。</p>';
    box.hidden = false;
    $('#pPreview').textContent = '收起预览';
    box.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- 图片上传（MUSE 执行文件 5.4） ---------- */
  function uploadImage() {
    if (!ADM.dir) { ADM.toast('先打开项目文件夹', 'bad'); return; }
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', async function () {
      var file = input.files && input.files[0];
      if (!file) return;
      var ext = (file.name.split('.').pop() || 'png').toLowerCase();
      if (!/^(png|jpe?g|gif|webp|svg)$/.test(ext)) ext = 'png';
      var stamp = String(st.date || ADM.today()).replace(/-/g, '');
      var name = stamp + '-' + String(images.length + 1).padStart(2, '0') + '.' + ext;
      try {
        var pdir = await blogDir(true);
        var idir = await pdir.getDirectoryHandle('images', { create: true });
        var fh = await idir.getFileHandle(name, { create: true });
        var w = await fh.createWritable();
        await w.write(file);
        await w.close();
        /* 插到光标处；没焦点就追加到末尾 */
        var ta = $('#pBody');
        var md = '![](' + 'images/' + name + ')\n\n> 图：';
        if (ta && document.activeElement === ta) {
          var s = ta.selectionStart || 0, e = ta.selectionEnd || 0;
          st.body = st.body.slice(0, s) + md + st.body.slice(e);
          sync();
          render();
          var pos = s + md.length;
          requestAnimationFrame(function () {
            var t2 = $('#pBody');
            if (t2) { t2.focus(); t2.setSelectionRange(pos, pos); }
          });
        } else {
          st.body = (st.body || '').replace(/\n*$/, '\n\n') + md;
          sync();
          render();
        }
        await loadList();
        render();
        ADM.toast('图片已存到 content/blog/images/' + name + '，在「题图」下拉里能选');
      } catch (err) {
        ADM.toast('上传失败：' + err.message, 'bad');
      }
    });
    input.click();
  }

  async function openFile(name) {
    if (!ADM.dir) return;
    if ((st.title.trim() || st.body.trim()) && st.file !== name) {
      if (!confirm('当前内容还没保存，确定切换？')) return;
    }
    try {
      var pdir = await blogDir();
      var fh = await pdir.getFileHandle(name);
      var f = await fh.getFile();
      var parsed = parseMd(await f.text());
      var m = parsed.meta;
      st.file = name;
      st.title = m.title || '';
      st.date = m.date || ADM.today();
      st.cat = m.category || 'guide';
      st.body = parsed.body.replace(/^\n+/, '');
      st.summary = m.summary || '';
      st.cover = m.cover || '';
      st.order = m.order || '';
      st.draft = /^true$|^1$|^是$/.test(String(m.draft || ''));
      st.tags = String(m.tags || '').split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean);
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      ADM.toast('已经打开「' + name + '」，改完点「保存修改」');
    } catch (e) {
      ADM.toast('读不出来：' + e.message, 'bad');
    }
  }

  async function save(asDraft) {
    if (!ADM.dir) { ADM.toast('先打开项目文件夹', 'bad'); return; }
    if (!st.title.trim()) { ADM.toast('标题还没填', 'bad'); $('#pTitle').focus(); return; }
    if (!st.body.trim()) { ADM.toast('正文还空着', 'bad'); $('#pBody').focus(); return; }

    st.draft = !!asDraft;
    var isNew = !st.file;
    var name = currentName();
    var full = 'content/blog/' + name + '.md';

    if (isNew && existing.indexOf(name + '.md') > -1) {
      if (!confirm('content/blog/' + name + '.md 已经存在，覆盖？')) return;
    }
    try {
      var pdir = await blogDir(true);
      var fh = await pdir.getFileHandle(name + '.md', { create: true });
      var w = await fh.createWritable();
      await w.write(buildMd());
      await w.close();
      st.file = name + '.md';
      await loadList();
      render();
      ADM.toast((asDraft ? '已存成草稿 ' : '已写入 ') + full + '　下一步：打开 生成网站.html 点一次「生成网站」');
    } catch (e) {
      ADM.toast('写入失败：' + e.message, 'bad');
    }
  }

  ADM.onTab('posts', async function () {
    await loadList();
    render();
  });
})(window);
