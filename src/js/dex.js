/* 宝可梦详情页招式表：桌面保留语义表格，手机生成同一份数据的完整卡片。
   搜索 / 分类 / 排序只操作已有 DOM，不请求数据；无脚本时仍保留完整七列表格。 */
(function () {
  'use strict';

  var panel = document.querySelector('[data-dex-moves]');
  if (!panel) return;

  var groupElements = Array.prototype.slice.call(panel.querySelectorAll('[data-dex-move-group]'));
  var tools = document.getElementById('dex-moves-tools');
  var search = document.getElementById('dex-move-q');
  var classFilter = document.getElementById('dex-move-class');
  var sort = document.getElementById('dex-move-sort');
  var clear = panel.querySelector('[data-dex-moves-clear]');
  var status = document.getElementById('dex-moves-status');
  var empty = document.getElementById('dex-moves-empty');
  if (!groupElements.length || !tools || !search || !classFilter || !sort || !clear || !status || !empty) return;

  var groups = [];
  var records = [];
  var sortLabels = {
    level: '等级从低到高',
    power: '威力从高到低',
    accuracy: '命中从高到低',
    pp: 'PP 从多到少'
  };

  function normalized(value) {
    return String(value || '').toLocaleLowerCase('zh-CN').replace(/\s+/g, ' ').trim();
  }

  function numberValue(value) {
    if (value === '' || value === null || value === undefined) return null;
    var number = Number(value);
    return isFinite(number) ? number : null;
  }

  function field(label, value, className, strong) {
    var wrap = document.createElement('div');
    wrap.className = 'dex-moves-mobile__field' + (className ? ' dex-moves-mobile__field--' + className : '');
    var term = document.createElement('dt');
    term.textContent = label;
    var detail = document.createElement('dd');
    if (strong) {
      var name = document.createElement('b');
      name.textContent = value;
      detail.appendChild(name);
    } else if (typeof value === 'string') {
      detail.textContent = value;
    } else if (value) {
      detail.appendChild(value);
    }
    wrap.appendChild(term);
    wrap.appendChild(detail);
    return wrap;
  }

  function mobileCard(row) {
    var item = document.createElement('li');
    item.className = 'dex-moves-mobile__item';
    var facts = document.createElement('dl');
    facts.className = 'dex-moves-mobile__facts';
    facts.appendChild(field('招式', row.cells[1].textContent.trim(), 'name', true));
    var typeNode = row.cells[2].querySelector('.dex-type');
    facts.appendChild(field('属性', typeNode ? typeNode.cloneNode(true) : row.cells[2].textContent.trim(), 'type'));
    facts.appendChild(field('分类', row.cells[3].textContent.trim(), 'class'));
    facts.appendChild(field('等级', row.cells[0].textContent.trim(), 'level'));
    facts.appendChild(field('威力', row.cells[4].textContent.trim(), 'power'));
    facts.appendChild(field('命中', row.cells[5].textContent.trim(), 'accuracy'));
    facts.appendChild(field('PP', row.cells[6].textContent.trim(), 'pp'));
    item.appendChild(facts);
    return item;
  }

  /* 先完整建立桌面表与手机卡的配对，再切样式和显示控件。
     任何一步异常都保持无脚本样式：完整表格可横滑，不会出现半套手机卡。 */
  try {
    groupElements.forEach(function (element) {
      var table = element.querySelector('.dex-moves');
      var wrap = element.querySelector('.dex-moves-table-wrap');
      var body = table && table.querySelector('tbody');
      var rows = body ? Array.prototype.slice.call(body.querySelectorAll('[data-dex-move-row]')) : [];
      if (!table || !wrap || !body || !rows.length) throw new Error('招式表结构不完整');

      var list = document.createElement('ul');
      list.className = 'dex-moves-mobile';
      var caption = table.querySelector('caption');
      list.setAttribute('aria-label', caption ? caption.textContent.trim() : element.getAttribute('data-label') + '招式');
      var group = {
        element: element,
        table: table,
        body: body,
        list: list,
        rows: rows,
        records: [],
        total: rows.length,
        count: element.querySelector('[data-dex-group-count]'),
        initialOpen: element.tagName === 'DETAILS' ? element.open : false
      };

      rows.forEach(function (row, index) {
        var card = mobileCard(row);
        var record = {
          row: row,
          card: card,
          index: index,
          name: row.getAttribute('data-move-name') || '',
          en: row.getAttribute('data-move-en') || '',
          type: row.getAttribute('data-move-type') || '',
          cls: row.getAttribute('data-move-class') || '',
          level: numberValue(row.getAttribute('data-level')),
          power: numberValue(row.getAttribute('data-power')),
          accuracy: numberValue(row.getAttribute('data-accuracy')),
          pp: numberValue(row.getAttribute('data-pp'))
        };
        record.searchText = normalized(record.name + ' ' + record.en + ' ' + record.type);
        group.records.push(record);
        records.push(record);
        list.appendChild(card);
      });

      wrap.parentNode.insertBefore(list, wrap.nextSibling);
      groups.push(group);
    });
  } catch (error) {
    return;
  }

  function compare(mode, a, b) {
    if (mode === 'default') return a.index - b.index;
    var key = mode;
    var av = a[key];
    var bv = b[key];
    if (mode === 'level') {
      if (av === null && bv === null) return a.index - b.index;
      if (av === null) return 1;
      if (bv === null) return -1;
      return av - bv || a.index - b.index;
    }
    if (av === null && bv === null) return a.index - b.index;
    if (av === null) return 1;
    if (bv === null) return -1;
    return bv - av || a.index - b.index;
  }

  function render() {
    var query = normalized(search.value);
    var selectedClass = classFilter.value;
    var selectedSort = sort.value;
    if (!Object.prototype.hasOwnProperty.call(sortLabels, selectedSort) && selectedSort !== 'default') selectedSort = 'default';
    var hasFilter = !!query || selectedClass !== 'all';
    var active = hasFilter || selectedSort !== 'default';
    var shown = 0;

    groups.forEach(function (group) {
      var visible = group.records.filter(function (record) {
        if (query && record.searchText.indexOf(query) < 0) return false;
        if (selectedClass !== 'all' && record.cls !== selectedClass) return false;
        return true;
      });
      var ordered = group.records.slice().sort(function (a, b) { return compare(selectedSort, a, b); });
      var visibleSet = {};
      visible.forEach(function (record) { visibleSet[record.index] = true; });
      var rowFragment = document.createDocumentFragment();
      var cardFragment = document.createDocumentFragment();

      ordered.forEach(function (record) {
        var show = !!visibleSet[record.index];
        record.row.hidden = !show;
        record.card.hidden = !show;
        rowFragment.appendChild(record.row);
        cardFragment.appendChild(record.card);
      });
      group.body.appendChild(rowFragment);
      group.list.appendChild(cardFragment);

      group.element.hidden = visible.length === 0;
      if (group.count) group.count.textContent = hasFilter ? visible.length + ' / ' + group.total : String(group.total);
      if (group.element.tagName === 'DETAILS') {
        if (hasFilter && visible.length) group.element.open = true;
        else if (!hasFilter) group.element.open = group.initialOpen;
      }
      shown += visible.length;
    });

    clear.disabled = !active;
    empty.hidden = shown > 0;
    if (!shown) status.textContent = '没有符合条件的招式。';
    else if (!active) status.textContent = '共 ' + records.length + ' 个招式';
    else status.textContent = (selectedSort === 'default' ? '' : '已按' + sortLabels[selectedSort] + '排序，') +
      '显示 ' + shown + ' / ' + records.length + ' 个招式';
  }

  var searchTimer = 0;
  search.addEventListener('input', function () {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(render, 120);
  });
  classFilter.addEventListener('change', render);
  sort.addEventListener('change', render);
  clear.addEventListener('click', function () {
    window.clearTimeout(searchTimer);
    search.value = '';
    classFilter.value = 'all';
    sort.value = 'default';
    render();
    search.focus();
  });

  render();
  panel.classList.add('is-enhanced');
  tools.hidden = false;
}());
