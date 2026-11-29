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
    baseline: {},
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
  function stampSec() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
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
      var fh = await getFileHandlePath(name, false);
      var f = await fh.getFile();
      var txt = await f.text();
      if (ADM.baseline) ADM.baseline[name] = txt;
      return JSON.parse(txt);
    } catch (e) {
      return fallback;
    }
  }
  async function readTextFile(name) {
    try {
      var fh = await getFileHandlePath(name, false);
      var f = await fh.getFile();
      return await f.text();
    } catch (e) { return null; }
  }
  async function ensureDir(path, create) {
    var parts = path.split('/').filter(Boolean);
    var cur = ADM.dir;
    for (var i = 0; i < parts.length; i++) {
      cur = await cur.getDirectoryHandle(parts[i], { create: create !== false });
    }
    return cur;
  }
  async function getFileHandlePath(name, create) {
    var parts = name.split('/');
    var dir = parts.length > 1 ? await ensureDir(parts.slice(0, -1).join('/'), create) : ADM.dir;
    return dir.getFileHandle(parts[parts.length - 1], create ? { create: true } : {});
  }
  async function writeFile(name, text) {
    var fh = await getFileHandlePath(name, true);
    var w = await fh.createWritable();
    await w.write(text);
    await w.close();
  }

  /* 图片这类二进制文件走这个；text 版本会把字节写坏 */
  async function writeBin(name, data) {
    var fh = await getFileHandlePath(name, true);
    var w = await fh.createWritable();
    await w.write(data);
    await w.close();
  }

  /* 后台直接维护的 7 个数据文件。保存前统一快照，保存时只写变化文件。 */
  var DATA_FILES = [
    'data/sites.json',
    'data/config.json',
    'data/categories.json',
    'data/hardware.json',
    'data/handhelds.json',
    'data/tools.json',
    'consoles.json'
  ];
  function dataTexts() {
    return {
      'data/sites.json': JSON.stringify(ADM.data.sites, null, 2) + '\n',
      'data/config.json': JSON.stringify(ADM.data.config, null, 2) + '\n',
      'data/categories.json': JSON.stringify(ADM.data.categories, null, 2) + '\n',
      'data/hardware.json': JSON.stringify(ADM.data.hardware, null, 2) + '\n',
      'data/handhelds.json': JSON.stringify(ADM.data.handhelds, null, 2) + '\n',
      'data/tools.json': JSON.stringify(ADM.data.tools, null, 2) + '\n',
      'consoles.json': JSON.stringify(ADM.data.consoles, null, 2) + '\n'
    };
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
    /* 2026-11-05：数据文件按 MUSE 执行文件第 5.5 节归位：
       config.json → data/config.json，sites.json → data/sites.json，
       分类单独放 data/categories.json，文章 posts/ → content/blog/。 */
    ADM.baseline = {};
    var cfg = await readJsonFile('data/config.json', null);
    var sj = await readJsonFile('data/sites.json', null);
    var ct = await readJsonFile('data/categories.json', null);
    if (!cfg || !sj || !ct) {
      ADM.toast('这个文件夹里找不到 data/config.json、data/sites.json 或 data/categories.json，选「网站项目」那一层', 'bad');
      ADM.dir = null;
      return;
    }
    ADM.data.config = cfg;
    ADM.data.sites = sj;
    ADM.data.categories = ct;
    ADM.data.hardware = await readJsonFile('data/hardware.json', { cpus: [], gpus: [] });
    ADM.data.handhelds = await readJsonFile('data/handhelds.json', { handhelds: [] });
    /* 2026-11-05（MUSE 执行文件第 0 节）：工具定义也归数据文件 */
    ADM.data.tools = await readJsonFile('data/tools.json', { tools: [], pro: [] });
    /* 机种表（FC/SFC…）以前只能手改 JSON，现在也进后台 */
    ADM.data.consoles = await readJsonFile('consoles.json', { consoles: [] });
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
    var intended = dataTexts();
    var changed = DATA_FILES.filter(function (name) {
      return intended[name] !== ADM.baseline[name];
    });
    if (!changed.length) {
      ADM.dirty = false;
      ADM.toast('没有需要保存的变化');
      $('#saveHint').textContent = '上次保存 ' + new Date().toLocaleTimeString('zh-CN');
      refreshDirty();
      return;
    }

    var snapshotDir = 'backup/snapshot-' + stampSec();
    var before = {};
    var attempted = [];
    try {
      /* 先读当前磁盘内容：一方面做完整快照，一方面发现后台打开后的外部修改，
         避免把用户在其他编辑器里改的内容直接覆盖。 */
      for (var i = 0; i < DATA_FILES.length; i++) {
        var name = DATA_FILES[i];
        var current = await readTextFile(name);
        if (current == null) throw new Error('找不到 ' + name + '，未保存');
        if (ADM.baseline[name] == null) throw new Error('请重新打开项目文件夹后再保存');
        if (current !== ADM.baseline[name]) {
          throw new Error(name + ' 已在后台外被修改，请重新打开文件夹核对');
        }
        before[name] = current;
      }
      /* 完整快照必须先于任何源文件写入；快照失败时源文件一个都不会动。 */
      for (var j = 0; j < DATA_FILES.length; j++) {
        var snapName = DATA_FILES[j];
        await writeFile(snapshotDir + '/' + snapName, before[snapName]);
      }
      /* 只写真正变化的文件，减少无关覆盖和中途失败的影响面。 */
      for (var k = 0; k < changed.length; k++) {
        var changedName = changed[k];
        attempted.push(changedName);
        await writeFile(changedName, intended[changedName]);
      }
      /* File System Access API 没有事务，只能写后读回校验；不一致就整体回滚。 */
      var mismatch = [];
      for (var m = 0; m < changed.length; m++) {
        var checkName = changed[m];
        if (await readTextFile(checkName) !== intended[checkName]) mismatch.push(checkName);
      }
      if (mismatch.length) throw new Error('写回校验失败：' + mismatch.join('、'));

      ADM.baseline = intended;
      ADM.dirty = false;
      ADM.toast('已保存，完整快照在 ' + snapshotDir + '/');
      $('#saveHint').textContent = '上次保存 ' + new Date().toLocaleTimeString('zh-CN');
      refreshDirty();
      try { await pruneBackups(); } catch (e) {}
    } catch (e) {
      var rollbackBad = [];
      for (var n = attempted.length - 1; n >= 0; n--) {
        var rollbackName = attempted[n];
        try {
          await writeFile(rollbackName, before[rollbackName]);
        } catch (rollbackError) {
          rollbackBad.push(rollbackName);
        }
      }
      for (var q = 0; q < attempted.length; q++) {
        var verifyName = attempted[q];
        if (rollbackBad.indexOf(verifyName) > -1) continue;
        try {
          if (await readTextFile(verifyName) !== before[verifyName]) rollbackBad.push(verifyName);
        } catch (verifyError) {
          rollbackBad.push(verifyName);
        }
      }
      if (!attempted.length) {
        ADM.toast('保存失败，未写入数据：' + e.message, 'bad');
      } else if (!rollbackBad.length) {
        ADM.toast('保存失败，已回滚到保存前：' + e.message, 'bad');
      } else {
        ADM.toast('保存失败且回滚不完整，请从 ' + snapshotDir + '/ 恢复：' + e.message, 'bad');
      }
      ADM.dirty = true;
      refreshDirty();
    }
  };

  async function pruneBackups() {
    try {
      var bdir = await ADM.dir.getDirectoryHandle('backup');
      var names = [];
      var snapshots = [];
      for await (var entry of bdir.values()) {
        if (entry.kind === 'file' && /^sites-[\d-]+\.json$/.test(entry.name)) names.push(entry.name);
        if (entry.kind === 'directory' && /^snapshot-[\d-]+$/.test(entry.name)) snapshots.push(entry.name);
      }
      names.sort();
      while (names.length > 20) {
        var old = names.shift();
        try { await bdir.removeEntry(old); } catch (e) {}
      }
      snapshots.sort();
      while (snapshots.length > 20) {
        var oldSnapshot = snapshots.shift();
        try { await bdir.removeEntry(oldSnapshot, { recursive: true }); } catch (e) {}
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
    var c = V.config(ADM.data.config);
    var s = V.sites(ADM.data.sites, c.value, ADM.data.categories);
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
