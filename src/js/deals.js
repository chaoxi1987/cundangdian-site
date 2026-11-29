(function () {
  'use strict';

  var tools = document.querySelector('[data-deal-tools]');
  if (!tools) return;

  var sections = Array.prototype.slice.call(document.querySelectorAll('[data-deal-section]'));
  var results = document.querySelector('[data-deal-results]');
  var resultBody = document.querySelector('[data-deal-result-body]');
  var resultCards = document.querySelector('[data-deal-result-cards]');
  var resultCount = document.querySelector('[data-deal-result-count]');
  var empty = document.querySelector('[data-deal-empty]');
  var search = tools.querySelector('[data-deal-search]');
  var store = tools.querySelector('[data-deal-store]');
  var filter = tools.querySelector('[data-deal-filter]');
  var sort = tools.querySelector('[data-deal-sort]');
  var clear = tools.querySelector('[data-deal-clear]');
  var count = tools.querySelector('[data-deal-count]');
  if (!results || !resultBody || !resultCards || !search || !store || !filter || !sort || !clear) return;

  var records = [];
  sections.forEach(function (section) {
    Array.prototype.forEach.call(section.querySelectorAll('.deal-row[data-deal-key]'), function (row, index) {
      var key = row.getAttribute('data-deal-key');
      var card = section.querySelector('.deal-mitem[data-deal-key="' + key + '"]');
      if (!card) return;
      var number = function (name, fallback) {
        var value = row.getAttribute(name);
        return value === '' || value === null ? fallback : Number(value);
      };
      records.push({
        key: key,
        row: row,
        card: card,
        index: records.length,
        name: row.getAttribute('data-name') || '',
        origName: row.getAttribute('data-orig-name') || '',
        store: row.getAttribute('data-store') || '',
        price: number('data-price', null),
        cut: number('data-cut', 0),
        lowKind: row.getAttribute('data-low-kind') || 'none',
        free: row.getAttribute('data-free') === '1',
        until: row.getAttribute('data-until') || '',
        heat: number('data-heat', 0)
      });
    });
  });

  function deadlineMs(text) {
    var match = /^(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/.exec(String(text || '').trim());
    var base = /^(\d{4})-(\d{2})-(\d{2})/.exec(tools.getAttribute('data-updated') || '');
    if (!match || !base) return null;
    var year = Number(base[1]);
    var month = Number(match[1]);
    var baseMonth = Number(base[2]);
    if (baseMonth >= 11 && month <= 2) year += 1;
    if (baseMonth <= 2 && month >= 11) year -= 1;
    var iso = year + '-' + match[1] + '-' + match[2] + 'T' + match[3] + ':' + match[4] + ':00+08:00';
    var value = Date.parse(iso);
    return isNaN(value) ? null : value;
  }

  function updateEnding() {
    var now = Date.now();
    Array.prototype.forEach.call(document.querySelectorAll('[data-deal-ending]'), function (badge) {
      var item = badge.closest('.deal-row, .deal-mitem, .deal-hero__item');
      var deadline = item ? deadlineMs(item.getAttribute('data-until')) : null;
      var ending = deadline !== null && deadline > now && deadline - now <= 24 * 60 * 60 * 1000;
      badge.hidden = !ending;
      if (item) item.classList.toggle('is-ending', ending);
    });
  }

  function normalized(value) {
    return String(value || '').toLocaleLowerCase('zh-CN').replace(/\s+/g, ' ').trim();
  }

  function rankLow(record) {
    if (record.lowKind === 'new' || record.lowKind === 'match') return 1;
    if (record.lowKind === 'near') return 2;
    return 3;
  }

  function compareRecords(mode, a, b) {
    if (mode === 'price') {
      var ap = a.price === null ? Infinity : a.price;
      var bp = b.price === null ? Infinity : b.price;
      return ap === bp ? a.index - b.index : ap - bp;
    }
    if (mode === 'cut') {
      return b.cut - a.cut || a.index - b.index;
    }
    if (mode === 'deadline') {
      var ad = deadlineMs(a.until), bd = deadlineMs(b.until);
      var at = ad === null ? Infinity : ad, bt = bd === null ? Infinity : bd;
      return at === bt ? a.index - b.index : at - bt;
    }
    var freeDiff = Number(b.free) - Number(a.free);
    return freeDiff || rankLow(a) - rankLow(b) || b.cut - a.cut || b.heat - a.heat || a.index - b.index;
  }

  function activeState() {
    return normalized(search.value) !== '' || store.value !== '' ||
      filter.value !== 'all' || sort.value !== 'recommended';
  }

  function render() {
    var query = normalized(search.value);
    var visible = records.filter(function (record) {
      if (query && normalized(record.name + ' ' + record.origName).indexOf(query) < 0) return false;
      if (store.value && record.store !== store.value) return false;
      if (filter.value === 'low' && record.lowKind !== 'new' && record.lowKind !== 'match') return false;
      if (filter.value === 'free' && !record.free) return false;
      return true;
    }).sort(function (a, b) { return compareRecords(sort.value, a, b); });

    var active = activeState();
    sections.forEach(function (section) { section.hidden = active; });
    results.hidden = !active;
    clear.disabled = !active;

    resultBody.textContent = '';
    resultCards.textContent = '';
    if (active) {
      visible.forEach(function (record) {
        resultBody.appendChild(record.row.cloneNode(true));
        resultCards.appendChild(record.card.cloneNode(true));
      });
      if (!visible.length) {
        var row = document.createElement('tr');
        row.className = 'deal-row deal-row--empty';
        var cell = document.createElement('td');
        cell.colSpan = 5;
        cell.textContent = '没有符合条件的游戏。';
        row.appendChild(cell);
        resultBody.appendChild(row);
      }
      resultCount.textContent = '显示 ' + visible.length + ' / ' + records.length + ' 条';
      empty.hidden = visible.length > 0;
    } else {
      resultCount.textContent = '';
      empty.hidden = true;
    }
    count.textContent = (active ? '显示 ' + visible.length + ' / ' : '共 ') + records.length + ' 条';
    updateEnding();
  }

  [search, store, filter, sort].forEach(function (control) {
    control.addEventListener(control === search ? 'input' : 'change', render);
  });
  clear.addEventListener('click', function () {
    search.value = '';
    store.value = '';
    filter.value = 'all';
    sort.value = 'recommended';
    render();
    search.focus();
  });

  tools.hidden = false;
  render();
  window.setInterval(updateEnding, 60000);
}());
