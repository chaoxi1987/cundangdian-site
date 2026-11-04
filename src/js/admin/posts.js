/* 文章页签：标题 + 正文 + 分类三样就能发，其余收进「更多设置」
   改过一版：原来 8 个字段平铺，摘要要手摘、标签要手打还要记字典、题图要手填路径；
   而且中文标题会被剥成 20261102-post.md，写第二篇就撞名。这一版把这些都自动了。 */
(function (global) {
  'use strict';
  var ADM = global.ADM;
  var $ = ADM.$, $$ = ADM.$$, esc = ADM.esc;

  var st = {
    file: '',            // 正在编辑的已有文件（空 = 新建）
    title: '', date: ADM.today(), cat: 'guide',
    tags: [], summary: '', cover: '', draft: false, body: ''
  };
  var existing = [];     // posts/*.md
  var images = [];       // posts/images/*

  function cats() { return (ADM.data.config.postCategories || []); }
  function tagDict() { return (ADM.data.config.postTags || {}); }

  /* ---------- 读目录 ---------- */
  async function loadList() {
    existing = []; images = [];
    if (!ADM.dir) return;
    try {
      var pdir = await ADM.dir.getDirectoryHandle('posts');
      for await (var entry of pdir.values()) {
        if (entry.kind === 'file' && /\.md$/.test(entry.name)) {
          if (entry.name.charAt(0) === '_' || /模板/.test(entry.name)) continue;
          existing.push(entry.name);
        }
      }
      existing.sort().reverse();
    } catch (e) {}
    try {
      var idir = await ADM.dir.getDirectoryHandle('posts').then(function (d) {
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
    '草稿': 'draft', 'draft': 'draft'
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
    if (st.tags.length) lines.push('标签: ' + st.tags.join('，'));
    lines.push('摘要: ' + (st.summary.trim() || autoSummary()));
    if (st.cover.trim()) lines.push('题图: ' + st.cover.trim());
    lines.push('草稿: ' + (st.draft ? 'true' : 'false'));
    lines.push('---', '');
    lines.push(st.body || '');
    return lines.join('\n').replace(/\n{3,}$/, '\n');
  }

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

      '<p class="adm-muted" id="pSumNote">摘要会自动取正文开头：' + esc(autoSummary() || '（正文还空着）') + '</p>' +

      '<details class="fold">' +
        '<summary>更多设置（不填也能发）</summary>' +
        '<div class="adm-grid3">' +
          '<label class="adm-field"><span>日期</span>' +
            '<input class="inp mono" id="pDate" type="date" value="' + esc(st.date) + '"></label>' +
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
          (st.file ? '保存修改' : '保存到 posts/') + '</button>' +
        '<button type="button" class="px-btn px-frame" id="pDraftSave">存成草稿</button>' +
        '<button type="button" class="px-btn px-frame" id="pCopy">复制全文</button>' +
        '<button type="button" class="px-btn px-frame" id="pNew">清空重写</button>' +
      '</div>' +
      '<p class="adm-hint" id="pName">文件名：<code>' + esc(currentName()) + '.md</code>' +
        (st.file ? '（正在改已有文章）' : '（中文标题会变成 post，重名自动加序号，不影响显示）') + '</p>' +

      '<details class="fold"><summary>看看生成出来的文件</summary>' +
        '<div class="md-out"><pre class="md-out__pre" id="pPre">' + esc(buildMd()) + '</pre></div></details>' +

      '<h3 class="adm-sub">已有文章（' + existing.length + '）</h3>' +
      '<div class="doclist" id="pList">' + (existing.map(function (n) {
        return '<button type="button" data-file="' + esc(n) + '"' +
          (st.file === n ? ' aria-current="true"' : '') + '>' + esc(n.replace(/\.md$/, '')) + '</button>';
      }).join('') || '<p class="adm-muted">打开项目文件夹后，这里会列出 posts/ 里的文章，点一下就能改。</p>') + '</div>';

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

    $$('#pTagPick button', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.dataset.tag;
        var i = st.tags.indexOf(t);
        if (i > -1) st.tags.splice(i, 1); else st.tags.push(t);
        b.setAttribute('aria-pressed', i > -1 ? 'false' : 'true');
        sync();
      });
    });

    $$('#pList button', box).forEach(function (b) {
      b.addEventListener('click', function () { openFile(b.dataset.file); });
    });

    $('#pCopy').addEventListener('click', async function () {
      var text = buildMd();
      try {
        await navigator.clipboard.writeText(text);
        ADM.toast('已复制。粘到 posts/ 里新建一个 .md 文件就行');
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
      st.file = ''; st.title = ''; st.body = ''; st.summary = '';
      st.cover = ''; st.tags = []; st.draft = false; st.date = ADM.today();
      render();
      $('#pTitle').focus();
    });
  }

  async function openFile(name) {
    if (!ADM.dir) return;
    if ((st.title.trim() || st.body.trim()) && st.file !== name) {
      if (!confirm('当前内容还没保存，确定切换？')) return;
    }
    try {
      var pdir = await ADM.dir.getDirectoryHandle('posts');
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
    var full = 'posts/' + name + '.md';

    if (isNew && existing.indexOf(name + '.md') > -1) {
      if (!confirm('posts/' + name + '.md 已经存在，覆盖？')) return;
    }
    try {
      var pdir = await ADM.dir.getDirectoryHandle('posts', { create: true });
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
