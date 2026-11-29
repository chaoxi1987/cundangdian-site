/* 装机向导 · 三阶段总控
 * 2026-11-25：页面重组为「挑件 / 装 / 调」。
 * 挑件保留预算与配置单，装提供顺序清单，调保留电源 / 档位并补首次开机检查。
 * 旧链接的 s / w 与 b / c / p / t / q 继续兼容；四个工具引擎各自渲染，互不依赖。
 *
 * 加载顺序：hw-common.js → wizard.js → checklist.js → budget.js → build.js → psu.js → tier.js
 * wizard 排第二是为了在任何引擎改写 hash 之前，先把最初的链接存下来（INIT）。
 * 真正的初始化放在 DOMContentLoaded，那时四个引擎都已跑完。 */
(function () {
  'use strict';
  var C = window.HWCommon;
  if (!C) return;
  var el = function (id) { return document.getElementById(id); };
  var INIT = C.parse();
  /* 2026-11-12（P2-3）：地址栏干净时先把写入锁上。
     四个引擎的初始化会各自往 hash 打补丁，不锁的话一进 /tools/build/
     URL 立刻变成 #s=1&w=psu&c=…|…|我的配置单，看起来像一条分享链接，
     其实全是被默认值填出来的。站长选的是「首次访问不带 hash」。
     用户第一次点按或敲键盘就解锁，之后照常同步；带参数进来的链接不加锁。 */
  if (!String((window.location && window.location.hash) || '').replace(/^#/, '').trim()) {
    C.hashLock(true);
    /* 三个事件各挂一次：pointerdown / keydown 覆盖真实操作，
       click 兜住读屏与合成点击（它们不发前两个） */
    ['pointerdown', 'keydown', 'click'].forEach(function (ev) {
      window.addEventListener(ev, function () { C.hashLock(false); }, { once: true, passive: true });
    });
  }

  var steps = Array.prototype.slice.call(document.querySelectorAll('[data-wz-step]'));
  if (!steps.length) return;
  var phases = Array.prototype.slice.call(document.querySelectorAll('[data-wz-phase-section]'));
  var routeItems = Array.prototype.slice.call(document.querySelectorAll('.wz-route [data-wz-phase]'));
  var phaseNames = { pick: '挑件', build: '装', tune: '调' };

  /* 链接里写了第几步就回第几步；旧链接只有 b / c / p / t / q 时按内容猜 */
  function initialStep() {
    var s = Number(INIT.s || 0);
    if (s >= 1 && s <= 3) return s;
    if (INIT.p || INIT.t || INIT.q) return 3;
    if (INIT.b || INIT.c) return 2;
    return 1;
  }
  function initialSub() {
    if (INIT.w === 'psu' || INIT.w === 'tier') return INIT.w;
    /* 旧天梯链接 / 旧电源链接各落到自己那一屏 */
    if (INIT.t || INIT.q) return 'tier';
    return 'psu';
  }

  function setActivePhase(name) {
    if (!phaseNames[name]) name = 'pick';
    routeItems.forEach(function (item) {
      var on = item.getAttribute('data-wz-phase') === name;
      item.classList.toggle('is-on', on);
      if (on) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    /* 有 JS 时一次只显示一个阶段。HTML 里三段都在，没开 JS 的人仍能一次看完。 */
    phases.forEach(function (phase) {
      phase.hidden = phase.getAttribute('data-wz-phase-section') !== name;
    });
  }

  function openStep(n) {
    steps.forEach(function (d) {
      var on = Number(d.getAttribute('data-wz-step')) === n;
      d.open = on;
      d.classList.toggle('is-on', on);
    });
  }

  function show(n, scroll) {
    openStep(n);
    setActivePhase(n === 3 ? 'tune' : 'pick', true);
    C.hashSet({ s: String(n) });
    if (!scroll) return;
    var d = steps[n - 1];
    if (!d) return;
    var box = d.getBoundingClientRect();
    /* 目标已经在屏幕上就别把人拽走 */
    if (box.top < 0 || box.top > (window.innerHeight || 800) - 110) {
      d.scrollIntoView({ block: 'start' });
    }
  }

  function goPhase(name) {
    if (!phaseNames[name]) return;
    setActivePhase(name, true);
    if (name === 'pick') show(1, false);
    if (name === 'build') {
      steps.forEach(function (step) {
        step.open = false;
        step.classList.remove('is-on');
      });
    }
    if (name === 'tune') show(3, false);
    var section = document.querySelector('[data-wz-phase-section="' + name + '"]');
    if (!section) return;
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var heading = section.querySelector('.wz-phase__title');
    if (heading) heading.focus({ preventScroll: true });
  }

  function subPanel(name) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-wz-panel]'), function (p) {
      p.hidden = p.getAttribute('data-wz-panel') !== name;
    });
    Array.prototype.forEach.call(document.querySelectorAll('.wz-subtabs [data-wz-sub]'), function (b) {
      var on = b.getAttribute('data-wz-sub') === name;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    C.hashSet({ w: name });
  }

  function fire(id, v) {
    var n = el(id);
    if (!n) return;
    n.value = v || '';
    n.dispatchEvent(new Event('change', { bubbles: true }));
  }
  /* 配置单选好的 CPU / 显卡直接带到电源页，省得再挑一遍 */
  function toPsu() {
    var W = window.__WZ_BUILD__;
    if (!W) return;
    var s = W.state();
    fire('p-cpu', s.parts.cpu ? s.parts.cpu.id : '');
    fire('p-gpu', s.parts.gpu ? s.parts.gpu.id : '');
  }
  /* 事件委托绑在 document 上：预算结果是每次 render 重建的，绑按钮上会丢 */
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    while (t && t !== document && t.tagName !== 'A' && t.tagName !== 'BUTTON') t = t.parentNode;
    if (!t || t === document) return;
    var phase = t.getAttribute('data-wz-phase');
    if (phase) {
      ev.preventDefault();
      goPhase(phase);
    }
    var sub = t.getAttribute('data-wz-sub');
    if (sub) subPanel(sub);
    if (t.hasAttribute('data-wz-psu')) toPsu();
    var go = t.getAttribute('data-wz-go');
    if (go) {
      ev.preventDefault();
      show(Number(go), true);
    }
  });

  /* 开关交给 <details> 原生行为，这里只做「同时只展开一个」的收敛。
     不要在 summary 的 click 里 preventDefault：details 的默认 toggle 晚于事件处理，
     而且合成点击未必可取消，会把刚设好的 open 又翻回去。
     用户点当前步把它收起时（!d.open）不干预，允许全部折叠，s 也保持不变。 */
  var guard = false;
  steps.forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (guard || !d.open) return;
      guard = true;
      steps.forEach(function (x) {
        var on = x === d;
        x.open = on;
        x.classList.toggle('is-on', on);
      });
      guard = false;
      setActivePhase(Number(d.getAttribute('data-wz-step')) === 3 ? 'tune' : 'pick', true);
      C.hashSet({ s: String(d.getAttribute('data-wz-step')) });
    });
  });

  function syncFromHash() {
    var params = C.parse();
    var n = Number(params.s || 0);
    if (n === 1 || n === 2) {
      openStep(n);
      setActivePhase('pick', true);
    }
    if (n === 3) {
      openStep(3);
      setActivePhase('tune', true);
    }
  }
  window.addEventListener('hashchange', syncFromHash);

  function init() {
    var first = initialStep();
    show(first, false);
    subPanel(initialSub());
    setActivePhase(first === 3 ? 'tune' : 'pick', true);
  }
  if (document.readyState === 'loading' || document.readyState === 'interactive') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
