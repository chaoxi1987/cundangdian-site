/* 页面页签：内置的 5 个页面能改；新建的页面存 pages/custom/<slug>.md
   生成器 tools/build.js 会在 pages/custom/ 下扫 [a-z0-9-].md 自动生成页面，
   并把链接放进页脚（FOOT_EXTRA）。改完点一次「生成网站」才会出现在站上。 */
(function (global) {
  'use strict';
  var ADM = global.ADM;
  var $ = ADM.$, $$ = ADM.$$, esc = ADM.esc;

  /* 内置页：slug 由 tools/build.js 的 PAGES 决定，改文件名不会改 URL */
  var BUILTIN = [
    { slug: 'about', file: 'about.md', title: '关于本站' },
    { slug: 'disclaimer', file: 'disclaimer.md', title: '免责声明' },
    { slug: 'privacy', file: 'privacy.md', title: '隐私说明' },
    { slug: 'rules', file: 'rules.md', title: '收录规则' },
    { slug: 'changelog', file: 'changelog.md', title: '更新日志' }
  ];

  var st = {
    file: '',      // 正在编辑的文件（相对 pages/），空 = 新建
    slug: '',      // 自定义页的 slug
    title: '', summary: '', body: ''
  };
  var builtinFiles = [];   // pages/*.md
  var customFiles = [];    // pages/custom/*.md

  function parseMd(raw) {
    var m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
    if (!m) return { meta: {}, body: raw };
    var meta = {};
    var KEY = {
      '标题': 'title', 'title': 'title',
      '摘要': 'summary', 'summary': 'summary',
      'slug': 'slug'
    };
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

  function slugFromTitle(t) {
    var s = String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return s || 'page';
  }

  /* ---------- 读目录 ---------- */
  async function loadList() {
    builtinFiles = []; customFiles = [];
    if (!ADM.dir) return;
    try {
      var pdir = await ADM.dir.getDirectoryHandle('pages');
      for await (var entry of pdir.values()) {
        if (entry.kind === 'file' && /\.md$/.test(entry.name)) builtinFiles.push(entry.name);
      }
      builtinFiles.sort();
    } catch (e) {}
    try {
      var cdir = await ADM.dir.getDirectoryHandle('pages').then(function (d) {
        return d.getDirectoryHandle('custom');
      });
      for await (var f of cdir.values()) {
        if (f.kind === 'file' && /^[a-z0-9][a-z0-9-]*\.md$/.test(f.name)) customFiles.push(f.name);
      }
      customFiles.sort();
    } catch (e) {}
  }

  function buildMd() {
    var lines = ['---'];
    lines.push('标题: ' + (st.title.trim() || '未命名页面'));
    lines.push('摘要: ' + st.summary.trim());
    lines.push('---', '');
    lines.push(st.body || '');
    return lines.join('\n').replace(/\n{3,}$/, '\n');
  }

  /* ---------- 渲染 ---------- */
  function render() {
    var box = $('#pagePane');
    if (!box) return;
    var isBuiltin = !!(st.file && st.file.indexOf('custom/') !== 0);
    var isCustom = !!(st.file && st.file.indexOf('custom/') === 0);

    box.innerHTML =
      '<div class="adm-2col">' +
        '<div class="adm-col adm-col--side">' +
          '<h3 class="adm-sub">内置页（' + BUILTIN.length + '）</h3>' +
          '<p class="adm-muted">这 5 个页面是站点自带的。点一下就能改内容，地址固定不能改。</p>' +
          '<div class="doclist" id="bList">' + BUILTIN.map(function (p) {
            var miss = builtinFiles.indexOf(p.file) < 0;
            return '<button type="button" data-builtin="' + esc(p.file) + '"' +
              (st.file === p.file ? ' aria-current="true"' : '') + '>' +
              esc(p.title) + '<span class="adm-muted mono">/' + esc(p.slug) + '/</span>' +
              (miss ? '<span class="pill pill--status">缺文件</span>' : '') +
              '</button>';
          }).join('') + '</div>' +

          '<h3 class="adm-sub">自定义页（' + customFiles.length + '）</h3>' +
          '<p class="adm-muted">新建页面都放这里（<code>pages/custom/</code>），地址就是文件名。</p>' +
          '<div class="doclist" id="cList">' + (customFiles.map(function (n) {
            return '<button type="button" data-custom="' + esc(n) + '"' +
              (st.file === 'custom/' + n ? ' aria-current="true"' : '') + '>' +
              esc(n.replace(/\.md$/, '')) + '</button>';
          }).join('') || '<p class="adm-muted">还没有自定义页。</p>') + '</div>' +
          '<div class="adm-acts adm-acts--tight">' +
            '<button type="button" class="px-btn px-frame px-btn--primary" id="pgNew">新建页面</button>' +
          '</div>' +
        '</div>' +

        '<div class="adm-col">' +
          '<div class="adm-field"><span>标题</span>' +
            '<input class="inp" id="pgTitle" value="' + esc(st.title) + '" placeholder="页面标题，会显示在页面上方"></div>' +

          '<div class="adm-field"><span>页面地址（slug）</span>' +
            (isBuiltin
              ? '<p class="adm-muted mono">/' + esc(currentSlug()) + '/　（内置页地址固定，改不了）</p>'
              : '<input class="inp mono" id="pgSlug" value="' + esc(st.slug) + '" placeholder="' +
                esc(slugFromTitle(st.title)) + '">' +
                '<p class="adm-hint">小写字母、数字、短横线。留空就按标题自动生成。最终地址是 <code>/&lt;slug&gt;/</code>。</p>') +
          '</div>' +

          '<div class="adm-field"><span>摘要（可空，用于站点地图描述）</span>' +
            '<input class="inp" id="pgSummary" value="' + esc(st.summary) + '" maxlength="80" placeholder="一句话说明这个页面"></div>' +

          '<div class="adm-field"><span>正文（Markdown，空一行就是新段落）</span>' +
            '<textarea class="inp" id="pgBody" rows="14" placeholder="直接写就行。## 是标题，- 是列表，> 是引用。">' + esc(st.body) + '</textarea></div>' +

          '<div class="adm-acts">' +
            '<button type="button" class="px-btn px-frame px-btn--primary" id="pgSave">' +
              (st.file ? '保存修改' : '保存到 pages/custom/') + '</button>' +
            (isCustom ? '<button type="button" class="px-btn px-frame" id="pgDel">删掉这一页</button>' : '') +
            '<button type="button" class="px-btn px-frame" id="pgReset">清空重写</button>' +
          '</div>' +
          '<p class="adm-hint" id="pgPath">文件：<code>' + esc(st.file || '（还没保存）') + '</code></p>' +

          '<details class="fold"><summary>看看生成出来的文件</summary>' +
            '<div class="md-out"><pre class="md-out__pre" id="pgPre">' + esc(buildMd()) + '</pre></div></details>' +
        '</div>' +
      '</div>';

    bind();
  }

  function currentSlug() {
    if (!st.file) return st.slug || slugFromTitle(st.title);
    if (st.file.indexOf('custom/') === 0) return st.file.replace(/^custom\//, '').replace(/\.md$/, '');
    for (var i = 0; i < BUILTIN.length; i++) if (BUILTIN[i].file === st.file) return BUILTIN[i].slug;
    return st.slug;
  }

  function sync() {
    st.title = $('#pgTitle').value;
    st.body = $('#pgBody').value;
    st.summary = $('#pgSummary').value;
    var slugEl = $('#pgSlug');
    if (slugEl) st.slug = slugEl.value;
    var pre = $('#pgPre');
    if (pre) pre.textContent = buildMd();
    var nm = $('#pgPath');
    if (nm) nm.innerHTML = '文件：<code>' + esc(st.file || '（还没保存）') + '</code>';
  }

  function bind() {
    var box = $('#pagePane');

    $$('#pgTitle,#pgBody,#pgSummary', box).forEach(function (n) { n.addEventListener('input', sync); });
    var slugEl = $('#pgSlug');
    if (slugEl) slugEl.addEventListener('input', sync);

    $$('[data-builtin]', box).forEach(function (b) {
      b.addEventListener('click', function () { openBuiltin(b.dataset.builtin); });
    });
    $$('[data-custom]', box).forEach(function (b) {
      b.addEventListener('click', function () { openCustom(b.dataset.custom); });
    });

    var nw = $('#pgNew');
    if (nw) nw.addEventListener('click', function () {
      st.file = ''; st.slug = ''; st.title = ''; st.summary = ''; st.body = '';
      render();
      $('#pgTitle').focus();
    });

    var rs = $('#pgReset');
    if (rs) rs.addEventListener('click', function () {
      if (st.title.trim() || st.body.trim()) {
        if (!confirm('清空当前内容，重新写一页？')) return;
      }
      st.file = ''; st.slug = ''; st.title = ''; st.summary = ''; st.body = '';
      render();
    });

    $('#pgSave').addEventListener('click', function () { save(); });
    var del = $('#pgDel');
    if (del) del.addEventListener('click', function () { remove(); });
  }

  async function openBuiltin(file) {
    if ((st.title.trim() || st.body.trim()) && st.file !== file) {
      if (!confirm('当前内容还没保存，确定切换？')) return;
    }
    try {
      var pdir = await ADM.dir.getDirectoryHandle('pages');
      var fh = await pdir.getFileHandle(file);
      var f = await fh.getFile();
      var parsed = parseMd(await f.text());
      st.file = file;
      st.slug = currentSlug();
      st.title = parsed.meta.title || '';
      st.summary = parsed.meta.summary || '';
      st.body = parsed.body.replace(/^\n+/, '');
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      ADM.toast('已打开 ' + file + '，改完点「保存修改」');
    } catch (e) {
      ADM.toast('读不出来：' + e.message, 'bad');
    }
  }

  async function openCustom(name) {
    if ((st.title.trim() || st.body.trim()) && st.file !== 'custom/' + name) {
      if (!confirm('当前内容还没保存，确定切换？')) return;
    }
    try {
      var cdir = await ADM.dir.getDirectoryHandle('pages').then(function (d) {
        return d.getDirectoryHandle('custom');
      });
      var fh = await cdir.getFileHandle(name);
      var f = await fh.getFile();
      var parsed = parseMd(await f.text());
      st.file = 'custom/' + name;
      st.slug = name.replace(/\.md$/, '');
      st.title = parsed.meta.title || '';
      st.summary = parsed.meta.summary || '';
      st.body = parsed.body.replace(/^\n+/, '');
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      ADM.toast('已打开 ' + st.file + '，改完点「保存修改」');
    } catch (e) {
      ADM.toast('读不出来：' + e.message, 'bad');
    }
  }

  async function save() {
    if (!ADM.dir) { ADM.toast('先打开项目文件夹', 'bad'); return; }
    if (!st.title.trim()) { ADM.toast('标题还没填', 'bad'); $('#pgTitle').focus(); return; }
    if (!st.body.trim()) { ADM.toast('正文还空着', 'bad'); $('#pgBody').focus(); return; }

    var slug = String(st.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!slug) slug = slugFromTitle(st.title);
    var target = 'pages/custom/' + slug + '.md';
    var isBuiltin = !!(st.file && st.file.indexOf('custom/') !== 0);
    if (isBuiltin) target = 'pages/' + st.file;

    try {
      if (isBuiltin) {
        var pdir = await ADM.dir.getDirectoryHandle('pages');
        var fh = await pdir.getFileHandle(st.file, { create: true });
        var w = await fh.createWritable();
        await w.write(buildMd());
        await w.close();
        ADM.toast('已保存 ' + target + '　下一步：打开 生成网站.html 点一次「生成网站」');
      } else {
        var cdir = await ADM.dir.getDirectoryHandle('pages').then(function (d) {
          return d.getDirectoryHandle('custom', { create: true });
        });
        var fh2 = await cdir.getFileHandle(slug + '.md', { create: true });
        var w2 = await fh2.createWritable();
        await w2.write(buildMd());
        await w2.close();
        /* 改过 slug 就把旧文件删掉，不然站上会多出一个旧地址 */
        if (st.file && st.file !== 'custom/' + slug + '.md') {
          try { await cdir.removeEntry(st.file.replace(/^custom\//, '')); } catch (e) {}
        }
        st.file = 'custom/' + slug + '.md';
        st.slug = slug;
        ADM.toast('已保存 ' + target + '　下一步：打开 生成网站.html 点一次「生成网站」');
      }
      await loadList();
      render();
    } catch (e) {
      ADM.toast('写入失败：' + e.message, 'bad');
    }
  }

  async function remove() {
    if (!ADM.dir) { ADM.toast('先打开项目文件夹', 'bad'); return; }
    if (!st.file || st.file.indexOf('custom/') !== 0) return;
    if (!confirm('删掉「' + st.file + '」？站上会少一个页面。')) return;
    try {
      var cdir = await ADM.dir.getDirectoryHandle('pages').then(function (d) {
        return d.getDirectoryHandle('custom');
      });
      await cdir.removeEntry(st.file.replace(/^custom\//, ''));
      st.file = ''; st.slug = ''; st.title = ''; st.summary = ''; st.body = '';
      await loadList();
      render();
      ADM.toast('已删掉 ' + st.file);
    } catch (e) {
      ADM.toast('删不掉：' + e.message, 'bad');
    }
  }

  /* 2026-11-05（MUSE 执行文件 5.2）：页面不再单独成页签，挪进「站长自填」。
     所以这里只暴露 render，由 settings.js 在切到那一页时调用。 */
  global.ADM_Pages = {
    render: async function () {
      await loadList();
      render();
    }
  };
})(window);
