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

  function span(className, text) {
    var node = document.createElement('span');
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* 手机卡只从静态表格行生成，不再让构建器把同一条折扣写两遍。
     全部使用 textContent / DOM 属性，游戏名和商店名不会被当成 HTML。 */
  function mobileCard(row) {
    var nameCell = row.querySelector('[data-field="name"]');
    var priceCell = row.querySelector('[data-field="price"]');
    var lowCell = row.querySelector('[data-field="low"]');
    var untilCell = row.querySelector('[data-field="until"]');
    var srcCell = row.querySelector('[data-field="src"]');
    var key = row.getAttribute('data-deal-key');
    if (!nameCell || !priceCell || !lowCell || !untilCell || !srcCell || !key) {
      throw new Error('史低表格行结构不完整');
    }

    var sourceLink = srcCell.querySelector('a[href]');
    var card = document.createElement(sourceLink ? 'a' : 'div');
    var off = priceCell.querySelector('.deal-off__v');
    var offNode = priceCell.querySelector('.deal-off');
    var tierMatch = offNode ? offNode.className.match(/deal-off--(top|hi|mid|lo)/) : null;
    var priceMain = priceCell.querySelector('.deal-price__main');
    var tier = tierMatch ? tierMatch[1] : 'lo';
    var priceValue = row.getAttribute('data-price');
    var free = row.getAttribute('data-free') === '1' ||
      (priceValue !== '' && priceValue !== null && Number(priceValue) <= 0);

    card.className = 'deal-mitem' + (tier === 'top' ? ' deal-mitem--top' : '');
    if (sourceLink) {
      card.href = sourceLink.getAttribute('href');
      card.target = '_blank';
      card.rel = 'noopener';
    }
    card.title = nameCell.getAttribute('title') || nameCell.textContent.trim();
    Array.prototype.forEach.call(row.attributes, function (attr) {
      if (attr.name.indexOf('data-') === 0) card.setAttribute(attr.name, attr.value);
    });

    var row1 = span('deal-mrow1');
    row1.appendChild(span('deal-mname', nameCell.textContent.trim()));
    row1.appendChild(span('deal-moff deal-moff--' + tier, off ? off.textContent.trim() : '—'));

    var price = span('deal-mprice', priceMain ? priceMain.textContent.trim() : '—');
    var orig = priceCell.querySelector('[data-field="orig"]');
    if (orig) price.appendChild(span('deal-morig', orig.textContent.trim()));

    var meta = span('deal-mmeta');
    meta.appendChild(price);
    var lowBadge = lowCell.querySelector('.deal-low__badge');
    var lowAmount = lowCell.querySelector('.deal-low__price');
    if (lowBadge && lowAmount) {
      var lowKind = (lowBadge.className.match(/deal-low__badge--([\w-]+)/) || [])[1] ||
        row.getAttribute('data-low-kind') || 'none';
      meta.appendChild(span('deal-mlow deal-mlow--' + lowKind,
        lowBadge.textContent.trim() + ' · ' + lowAmount.textContent.trim().replace(/^史低\s*/, '')));
    }
    var until = span('deal-muntil', row.getAttribute('data-until') || '—');
    var ending = untilCell.querySelector('[data-deal-ending]');
    if (ending) until.appendChild(ending.cloneNode(true));
    meta.appendChild(until);
    var sourceText = srcCell.textContent.trim();
    if (sourceText) meta.appendChild(span('deal-msrc', sourceText));

    card.appendChild(row1);
    card.appendChild(meta);
    card.appendChild(span('deal-mget', free ? '免费领取' : '去看'));
    return card;
  }

  /* 桌面端游戏名做成和来源列同址的外链：复用来源列的 href，不重复写 URL。 */
  function linkGameNames(rows) {
    rows.forEach(function (row) {
      var nameCell = row.querySelector('[data-field="name"]');
      var srcLink = row.querySelector('[data-field="src"] a[href]');
      if (!nameCell || !srcLink || nameCell.querySelector('a.deal-row__name')) return;
      var href = srcLink.getAttribute('href');
      if (!href) return;
      var a = document.createElement('a');
      a.className = 'deal-row__name';
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = nameCell.textContent.trim();
      nameCell.textContent = '';
      nameCell.appendChild(a);
    });
  }

  /* 两阶段生成：先把所有分节的卡片建在内存里，任一节失败就整体退出，
     不显示半套手机卡；全部成功后才解除 hidden 并让 CSS 收起静态表格。 */
  var prepared = [];
  try {
    sections.forEach(function (section) {
      var rows = Array.prototype.slice.call(section.querySelectorAll('.deal-row[data-deal-key]'));
      var list = section.querySelector('.deal-mcards');
      if (!rows.length) {
        prepared.push({ section: section, list: null, rows: [], cards: [] });
        return;
      }
      if (!list) throw new Error('史低分节缺手机卡容器');
      var cards = rows.map(mobileCard);
      prepared.push({ section: section, list: list, rows: rows, cards: cards });
    });
  } catch (error) {
    return;
  }

  var records = [];
  prepared.forEach(function (group) {
    if (!group.cards.length) return;
    var fragment = document.createDocumentFragment();
    group.cards.forEach(function (card) { fragment.appendChild(card); });
    group.list.textContent = '';
    group.list.appendChild(fragment);
    group.list.hidden = false;
    group.section.classList.add('is-card-ready');
    linkGameNames(group.rows);
    group.rows.forEach(function (row, index) {
      var key = row.getAttribute('data-deal-key');
      var number = function (name, fallback) {
        var value = row.getAttribute(name);
        return value === '' || value === null ? fallback : Number(value);
      };
      records.push({
        key: key,
        row: row,
        card: group.cards[index],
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
      if (filter.value === 'new' && record.lowKind !== 'new') return false;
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
