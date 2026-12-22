/* 键鼠测试：按键高亮、同时按下计数、鼠标按键与双击间隔
   本机跑，不记录输入内容、不上传。 */
(function () {
  'use strict';

  /* 键位表：[显示字, event.code, 宽度(1 = 一个标准键)] */
  var FROW = [
    ['Esc', 'Escape'], ['F1', 'F1'], ['F2', 'F2'], ['F3', 'F3'], ['F4', 'F4'],
    ['F5', 'F5'], ['F6', 'F6'], ['F7', 'F7'], ['F8', 'F8'], ['F9', 'F9'],
    ['F10', 'F10'], ['F11', 'F11'], ['F12', 'F12'],
    ['PrtSc', 'PrintScreen', 1.2], ['ScrLk', 'ScrollLock', 1.2], ['Pause', 'Pause', 1.2]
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
  var EDIT = [
    ['Ins', 'Insert'], ['Home', 'Home'], ['PgUp', 'PageUp'],
    ['Del', 'Delete'], ['End', 'End'], ['PgDn', 'PageDown']
  ];
  var NUMPAD = [
    ['Num', 'NumLock'], ['/', 'NumpadDivide'], ['*', 'NumpadMultiply'], ['-', 'NumpadSubtract'],
    ['7', 'Numpad7'], ['8', 'Numpad8'], ['9', 'Numpad9'], ['+', 'NumpadAdd', 'kb-key--tall'],
    ['4', 'Numpad4'], ['5', 'Numpad5'], ['6', 'Numpad6'],
    ['1', 'Numpad1'], ['2', 'Numpad2'], ['3', 'Numpad3'], ['回车', 'NumpadEnter', 'kb-key--tall'],
    ['0', 'Numpad0', 'kb-key--span2'], ['.', 'NumpadDecimal']
  ];
  var NOTE_DEFAULT = '同时按 6 个以上还能全亮，只说明这几个键不冲突；6KRO 键盘在部分组合仍可能冲突，全键无冲需全键测试或查规格。';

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
  var lastPress = { button: -1, at: 0 };

  function keyEl2(label, code, w) {
    var b = document.createElement('span');
    b.className = 'kb-key' + (w && w > 1 ? ' kb-key--wide' : '');
    b.setAttribute('data-code', code);
    if (w && w > 1) b.style.flex = String(w);
    b.textContent = label;
    return b;
  }

  function auxKey(label, code, cls) {
    var el = keyEl2(label, code);
    if (cls) el.classList.add(cls);
    return el;
  }

  function build() {
    var frow = document.createElement('div');
    frow.className = 'kb-row kb-row--fn';
    FROW.forEach(function (k) { frow.appendChild(keyEl2(k[0], k[1], k[2])); });
    board.appendChild(frow);

    ROWS.forEach(function (row, ri) {
      var r = document.createElement('div');
      r.className = 'kb-row';
      row.forEach(function (k) { r.appendChild(keyEl2(k[0], k[1], k[2])); });
      if (ri === 1) r.appendChild(emptyGap(0.4));
      board.appendChild(r);
    });

    /* 编辑键、方向键、小键盘单独成块；方向键保持真实键盘的倒 T 排布 */
    var aux = document.createElement('div');
    aux.className = 'kb-aux';

    var edit = document.createElement('div');
    edit.className = 'kb-cluster kb-edit';
    EDIT.forEach(function (k) { edit.appendChild(keyEl2(k[0], k[1])); });
    aux.appendChild(edit);

    var nav = document.createElement('div');
    nav.className = 'kb-cluster kb-nav';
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
    aux.appendChild(nav);

    var num = document.createElement('div');
    num.className = 'kb-cluster kb-numpad';
    NUMPAD.forEach(function (k) { num.appendChild(auxKey(k[0], k[1], k[2])); });
    aux.appendChild(num);

    board.appendChild(aux);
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
    /* 带 Ctrl / Cmd / Alt 的组合键只记录、不拦截：刷新、开发者工具、系统快捷键还要能用。
       修饰键单独按下时 e.ctrlKey / metaKey / altKey 同样为真，所以不能在这里提前 return。 */
    var combo = e.ctrlKey || e.metaKey || e.altKey;
    /* Tab 必须始终放行，否则键盘用户会被困在本页；聚焦到按钮、链接等控件后，
       Enter / 空格也交还浏览器，保留它们原本的激活行为（例如「清零」）。 */
    var target = e.target;
    var interactive = target && target.closest && target.closest(
      'button, a, input, select, textarea, summary, [contenteditable="true"], [role="button"], [tabindex]'
    );
    var keepDefault = combo || e.key === 'F5' || e.key === 'F12' || e.key === 'Tab' ||
      e.key === 'Escape' ||
      ((e.key === 'Enter' || e.key === ' ') && interactive);
    if (!keepDefault) e.preventDefault();
    if (!e.code) return;
    if (!down[e.code]) {
      down[e.code] = true;
      mark(e.code, true);
      var n = liveCount();
      if (n > maxDown) maxDown = n;
      countEl.textContent = n + ' 键按下';
      maxEl.textContent = maxDown + ' 键';
      keyEl.textContent = e.key === ' ' ? '空格' : (e.key.length > 1 ? e.key : e.key.toUpperCase());
      codeEl.textContent = e.code + (combo ? '（组合键）' : '');
      if (maxDown >= 6) noteEl.textContent = '已经同时按到 ' + maxDown + ' 个键：这几个键不冲突；6KRO 键盘在部分组合仍可能冲突，不代表全键无冲。';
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

  /* 同一按键连续两次按下的间隔，用 mousedown 时间算；系统双击判定看的也是这个间隔 */
  window.addEventListener('mousedown', function (e) {
    if (e.button < 0 || e.button > 4) return;
    var now = performance.now();
    if (lastPress.button === e.button && now - lastPress.at < 1000) {
      dblEl.textContent = Math.round(now - lastPress.at) + ' ms（同键两次按下；常见系统双击判定上限约 500 ms）';
    }
    lastPress = { button: e.button, at: now };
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
    lastPress = { button: -1, at: 0 };
    countEl.textContent = '0 键按下';
    maxEl.textContent = '0 键';
    keyEl.textContent = '—';
    codeEl.textContent = '—';
    dblEl.textContent = '同键点两下看看';
    wheelEl.textContent = '滚一下看看';
    noteEl.textContent = NOTE_DEFAULT;
  });
})();
