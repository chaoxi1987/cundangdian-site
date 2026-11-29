/* 装机向导 · 清单进度本机保存
   2026-11-29：装机顺序与首次开机检查分开保存；只存勾选序号，不上传。
   存储不可用时退回当前页临时勾选，不影响静态清单使用。 */
(function () {
  'use strict';
  var KEY = 'wz-checks-v1';
  var GROUPS = ['assembly', 'tune'];
  var cards = Array.prototype.slice.call(document.querySelectorAll('[data-wz-check-card]'))
    .filter(function (card) { return GROUPS.indexOf(card.getAttribute('data-wz-check-card')) !== -1; });
  if (!cards.length) return;

  var storage = null;
  var storageOK = true;
  var loadBad = false;
  var saved = empty();

  function empty() { return { assembly: [], tune: [] }; }

  /* 只接受当前清单里真实存在的整数序号；越界、重复和字符串序号都丢掉。 */
  function normalize(list, count) {
    if (!Array.isArray(list) || !count) return [];
    var seen = {};
    var out = [];
    list.forEach(function (v) {
      if (typeof v !== 'number' || Math.floor(v) !== v || v < 0 || v >= count || seen[v]) return;
      seen[v] = true;
      out.push(v);
    });
    return out.sort(function (a, b) { return a - b; });
  }

  function counts() {
    var out = {};
    cards.forEach(function (card) {
      out[groupOf(card)] = items(card).length;
    });
    return out;
  }

  function parse(raw, limits) {
    var out = empty();
    var invalid = false;
    var data;
    try { data = JSON.parse(raw); } catch (e) { return { data: out, invalid: true }; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { data: out, invalid: true };
    GROUPS.forEach(function (key) {
      if (typeof data[key] !== 'undefined' && !Array.isArray(data[key])) invalid = true;
      out[key] = normalize(data[key], limits[key] || 0);
    });
    return { data: out, invalid: invalid };
  }

  function groupOf(card) { return card.getAttribute('data-wz-check-card'); }
  function items(card) { return Array.prototype.slice.call(card.querySelectorAll('[data-wz-check-item]')); }

  function getStorage() {
    if (storage) return storage;
    try {
      /* getter 本身也可能在隐私模式下抛错，必须包在 try 里。 */
      storage = window.localStorage;
      if (!storage) storageOK = false;
    } catch (e) {
      storageOK = false;
    }
    return storage;
  }

  function read() {
    saved = empty();
    loadBad = false;
    if (!storageOK) return;
    var box = getStorage();
    if (!box) return;
    var raw;
    try { raw = box.getItem(KEY); } catch (e) { storageOK = false; return; }
    if (raw === null) return;
    var parsed = parse(raw, counts());
    saved = parsed.data;
    loadBad = parsed.invalid;
  }

  function updateProgress(card) {
    var list = items(card);
    var done = list.filter(function (input) { return input.checked; }).length;
    var out = card.querySelector('.wz-check-progress');
    if (out) out.textContent = done + ' / ' + list.length + ' 已完成';
  }

  function paintStatus() {
    cards.forEach(function (card) {
      var note = card.querySelector('[data-wz-check-save]');
      var reset = card.querySelector('[data-wz-check-reset]');
      if (reset) reset.hidden = false;
      if (!note) return;
      note.hidden = false;
      if (!storageOK) {
        note.textContent = '浏览器不允许保存，本次勾选只在当前页面有效。';
      } else if (loadBad) {
        note.textContent = '部分本机进度无效，已忽略；仍可继续勾选。';
      } else {
        var done = items(card).some(function (input) { return input.checked; });
        note.textContent = done ? '已保存在本机 · 不上传，下次打开接着做。' : '勾选后自动保存在本机 · 不上传。';
      }
    });
  }

  function current() {
    var out = empty();
    cards.forEach(function (card) {
      out[groupOf(card)] = normalize(items(card).map(function (input, i) {
        return input.checked ? i : -1;
      }), items(card).length);
    });
    return out;
  }

  function save() {
    var next = current();
    var hasAny = GROUPS.some(function (key) { return next[key].length > 0; });
    if (storageOK) {
      var box = getStorage();
      if (!box) storageOK = false;
      else {
        try {
          if (hasAny) box.setItem(KEY, JSON.stringify(next));
          else box.removeItem(KEY);
        } catch (e) {
          storageOK = false;
        }
      }
    }
    saved = next;
    paintStatus();
  }

  function restore() {
    read();
    cards.forEach(function (card) {
      var done = saved[groupOf(card)] || [];
      items(card).forEach(function (input, i) { input.checked = done.indexOf(i) !== -1; });
      updateProgress(card);
    });
    paintStatus();
  }

  document.addEventListener('click', function (ev) {
    var button = ev.target.closest && ev.target.closest('[data-wz-check-reset]');
    if (!button) return;
    var card = button.closest('[data-wz-check-card]');
    if (!card || GROUPS.indexOf(groupOf(card)) === -1) return;
    items(card).forEach(function (input) { input.checked = false; });
    updateProgress(card);
    save();
  });

  document.addEventListener('change', function (ev) {
    if (!ev.target.matches || !ev.target.matches('[data-wz-check-item]')) return;
    var card = ev.target.closest('[data-wz-check-card]');
    if (!card) return;
    updateProgress(card);
    save();
  });

  window.addEventListener('storage', function (ev) {
    if (!ev.key || ev.key !== KEY) return;
    var box = getStorage();
    if (box && ev.storageArea && ev.storageArea !== box) return;
    restore();
  });

  /* 供验收直接验证纯数据契约，不暴露任何设备或用户信息。 */
  window.WzChecklist = { key: KEY, empty: empty, normalize: normalize, parse: parse };

  if (document.readyState === 'loading' || document.readyState === 'interactive') {
    document.addEventListener('DOMContentLoaded', restore);
  } else {
    restore();
  }
})();
