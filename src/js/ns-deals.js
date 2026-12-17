/* Switch 折扣聚合页 /week/ns/ 的搜索、筛选与手机卡片（2026-12-17 改版）。
   表格行构建期已进 HTML，本脚本只做显示过滤、计数和手机卡片；
   禁用 JS 时全表仍可见（手机端保留横滑表格），符合降级要求。
   快捷区服按「区服 / 版本区」单元格匹配，不再拿整行文字误伤港服条目里的日服备注。 */
(function () {
  var q = document.getElementById('nsQ');
  var count = document.getElementById('nsCount');
  if (!q || !count) return;

  var sections = Array.prototype.slice.call(document.querySelectorAll('.deal-sec')).filter(function (sec) {
    return !!sec.querySelector('.ns-table');
  });
  var active = null;

  function roleOf(h) {
    if (h === '游戏') return 'game';
    if (h === '区服' || h === '版本/区') return 'region';
    if (/价/.test(h)) return 'price';
    if (h === '截止') return 'deadline';
    if (h === '史低') return 'low';
    if (h === '备注') return 'note';
    return '';
  }

  /* 从同一张表生成手机卡片：桌面仍用表格，手机端样式只显示卡片。 */
  sections.forEach(function (sec) {
    var table = sec.querySelector('.ns-table');
    var tbody = table && table.querySelector('tbody');
    var headRow = table && table.querySelector('thead tr');
    var wrap = sec.querySelector('.ns-cards');
    if (!tbody || !headRow || !wrap) return;
    var roles = Array.prototype.slice.call(headRow.children).map(function (th) {
      return roleOf((th.textContent || '').trim());
    });
    Array.prototype.forEach.call(tbody.children, function (tr) {
      var cells = {};
      Array.prototype.forEach.call(tr.children, function (td, i) {
        var r = roles[i];
        if (r) cells[r] = td;
      });
      tr._nsRegion = cells.region ? (cells.region.textContent || '').trim() : '';

      var card = document.createElement('article');
      card.className = 'ns-card';

      var top = document.createElement('div');
      top.className = 'ns-card__top';
      var name = document.createElement('h4');
      name.className = 'ns-card__name';
      if (cells.game) name.innerHTML = cells.game.innerHTML;
      top.appendChild(name);
      if (tr._nsRegion) {
        var reg = document.createElement('span');
        reg.className = 'ns-card__region';
        reg.textContent = tr._nsRegion;
        top.appendChild(reg);
      }
      card.appendChild(top);

      var price = document.createElement('div');
      price.className = 'ns-card__price';
      if (cells.price) price.innerHTML = cells.price.innerHTML;
      if (cells.low && (cells.low.textContent || '').trim()) {
        var low = document.createElement('div');
        low.className = 'ns-card__low';
        low.innerHTML = cells.low.innerHTML;
        price.appendChild(low);
      }
      card.appendChild(price);

      if (cells.deadline) {
        var meta = document.createElement('div');
        meta.className = 'ns-card__meta';
        var dl = document.createElement('span');
        dl.className = 'ns-card__deadline';
        dl.textContent = '截止 ' + (cells.deadline.textContent || '').trim();
        meta.appendChild(dl);
        card.appendChild(meta);
      }

      if (cells.note) {
        var noteText = (cells.note.textContent || '').trim();
        if (noteText && noteText !== '—') {
          var note = document.createElement('p');
          note.className = 'ns-card__note';
          note.textContent = noteText;
          card.appendChild(note);
        }
      }

      tr._nsCard = card;
      wrap.appendChild(card);
    });
    wrap.hidden = false;
    sec.classList.add('is-card-ready');
  });

  function apply() {
    var raw = q.value.trim();
    var key = (active ? active.k : raw).toLowerCase();
    var total = 0, shown = 0;
    sections.forEach(function (sec) {
      var rows = sec.querySelectorAll('.ns-table tbody tr');
      var secShown = 0;
      Array.prototype.forEach.call(rows, function (tr) {
        var hay = (active && active.field === 'region') ? (tr._nsRegion || '') : (tr.textContent || '');
        var hit = !key || hay.toLowerCase().indexOf(key) !== -1;
        tr.style.display = hit ? '' : 'none';
        if (tr._nsCard) tr._nsCard.style.display = hit ? '' : 'none';
        if (hit) { secShown++; shown++; }
        total++;
      });
      var nm = sec.querySelector('.ns-no-match');
      if (nm) nm.hidden = secShown !== 0;
    });
    count.textContent = active
      ? ('按「' + active.label + '」筛选：显示 ' + shown + ' / ' + total + ' 行')
      : (key ? ('筛选「' + raw + '」：显示 ' + shown + ' / ' + total + ' 行')
             : ('共 ' + total + ' 行报价，可用搜索或快捷词过滤。'));
  }

  var quickBtns = Array.prototype.slice.call(document.querySelectorAll('.ns-quick button'));
  function setQuickState(btn) {
    quickBtns.forEach(function (b) {
      var on = b === btn;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  q.addEventListener('input', function () { active = null; setQuickState(null); apply(); });
  quickBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      active = {
        k: btn.getAttribute('data-k') || '',
        label: (btn.textContent || '').trim(),
        field: btn.getAttribute('data-field') || ''
      };
      q.value = active.label;
      setQuickState(btn);
      apply();
      q.focus();
      if (q.select) q.select();
    });
  });
  setQuickState(null);
  apply();
})();
