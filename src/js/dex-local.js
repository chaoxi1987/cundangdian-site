/* 图鉴收藏与最近浏览：只写当前浏览器的 localStorage，无账号、无网络上报。 */
(function () {
  'use strict';
  var KEY = 'dex-local-v1';
  var MAX_RECENT = 8;
  var store = { fav: [], recent: [] };
  var writable = true;
  var message = '';
  var messageTimer;

  function clean(row) {
    if (!row || !Number.isInteger(row.i) || row.i < 1 || row.i > 1025 ||
        typeof row.n !== 'string' || !row.n || row.n.length > 80 ||
        typeof row.e !== 'string' || row.e.length > 120 ||
        !Number.isInteger(row.g) || row.g < 1 || row.g > 9 ||
        !Array.isArray(row.t) || row.t.length > 3 ||
        !row.t.every(function (t) { return typeof t === 'string' && t.length <= 30; }) ||
        typeof row.u !== 'string' || !/^dex\/(?:gen\d\/)?\d{3,4}\/$/.test(row.u)) return null;
    return { i: row.i, n: row.n, e: row.e, g: row.g, t: row.t.slice(), u: row.u };
  }

  function cleanList(rows, recent) {
    if (!Array.isArray(rows)) return [];
    var seen = new Set();
    var out = [];
    rows.forEach(function (raw) {
      var row = clean(raw);
      if (!row || seen.has(row.i)) return;
      if (recent) {
        var at = Number(raw.at);
        if (!Number.isFinite(at) || at <= 0) return;
        row.at = at;
      }
      seen.add(row.i);
      out.push(row);
      if (recent && out.length === MAX_RECENT) return;
    });
    return out;
  }

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      store.fav = cleanList(raw && raw.fav, false);
      store.recent = cleanList(raw && raw.recent, true);
    } catch (e) {
      store = { fav: [], recent: [] };
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
      writable = true;
    } catch (e) {
      writable = false;
    }
  }

  function notify(text) {
    message = text || '';
    clearTimeout(messageTimer);
    if (message) messageTimer = setTimeout(function () {
      message = '';
      window.dispatchEvent(new CustomEvent('dex-local-change'));
    }, 3500);
    window.dispatchEvent(new CustomEvent('dex-local-change'));
  }

  function toggle(row) {
    row = clean(row);
    if (!row) return;
    var at = store.fav.findIndex(function (item) { return item.i === row.i; });
    if (at >= 0) store.fav.splice(at, 1);
    else store.fav.push(row);
    save();
    notify(writable ? (at >= 0 ? '已取消收藏 ' + row.n : '已收藏 ' + row.n) : '浏览器不允许保存，本次修改只在当前页面有效。');
  }

  function clear(kind) {
    if (kind !== 'fav' && kind !== 'recent') return;
    if (!store[kind].length) return;
    store[kind] = [];
    save();
    notify(writable ? (kind === 'fav' ? '已清空收藏。' : '已清空最近浏览。') : '浏览器不允许保存，本次修改只在当前页面有效。');
  }

  function record(row) {
    row = clean(row);
    if (!row) return;
    row.at = Date.now();
    store.recent = [row].concat(store.recent.filter(function (item) { return item.i !== row.i; })).slice(0, MAX_RECENT);
    save();
  }

  function entryFrom(button) {
    if (button.hasAttribute('data-dex-entry')) {
      try { return clean(JSON.parse(button.getAttribute('data-dex-entry'))); } catch (e) { return null; }
    }
    var li = button.closest('li');
    if (!li) return null;
    var id = Number(li.getAttribute('data-id'));
    var gen = Number(li.getAttribute('data-gen'));
    return clean({
      i: id, n: li.getAttribute('data-label') || '', e: li.getAttribute('data-en') || '',
      g: gen, t: (li.getAttribute('data-types') || '').split(',').filter(Boolean),
      u: (gen === 1 ? 'dex/' : 'dex/gen' + gen + '/') + String(id).padStart(3, '0') + '/'
    });
  }

  function paint(scope) {
    var root = scope || document;
    root.querySelectorAll('[data-dex-fav], [data-dex-detail]').forEach(function (button) {
      var row = entryFrom(button);
      if (!row) return;
      var on = store.fav.some(function (item) { return item.i === row.i; });
      button.hidden = false;
      button.setAttribute('aria-pressed', String(on));
      button.setAttribute('aria-label', (on ? '取消收藏 ' : '收藏 ') + row.n);
      button.title = (on ? '取消收藏 ' : '收藏 ') + row.n;
      button.textContent = button.hasAttribute('data-dex-detail') ? (on ? '★ 已收藏' : '☆ 收藏') : (on ? '★' : '☆');
    });
  }

  load();
  var localBox = document.getElementById('dex-local');
  if (localBox) localBox.hidden = false;

  document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-dex-fav]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    toggle(entryFrom(button));
  });

  window.addEventListener('storage', function (event) {
    if (event.key !== KEY && event.key !== null) return;
    load();
    notify('已同步其他标签页的图鉴记录。');
  });

  var detail = document.querySelector('[data-dex-detail]');
  if (detail) {
    record(entryFrom(detail));
    paint();
  }

  window.DexLocal = {
    state: function () { return store; },
    get message() { return message; },
    clear: clear,
    paint: paint,
    key: KEY,
    maxRecent: MAX_RECENT
  };
  notify();
})();
