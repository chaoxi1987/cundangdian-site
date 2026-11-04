/* 后台核心：目录读写、备份、撤销、校验、页签调度、通用小工具
   依赖 tools/validate.js（先加载），暴露 window.ADM */
(function (global) {
  'use strict';

  var V = global.SiteValidate;

  var ADM = {
    dir: null,
    data: { config: {}, sites: { categories: [], sites: [] }, hardware: {}, handhelds: {} },
    loaded: false,
    tab: 'cats',
    sel: { cat: null },
    dirty: false,
    history: [],
    errors: [],
    warnings: [],
    tabs: {},
    listeners: []
  };

  /* ---------------- 小工具 ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function today() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function stamp() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  ADM.$ = $; ADM.$$ = $$; ADM.el = el; ADM.esc = esc; ADM.clone = clone; ADM.today = today;

  /* ---------------- 提示条 ---------------- */
  var toastTimer = null;
  ADM.toast = function (msg, kind) {
    var box = $('#toast');
    if (!box) return;
    box.textContent = msg;
    box.className = 'toast show' + (kind ? ' toast--' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.className = 'toast'; }, 2600);
  };

  /* ---------------- 撤销栈 ---------------- */
  ADM.snapshot = function (label) {
    ADM.history.push({ label: label || '编辑', data: JSON.stringify(ADM.data) });
    if (ADM.history.length > 20) ADM.history.shift();
    ADM.dirty = true;
    renderHistory();
  };
  ADM.undo = function () {
    if (!ADM.history.length) { ADM.toast('没有可以撤销的操作了'); return; }
    var last = ADM.history.pop();
    ADM.data = JSON.parse(last.data);
    ADM.dirty = true;
    ADM.toast('已撤销：' + last.label);
    ADM.refresh();
    renderHistory();
  };
  function renderHistory() {
    var box = $('#historyBox');
    if (!box) return;
    if (!ADM.history.length) { box.innerHTML = '<p class="adm-muted">还没有操作记录。</p>'; return; }
    box.innerHTML = ADM.history.slice().reverse().map(function (h, i) {
      return '<div class="hist-item' + (i === 0 ? ' hist-item--top' : '') + '">' +
        '<span class="ui">' + (ADM.history.length - i) + '</span> ' + esc(h.label) + '</div>';
    }).join('');
  }

  /* ---------------- 文件读写 ---------------- */
  async function readJsonFile(name, fallback) {
    try {
      var fh = await ADM.dir.getFileHandle(name);
      var f = await fh.getFile();
      var txt = await f.text();
      return JSON.parse(txt);
    } catch (e) {
      return fallback;
    }
  }
  async function readTextFile(name) {
    try {
      var fh = await ADM.dir.getFileHandle(name);
      var f = await fh.getFile();
      return await f.text();
    } catch (e) { return null; }
  }
  async function ensureDir(path) {
    var parts = path.split('/').filter(Boolean);
    var cur = ADM.dir;
    for (var i = 0; i < parts.length; i++) {
      cur = await cur.getDirectoryHandle(parts[i], { create: true });
    }
    return cur;
  }
  async function writeFile(name, text) {
    var parts = name.split('/');
    var dir = parts.length > 1 ? await ensureDir(parts.slice(0, -1).join('/')) : ADM.dir;
    var fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
    var w = await fh.createWritable();
    await w.write(text);
    await w.close();
  }

  /* 图片这类二进制文件走这个；text 版本会把字节写坏 */
  async function writeBin(name, data) {
    var parts = name.split('/');
    var dir = parts.length > 1 ? await ensureDir(parts.slice(0, -1).join('/')) : ADM.dir;
    var fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
    var w = await fh.createWritable();
    await w.write(data);
    await w.close();
  }

  async function listIcons() {
    var idx = {};
    var dirs = ['src/site-icons', 'src/site-icons-raw', 'src/site-icons-custom'];
    for (var i = 0; i < dirs.length; i++) {
      var d = ADM.dir;
      try {
        var parts = dirs[i].split('/');
        for (var k = 0; k < parts.length; k++) d = await d.getDirectoryHandle(parts[k]);
      } catch (e) { continue; }
      try {
        for await (var entry of d.values()) {
          if (entry.kind === 'file') idx[dirs[i] + '/' + entry.name] = true;
        }
      } catch (e) {}
    }
    return idx;
  }
  ADM.writeFile = writeFile;
  ADM.writeBin = writeBin;

  ADM.openDir = async function () {
    if (!global.showDirectoryPicker) {
      ADM.toast('这个浏览器不支持打开文件夹，请用 Chrome 或 Edge', 'bad');
      return;
    }
    try {
      ADM.dir = await global.showDirectoryPicker({ mode: 'readwrite', id: 'pcgb-admin' });
    } catch (e) { return; }
    var cfg = await readJsonFile('config.json', null);
    var sj = await readJsonFile('sites.json', null);
    if (!cfg || !sj) {
      ADM.toast('这个文件夹里找不到 config.json 或 sites.json，选「网站项目」那一层', 'bad');
      ADM.dir = null;
      return;
    }
    ADM.data.config = cfg;
    ADM.data.sites = sj;
    ADM.data.hardware = await readJsonFile('data/hardware.json', { cpus: [], gpus: [] });
    ADM.data.handhelds = await readJsonFile('data/handhelds.json', { handhelds: [] });
    ADM.fileIndex = await listIcons();
    ADM.loaded = true;
    ADM.history = [];
    ADM.dirty = false;
    $('#dirName').textContent = ADM.dir.name;
    $('#app').classList.add('is-open');
    ADM.toast('已打开「' + ADM.dir.name + '」');
    ADM.refresh();
    renderHistory();
  };

  ADM.save = async function (opts) {
    if (!ADM.dir) { ADM.toast('先打开项目文件夹', 'bad'); return; }
    ADM.validate();
    if (ADM.errors.length && !(opts && opts.force)) {
      ADM.toast('有 ' + ADM.errors.length + ' 处错误，改完才能保存', 'bad');
      showErrors();
      switchTab('issues');
      return;
    }
    try {
      var text = JSON.stringify(ADM.data.sites, null, 2) + '\n';
      await writeFile('backup/sites-' + stamp() + '.json', text);
      await writeFile('sites.json', text);
      await writeFile('config.json', JSON.stringify(ADM.data.config, null, 2) + '\n');
      await writeFile('data/hardware.json', JSON.stringify(ADM.data.hardware, null, 2) + '\n');
      await writeFile('data/handhelds.json', JSON.stringify(ADM.data.handhelds, null, 2) + '\n');
      await pruneBackups();
      ADM.dirty = false;
      ADM.toast('已保存，旧版本备份在 backup/ 里');
      $('#saveHint').textContent = '上次保存 ' + new Date().toLocaleTimeString('zh-CN');
      refreshDirty();
    } catch (e) {
      ADM.toast('保存失败：' + e.message, 'bad');
    }
  };

  async function pruneBackups() {
    try {
      var bdir = await ADM.dir.getDirectoryHandle('backup');
      var names = [];
      for await (var entry of bdir.values()) {
        if (entry.kind === 'file' && /^sites-[\d-]+\.json$/.test(entry.name)) names.push(entry.name);
      }
      names.sort();
      while (names.length > 20) {
        var old = names.shift();
        try { await bdir.removeEntry(old); } catch (e) {}
      }
    } catch (e) {}
  }

  ADM.exportJson = function () {
    var text = JSON.stringify(ADM.data.sites, null, 2) + '\n';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = 'sites-' + stamp() + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    ADM.toast('已导出草稿（没写进项目文件夹）');
  };

  /* ---------------- 校验 ---------------- */
  ADM.validate = function () {
    var s = V.sites(ADM.data.sites);
    var c = V.config(ADM.data.config);
    ADM.errors = s.errors.concat(c.errors);
    ADM.warnings = s.warnings.concat(c.warnings);
    ADM.checked = s.value;
    $('#errCount').textContent = String(ADM.errors.length);
    $('#warnCount').textContent = String(ADM.warnings.length);
    $('#errCount').className = ADM.errors.length ? 'badge badge--bad' : 'badge badge--ok';
    $('#warnCount').className = ADM.warnings.length ? 'badge badge--warn' : 'badge badge--ok';
    return { errors: ADM.errors, warnings: ADM.warnings };
  };

  function showErrors() {
    var box = $('#issueAll') || $('#issueList');
    if (!box) return;
    if (!ADM.errors.length) { box.innerHTML = '<p class="adm-muted">没有错误。</p>'; return; }
    box.innerHTML = ADM.errors.map(function (e) {
      return '<div class="issue issue--bad">' + esc(e) + '</div>';
    }).join('');
  }

  /* ---------------- 页签 ---------------- */
  function switchTab(id) {
    ADM.tab = id;
    $$('.adm-tab').forEach(function (b) {
      b.setAttribute('aria-current', b.dataset.tab === id ? 'true' : 'false');
    });
    $$('.adm-pane').forEach(function (p) {
      p.hidden = p.dataset.pane !== id;
    });
    ADM.refresh();
  }
  ADM.switchTab = switchTab;

  ADM.onTab = function (id, render) { ADM.tabs[id] = render; };

  ADM.refresh = function () {
    ADM.validate();
    var fn = ADM.tabs[ADM.tab];
    if (fn) fn();
    if (ADM.tab === 'issues') {
      var box = $('#issueAll');
      if (box) {
        box.innerHTML = (ADM.errors.length ? ADM.errors.map(function (e) {
          return '<div class="issue issue--bad">' + esc(e) + '</div>';
        }).join('') : '') + (ADM.warnings.length ? ADM.warnings.map(function (e) {
          return '<div class="issue issue--warn">' + esc(e) + '</div>';
        }).join('') : '') || '<p class="adm-muted">干干净净，没有错误也没有警告。</p>';
      }
    }
    refreshDirty();
  };

  function refreshDirty() {
    var d = $('#dirtyDot');
    if (d) d.hidden = !ADM.dirty;
    document.title = (ADM.dirty ? '● ' : '') + '站点数据后台 · ' + ((ADM.data.config && ADM.data.config.siteName) || '存档点');
  }
  ADM.refreshDirty = refreshDirty;

  /* ---------------- 启动 ---------------- */
  ADM.boot = function () {
    var openBtn = $('#openBtn');
    if (openBtn) openBtn.addEventListener('click', function () { ADM.openDir(); });
    var lockBtn = $('#lockOpen');
    if (lockBtn) lockBtn.addEventListener('click', function () { ADM.openDir(); });
    $('#saveBtn').addEventListener('click', function () { ADM.save(); });
    $('#exportBtn').addEventListener('click', ADM.exportJson);
    $('#undoBtn').addEventListener('click', ADM.undo);
    $$('.adm-tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.dataset.tab); });
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); ADM.save(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/input|textarea|select/i.test(e.target.tagName)) {
        e.preventDefault(); ADM.undo();
      }
    });
    window.addEventListener('beforeunload', function (e) {
      if (ADM.dirty) { e.preventDefault(); e.returnValue = ''; }
    });
    refreshDirty();
  };

  global.ADM = ADM;
})(window);
