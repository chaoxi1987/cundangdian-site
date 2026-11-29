/* 键鼠测试：按键高亮、同时按下计数、鼠标按键与双击间隔
   本机跑，不记录输入内容、不上传。 */
(function () {
  'use strict';

  /* 键位表：[显示字, event.code, 宽度(1 = 一个标准键)] */
  var FROW = [
    ['Esc', 'Escape'], ['F1', 'F1'], ['F2', 'F2'], ['F3', 'F3'], ['F4', 'F4'],
    ['F5', 'F5'], ['F6', 'F6'], ['F7', 'F7'], ['F8', 'F8'], ['F9', 'F9'],
    ['F10', 'F10'], ['F11', 'F11'], ['F12', 'F12']
  ];
  var ROWS = [
    [['`', 'Backquote'], ['1', 'Digit1'], ['2', 'Digit2'], ['3', 'Digit3'], ['4', 'Digit4'],
      ['5', 'Digit5'], ['6', 'Digit6'], ['7', 'Digit7'], ['8', 'Digit8'], ['9', 'Digit9'],
      ['0', 'Digit0'], ['-', 'Minus'], ['=', 'Equal'], ['退格', 'Backspace', 2]],
    [['Tab', 'Tab', 1.5], ['Q', 'KeyQ'], ['W', 'KeyW'], ['E', 'KeyE'], ['R', 'KeyR'], ['T', 'KeyT'],
      ['Y', 'KeyY'], ['U', 'KeyU'], ['I', 'KeyI'], ['O', 'KeyO'], ['P', 'KeyP'],
      ['[', 'BracketLeft'], [']', 'BracketRight'], ['\\', 'Backslash', 1.5]],
    [['Caps', 'CapsLock', 1.8], ['A', 'KeyA'], ['S', 'KeyS'], ['D', 'KeyD'], ['F', 'KeyF'], ['G', 'KeyG'],
      ['H', 'KeyH'], ['J', 'KeyJ'], ['K', 'KeyK'], ['L', 'KeyL'], [';', 'Semicolon'], ["'", 'Quote'],
      ['回车', 'Enter', 2.2]],
    [['Shift', 'ShiftLeft', 2.4], ['Z', 'KeyZ'], ['X', 'KeyX'], ['C', 'KeyC'], ['V', 'KeyV'], ['B', 'KeyB'],
      ['N', 'KeyN'], ['M', 'KeyM'], [',', 'Comma'], ['.', 'Period'], ['/', 'Slash'],
      ['Shift', 'ShiftRight', 2.6]],
    [['Ctrl', 'ControlLeft', 1.3], ['Win', 'MetaLeft', 1.1], ['Alt', 'AltLeft', 1.1],
      ['空格', 'Space', 6.2], ['Alt', 'AltRight', 1.1], ['Win', 'MetaRight', 1.1],
      ['菜单', 'ContextMenu', 1.1], ['Ctrl', 'ControlRight', 1.3]]
  ];
  var NAV = [
    [['', ''], ['↑', 'ArrowUp'], ['', '']],
    [['←', 'ArrowLeft'], ['↓', 'ArrowDown'], ['→', 'ArrowRight']]
  ];

  var board = document.getElementById('k-board');
  var countEl = document.getElementById('k-count');
  var keyEl = document.getElementById('k-key');
  var codeEl = document.getElementById('k-code');
  var maxEl = document.getElementById('k-max');
  var noteEl = document.getElementById('k-note');
  var dblEl = document.getElementById('k-dbl');
  var wheelEl = document.getElementById('k-wheel');
  var mouseEl = document.getElementById('k-mouse');
  var resetBtn = document.getElementById('k-reset');

  var down = {};   /* code → true */
  var maxDown = 0;
  var lastUp = 0;

  function keyEl2(label, code, w) {
    var b = document.createElement('span');
    b.className = 'kb-key' + (w && w > 1 ? ' kb-key--wide' : '');
    b.setAttribute('data-code', code);
    if (w && w > 1) b.style.flex = String(w);
    b.textContent = label;
    return b;
  }

  function build() {
    var frag = [];
    var frow = document.createElement('div');
    frow.className = 'kb-row kb-row--fn';
    FROW.forEach(function (k) { frow.appendChild(keyEl2(k[0], k[1])); });
    board.appendChild(frow);

    ROWS.forEach(function (row, ri) {
      var r = document.createElement('div');
      r.className = 'kb-row';
      row.forEach(function (k) { r.appendChild(keyEl2(k[0], k[1], k[2])); });
      if (ri === 1) r.appendChild(emptyGap(0.4));
      board.appendChild(r);
    });

    /* 方向键单独一块，跟真实键盘一样放在右下角，键宽固定 */
    var nav = document.createElement('div');
    nav.className = 'kb-nav';
    NAV.forEach(function (line) {
      line.forEach(function (k) {
        if (!k[1]) {
          var sp = document.createElement('span');
          sp.className = 'kb-nav__gap';
          nav.appendChild(sp);
          return;
        }
        var el = keyEl2(k[0], k[1]);
        el.classList.add('kb-key--nav');
        nav.appendChild(el);
      });
    });
    board.appendChild(nav);
    return frag;
  }

  function emptyGap(flex) {
    var s = document.createElement('span');
    s.className = 'kb-gap';
    s.style.flex = String(flex);
    return s;
  }

  build();

  function mark(code, on) {
    var el = board.querySelector('[data-code="' + code + '"]');
    if (el) el.classList.toggle('is-on', on);
    return el;
  }

  function liveCount() {
    var n = 0;
    for (var k in down) if (down[k]) n++;
    return n;
  }

  window.addEventListener('keydown', function (e) {
    /* 带 Ctrl / Cmd / Alt 的组合键放过去：刷新、开发者工具、系统快捷键还要能用 */
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'F5' || e.key === 'F12') return;
    /* Tab 必须始终放行，否则键盘用户会被困在本页；聚焦到按钮、链接等控件后，
       Enter / 空格也交还浏览器，保留它们原本的激活行为（例如「清零」）。 */
    var target = e.target;
    var interactive = target && target.closest && target.closest(
      'button, a, input, select, textarea, summary, [contenteditable="true"], [role="button"], [tabindex]'
    );
    if (e.key === 'Tab' || e.key === 'Escape' ||
        ((e.key === 'Enter' || e.key === ' ') && interactive)) return;
    e.preventDefault();
    if (!down[e.code]) {
      down[e.code] = true;
      mark(e.code, true);
      var n = liveCount();
      if (n > maxDown) maxDown = n;
      countEl.textContent = n + ' 键按下';
      maxEl.textContent = maxDown + ' 键';
      keyEl.textContent = e.key === ' ' ? '空格' : (e.key.length > 1 ? e.key : e.key.toUpperCase());
      codeEl.textContent = e.code;
      if (maxDown >= 6) noteEl.textContent = '已经能同时按到 ' + maxDown + ' 个键，常用的按键组合不会互相吃掉了。';
    }
  }, { passive: false });

  window.addEventListener('keyup', function (e) {
    if (down[e.code]) {
      down[e.code] = false;
      mark(e.code, false);
      countEl.textContent = liveCount() + ' 键按下';
    }
  });

  /* 切走标签时把所有键复位，免得回来一片亮 */
  window.addEventListener('blur', function () {
    for (var k in down) down[k] = false;
    Array.prototype.forEach.call(board.querySelectorAll('.is-on'), function (el) {
      el.classList.remove('is-on');
    });
    countEl.textContent = '0 键按下';
  });

  /* 鼠标：0 左 1 中 2 右 3/4 侧键 */
  mouseEl.addEventListener('mousedown', function (e) {
    e.preventDefault();
    var btn = mouseEl.querySelector('[data-b="' + e.button + '"]');
    if (btn) btn.classList.add('is-on');
  });
  window.addEventListener('mouseup', function (e) {
    var btn = mouseEl.querySelector('[data-b="' + e.button + '"]');
    if (btn) btn.classList.remove('is-on');
  });
  /* 右键菜单会挡住测试，遮一下 */
  mouseEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('dblclick', function () {
    var now = Date.now();
    if (lastUp) dblEl.textContent = (now - lastUp) + ' ms（低于 200 容易误判双击）';
    lastUp = now;
  });

  window.addEventListener('wheel', function (e) {
    wheelEl.textContent = (e.deltaY < 0 ? '向上' : '向下') + ' · 幅度 ' + Math.abs(Math.round(e.deltaY));
  }, { passive: true });

  resetBtn.addEventListener('click', function () {
    for (var k in down) down[k] = false;
    Array.prototype.forEach.call(board.querySelectorAll('.is-on'), function (el) {
      el.classList.remove('is-on');
    });
    maxDown = 0;
    lastUp = 0;
    countEl.textContent = '0 键按下';
    maxEl.textContent = '0 键';
    keyEl.textContent = '—';
    codeEl.textContent = '—';
    dblEl.textContent = '点两下看看';
    wheelEl.textContent = '滚一下看看';
    noteEl.textContent = '同时按 6 个以上还能全亮，说明这把键盘不冲突（或者至少常用的几个键不冲突）。';
  });
})();
