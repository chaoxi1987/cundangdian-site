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
  var progressEl = document.getElementById('p-progress');
  var rumbleEl = document.getElementById('p-rumble-msg');
  var rumbleBtn = document.getElementById('p-rumble');
  var resetBtn = document.getElementById('p-reset');

  var pad = null;        /* 当前跟的手柄 */
  var padStd = true;     /* 当前是否标准映射 */
  var pressed = {};      /* 本次按下的按键集合，用于「同时按下」计数 */
  var tested = {};       /* 本次清零后按到过的按键 */
  var maxPress = 0;      /* 一次按住最多几个键 */

  /* 回中采样：先等所有按键/摇杆静止 500ms，再连续采样 1 秒 */
  var sampleNeeded = true;
  var sampling = false;
  var settleAt = 0;
  var sampleStart = 0;
  var sampleMax = [];
  var sampleFrames = 0;
  var driftResult = null;
  var lastAxes = null;
  var lastProgress = '';

  function btnName(i, std) {
    return std ? (BTN[i] || '按键 ' + i) : '按键 ' + i;
  }

  function axisName(i, std) {
    return std ? (AXES[i] || '轴 ' + i) : '轴 ' + i;
  }

  function cell(i, std) {
    var el = document.createElement('div');
    el.className = 'pad-key';
    el.setAttribute('data-i', String(i));
    el.innerHTML = '<span class="pad-key__idx">' + i + '</span>' +
      '<span class="pad-key__name">' + btnName(i, std) + '</span>' +
      '<span class="pad-key__val" aria-hidden="true"></span>';
    return el;
  }

  function axis(i, std) {
    var el = document.createElement('div');
    el.className = 'pad-axis';
    el.setAttribute('data-a', String(i));
    el.innerHTML = '<span class="pad-axis__name">' + axisName(i, std) + '</span>' +
      '<span class="pad-axis__track"><span class="pad-axis__fill"></span><span class="pad-axis__mid"></span></span>' +
      '<span class="pad-axis__val">0.00</span>';
    return el;
  }

  function updateProgress(g) {
    if (!progressEl) return;
    var total = g.buttons.length;
    var done = 0;
    var rest = [];
    for (var i = 0; i < total; i++) {
      if (tested[i]) done++;
      else rest.push(btnName(i, padStd));
    }
    var text = '';
    if (total) {
      if (done === total) text = '已测 ' + done + ' / ' + total + ' 个按键，全部测到了。';
      else if (!done) text = '已测 0 / ' + total + ' 个按键：把想验的键都按一遍，没测到的会列在这里。';
      else text = '已测 ' + done + ' / ' + total + ' 个按键；还没测：' + rest.join('、') + '。';
    }
    if (text !== lastProgress) {
      progressEl.textContent = text;
      lastProgress = text;
    }
  }

  function build(g, std) {
    padStd = !!std;
    keysEl.innerHTML = '';
    axesEl.innerHTML = '';
    for (var i = 0; i < g.buttons.length; i++) keysEl.appendChild(cell(i, padStd));
    for (var a = 0; a < g.axes.length; a++) axesEl.appendChild(axis(a, padStd));
    pressed = {};
    tested = {};
    maxPress = 0;
    lastProgress = '';
    countEl.textContent = '0 / ' + g.buttons.length;
    updateProgress(g);
  }

  function resetDrift() {
    sampleNeeded = true;
    sampling = false;
    settleAt = performance.now();
    sampleStart = 0;
    sampleMax = [];
    sampleFrames = 0;
    driftResult = null;
    lastAxes = null;
    driftEl.textContent = '松开所有按键和摇杆，保持不动约 1 秒，这里会自动测回中偏差。';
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
      std ? '标准映射（0–17 按 Xbox 布局命名）' : '非标准映射（键名按编号显示，可能是 Switch / 第三方布局）',
      g.buttons.length + ' 个按键',
      g.axes.length + ' 根轴',
      g.vibrationActuator ? '支持震动' : '无震动接口'
    ].join(' · ');
    build(g, std);
    resetDrift();
    if (rumbleEl) rumbleEl.textContent = '还没试震动。';
    if (window.padRAF) cancelAnimationFrame(window.padRAF);
    window.padRAF = 0;
    tick(performance.now());
  }

  /* 没插手柄时也把 18 个格子和 4 根轴画出来，页面不至于空一大片；
     接上手柄后再按真实按键数重画 */
  function buildIdle() {
    body.hidden = false;
    body.classList.add('is-idle');
    hint.hidden = false;
    nameEl.textContent = '还没连上手柄';
    metaEl.textContent = '';
    if (!keysEl.children.length) build({ buttons: new Array(18), axes: new Array(4) }, true);
    if (progressEl) progressEl.textContent = '连上手柄后，这里会记录哪些按键已经测过。';
  }

  function tick(now) {
    if (typeof now !== 'number') now = performance.now();
    var g = pick();
    if (!g) {
      pad = null;
      buildIdle();
      window.padRAF = requestAnimationFrame(tick);
      return;
    }
    body.classList.remove('is-idle');
    if (!pad || g.index !== pad.index || g.id !== pad.id) {
      attach(g);
      return;
    }

    var anyOn = false;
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
        anyOn = true;
        n++;
        if (!pressed[i]) pressed[i] = true;
        tested[i] = true;
      } else if (pressed[i]) {
        delete pressed[i];
      }
    }
    var live = Object.keys(pressed).length;
    if (live > maxPress) maxPress = live;
    countEl.textContent = live + ' / ' + g.buttons.length + (maxPress > 1 ? ' · 最多同时 ' + maxPress : '');
    updateProgress(g);

    var nAxes = Math.min(4, g.axes.length);
    var moving = anyOn;
    for (var a = 0; a < g.axes.length; a++) {
      var val = g.axes[a];
      var ae = axesEl.querySelector('[data-a="' + a + '"]');
      if (ae) {
        var pct = Math.round((val + 1) * 50);
        ae.querySelector('.pad-axis__fill').style.width = pct + '%';
        ae.querySelector('.pad-axis__val').textContent = (val > 0 ? '+' : '') + val.toFixed(2);
        ae.classList.toggle('is-live', Math.abs(val) > 0.12);
      }
      if (a < nAxes) {
        if (Math.abs(val) > 0.35) moving = true;
        if (lastAxes && lastAxes.length === g.axes.length && Math.abs(val - lastAxes[a]) > 0.12) moving = true;
      }
    }
    lastAxes = Array.prototype.slice.call(g.axes);

    if (moving) {
      sampleNeeded = true;
      sampling = false;
      settleAt = now;
      driftResult = null;
    } else if (sampleNeeded) {
      if (!sampling) {
        if (now - settleAt >= 500) {
          sampling = true;
          sampleStart = now;
          sampleMax = [];
          sampleFrames = 0;
        }
      } else {
        for (var s = 0; s < nAxes; s++) sampleMax[s] = Math.max(sampleMax[s] || 0, Math.abs(g.axes[s]));
        sampleFrames++;
        if (now - sampleStart >= 1000 && sampleFrames >= 5) {
          driftResult = sampleMax.slice();
          sampling = false;
          sampleNeeded = false;
        }
      }
    }

    var driftText;
    if (sampling) {
      driftText = '正在采样回中偏差…请保持不动。';
    } else if (driftResult) {
      var worst = 0;
      for (var d = 0; d < driftResult.length; d++) worst = Math.max(worst, driftResult[d] || 0);
      driftText = worst > 0.08
        ? '回中偏差 ' + worst.toFixed(2) + '，超过 0.08——摇杆可能老化，重活会飘（松开静止后采样）。'
        : '回中偏差 ' + worst.toFixed(2) + '，在正常范围内（≤ 0.08，松开静止后采样）。';
    } else {
      driftText = '松开所有按键和摇杆，保持不动约 1 秒，这里会自动测回中偏差。';
    }
    if (driftEl.textContent !== driftText) driftEl.textContent = driftText;

    window.padRAF = requestAnimationFrame(tick);
  }

  window.addEventListener('gamepadconnected', function (e) {
    var g = e.gamepad || pick();
    if (g) attach(g);
  });
  window.addEventListener('gamepaddisconnected', function () {
    pad = null;
    body.hidden = true;
    hint.hidden = false;
    hint.innerHTML = '手柄断开了。重新插上，再<b>按一下手柄上的任意键</b>。';
  });

  rumbleBtn.addEventListener('click', function () {
    var g = pick();
    if (!g) {
      if (rumbleEl) rumbleEl.textContent = '还没识别到手柄：先按一下手柄上的任意键，再试震动。';
      return;
    }
    var act = g.vibrationActuator;
    if (!act || !act.playEffect) {
      if (rumbleEl) rumbleEl.textContent = '这个手柄没有震动接口（或浏览器不支持），换一个再试。';
      return;
    }
    if (rumbleEl) rumbleEl.textContent = '正在发送震动…';
    try {
      act.playEffect('dual-rumble', { duration: 400, strongMagnitude: 1.0, weakMagnitude: 0.8 })
        .then(function () {
          if (rumbleEl) rumbleEl.textContent = '震动发出去了：手上有感觉就是马达正常。';
        })
        .catch(function () {
          if (rumbleEl) rumbleEl.textContent = '震动接口在，但这次没发出去（有些浏览器要求先有一次按键）。';
        });
    } catch (err) {
      if (rumbleEl) rumbleEl.textContent = '震动接口在，但这次没发出去（有些浏览器要求先有一次按键）。';
    }
  });

  resetBtn.addEventListener('click', function () {
    var g = pick();
    maxPress = 0;
    pressed = {};
    tested = {};
    if (g) {
      countEl.textContent = '0 / ' + g.buttons.length;
      updateProgress(g);
    } else if (progressEl) {
      progressEl.textContent = '连上手柄后，这里会记录哪些按键已经测过。';
    }
    resetDrift();
    if (rumbleEl) rumbleEl.textContent = '还没试震动。';
  });

  /* 已经有连好的手柄（刷新页面时常见）就直接接上 */
  var g0 = pick();
  if (g0) attach(g0); else tick();
})();
