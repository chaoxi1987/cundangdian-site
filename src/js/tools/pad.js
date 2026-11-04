/* 手柄测试：读 Gamepad API，实时显示按键、摇杆、扳机、震动
   全部在本机跑，不上传任何数据。 */
(function () {
  'use strict';

  /* 标准映射（mapping === 'standard'）下 18 个按键的中文名 */
  var BTN = [
    'A / ×', 'B / ○', 'X / □', 'Y / △',
    'LB', 'RB', 'LT', 'RT',
    'SELECT', 'START', 'L3', 'R3',
    '↑', '↓', '←', '→',
    'HOME', '触摸板'
  ];
  /* axes 在标准映射里固定是 4 根：左摇杆 X/Y、右摇杆 X/Y */
  var AXES = ['左摇杆 X', '左摇杆 Y', '右摇杆 X', '右摇杆 Y'];

  var hint = document.getElementById('p-hint');
  var body = document.getElementById('p-body');
  var nameEl = document.getElementById('p-name');
  var metaEl = document.getElementById('p-meta');
  var keysEl = document.getElementById('p-keys');
  var axesEl = document.getElementById('p-axes');
  var countEl = document.getElementById('p-btn-count');
  var driftEl = document.getElementById('p-drift');
  var rumbleBtn = document.getElementById('p-rumble');
  var resetBtn = document.getElementById('p-reset');

  var pad = null;        /* 当前跟的手柄 */
  var pressed = {};      /* 本次按下的按键集合，用于「同时按下」计数 */
  var maxPress = 0;      /* 一次按住最多几个键 */
  var drift = [];        /* 松手时的摇杆值，判断漂移 */

  function cell(i) {
    var el = document.createElement('div');
    el.className = 'pad-key';
    el.setAttribute('data-i', String(i));
    el.innerHTML = '<span class="pad-key__idx">' + i + '</span>' +
      '<span class="pad-key__name">' + (BTN[i] || '按键 ' + i) + '</span>' +
      '<span class="pad-key__val" aria-hidden="true"></span>';
    return el;
  }

  function axis(i) {
    var el = document.createElement('div');
    el.className = 'pad-axis';
    el.setAttribute('data-a', String(i));
    el.innerHTML = '<span class="pad-axis__name">' + (AXES[i] || '轴 ' + i) + '</span>' +
      '<span class="pad-axis__track"><span class="pad-axis__fill"></span><span class="pad-axis__mid"></span></span>' +
      '<span class="pad-axis__val">0.00</span>';
    return el;
  }

  function build(g) {
    keysEl.innerHTML = '';
    axesEl.innerHTML = '';
    for (var i = 0; i < g.buttons.length; i++) keysEl.appendChild(cell(i));
    for (var a = 0; a < g.axes.length; a++) axesEl.appendChild(axis(a));
    pressed = {};
    maxPress = 0;
    countEl.textContent = '0 / ' + g.buttons.length;
  }

  function pick() {
    var list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (var i = 0; i < list.length; i++) if (list[i]) return list[i];
    return null;
  }

  function attach(g) {
    pad = g;
    body.hidden = false;
    body.classList.remove('is-idle');
    hint.hidden = true;
    nameEl.textContent = g.id.replace(/\s*\(.*?\)\s*/g, ' ').trim() || '未知设备';
    var std = g.mapping === 'standard';
    metaEl.textContent = [
      std ? '标准映射（键位能对上 Xbox 布局）' : '非标准映射（键位名可能对不上，看编号）',
      g.buttons.length + ' 个按键',
      g.axes.length + ' 根轴',
      g.vibrationActuator ? '支持震动' : '无震动接口'
    ].join(' · ');
    build(g);
    if (window.padRAF) cancelAnimationFrame(window.padRAF);
    tick();
  }

  /* 没插手柄时也把 18 个格子和 4 根轴画出来，页面不至于空一大片；
     接上手柄后再按真实按键数重画 */
  function buildIdle() {
    body.hidden = false;
    body.classList.add('is-idle');
    hint.hidden = false;
    nameEl.textContent = '还没连上手柄';
    metaEl.textContent = '';
    if (!keysEl.children.length) build({ buttons: new Array(18), axes: new Array(4) });
  }

  function tick() {
    var g = pick();
    if (!g) {
      pad = null;
      buildIdle();
      window.padRAF = requestAnimationFrame(tick);
      return;
    }
    body.classList.remove('is-idle');
    if (pad && g.index !== pad.index) attach(g);

    var n = 0;
    for (var i = 0; i < g.buttons.length; i++) {
      var b = g.buttons[i];
      var on = b.pressed || b.value > 0.5;
      var el = keysEl.querySelector('[data-i="' + i + '"]');
      if (el) {
        el.classList.toggle('is-on', on);
        var v = el.querySelector('.pad-key__val');
        /* 扳机是 0–1 的模拟量，按下时把行程写出来，能看出线性不线性 */
        if (b.value > 0.02) {
          v.textContent = b.value.toFixed(2);
          el.style.setProperty('--press', String(b.value));
        } else {
          v.textContent = '';
          el.style.setProperty('--press', '0');
        }
      }
      if (on) {
        n++;
        if (!pressed[i]) pressed[i] = true;
      } else if (pressed[i]) {
        delete pressed[i];
      }
    }
    var live = Object.keys(pressed).length;
    if (live > maxPress) maxPress = live;
    countEl.textContent = live + ' / ' + g.buttons.length + (maxPress > 1 ? ' · 最多同时 ' + maxPress : '');

    for (var a = 0; a < g.axes.length; a++) {
      var val = g.axes[a];
      var ae = axesEl.querySelector('[data-a="' + a + '"]');
      if (!ae) continue;
      var pct = Math.round((val + 1) * 50);
      ae.querySelector('.pad-axis__fill').style.width = pct + '%';
      ae.querySelector('.pad-axis__val').textContent = (val > 0 ? '+' : '') + val.toFixed(2);
      ae.classList.toggle('is-live', Math.abs(val) > 0.12);
      /* 只在「松手」附近采样，才能看出回中准不准 */
      if (Math.abs(val) < 0.4) drift[a] = Math.max(drift[a] || 0, Math.abs(val));
    }
    var worst = 0;
    for (var d = 0; d < drift.length; d++) worst = Math.max(worst, drift[d] || 0);
    driftEl.textContent = worst > 0.08
      ? '回中偏差 ' + worst.toFixed(2) + '，超过 0.08——摇杆开始老化，重活会飘。'
      : '回中偏差 ' + worst.toFixed(2) + '，在正常范围内（≤ 0.08）。';

    window.padRAF = requestAnimationFrame(tick);
  }

  window.addEventListener('gamepadconnected', function (e) { attach(e.gamepad); });
  window.addEventListener('gamepaddisconnected', function () {
    pad = null;
    body.hidden = true;
    hint.hidden = false;
    hint.innerHTML = '手柄断开了。重新插上，再<b>按一下手柄上的任意键</b>。';
  });

  rumbleBtn.addEventListener('click', function () {
    var g = pick();
    var act = g && g.vibrationActuator;
    if (!act || !act.playEffect) {
      driftEl.textContent = '这个手柄没有震动接口（或浏览器不支持），换一个再试。';
      return;
    }
    act.playEffect('dual-rumble', { duration: 400, strongMagnitude: 1.0, weakMagnitude: 0.8 })
      .then(function () { driftEl.textContent = '震动发出去了：手上有感觉就是马达正常。'; })
      .catch(function () { driftEl.textContent = '震动接口在，但这次没发出去（有些浏览器要求先有一次按键）。'; });
  });

  resetBtn.addEventListener('click', function () {
    maxPress = 0;
    drift = [];
    pressed = {};
    driftEl.textContent = '已清零，重新按几下试试。';
  });

  /* 已经有连好的手柄（刷新页面时常见）就直接接上 */
  var g0 = pick();
  if (g0) attach(g0); else tick();
})();
