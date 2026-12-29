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
  var collapsibles = [];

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

    /* 长分档折叠：data-collapse=N 表示默认只显示前 N 行；搜索/筛选时不受限，按底部按钮展开/收起。 */
    var collapseN = parseInt(sec.getAttribute('data-collapse'), 10);
    var more = sec.querySelector('.ns-more');
    var btn = more && more.querySelector('.ns-more__btn');
    if (collapseN > 0 && more && btn) {
      var labelEl = sec.querySelector('.label-tab');
      var st = {
        sec: sec,
        first: collapseN,
        total: tbody.children.length,
        expanded: false,
        more: more,
        btn: btn,
        label: labelEl ? (labelEl.textContent || '').trim() : ''
      };
      btn.addEventListener('click', function () {
        st.expanded = !st.expanded;
        apply();
        if (!st.expanded && st.sec.scrollIntoView) st.sec.scrollIntoView({ block: 'start' });
      });
      collapsibles.push(st);
    }
  });

  function collapseOf(sec) {
    for (var i = 0; i < collapsibles.length; i++) {
      if (collapsibles[i].sec === sec) return collapsibles[i];
    }
    return null;
  }

  function apply() {
    var raw = q.value.trim();
    var key = (active ? active.k : raw).toLowerCase();
    var total = 0, shown = 0, limited = null;
    sections.forEach(function (sec) {
      var rows = sec.querySelectorAll('.ns-table tbody tr');
      var st = collapseOf(sec);
      var lim = (st && !st.expanded && !key) ? st.first : 0;
      var secShown = 0;
      Array.prototype.forEach.call(rows, function (tr, i) {
        var hay = (active && active.field === 'region') ? (tr._nsRegion || '') : (tr.textContent || '');
        var hit = !key || hay.toLowerCase().indexOf(key) !== -1;
        var vis = hit && (!lim || i < lim);
        tr.style.display = vis ? '' : 'none';
        if (tr._nsCard) tr._nsCard.style.display = vis ? '' : 'none';
        if (vis) { secShown++; shown++; }
        total++;
      });
      var nm = sec.querySelector('.ns-no-match');
      if (nm) nm.hidden = secShown !== 0;
      if (st) {
        st.more.hidden = !!key;
        st.btn.textContent = st.expanded ? ('收起，只看前 ' + st.first + ' 条') : ('展开剩余 ' + (st.total - st.first) + ' 条');
        st.btn.setAttribute('aria-expanded', st.expanded ? 'true' : 'false');
        if (lim) limited = st;
      }
    });
    if (active) count.textContent = '按「' + active.label + '」筛选：显示 ' + shown + ' / ' + total + ' 行';
    else if (key) count.textContent = '筛选「' + raw + '」：显示 ' + shown + ' / ' + total + ' 行';
    else if (limited) count.textContent = '共 ' + total + ' 行报价；「' + limited.label + '」先显示前 ' + limited.first + ' 条，点底部按钮展开，搜索与快捷词会查全部。';
    else count.textContent = '共 ' + total + ' 行报价，可用搜索或快捷词过滤。';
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
