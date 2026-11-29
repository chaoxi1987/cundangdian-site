/* 像素音效（FC / GBA 味），全部用 Web Audio 实时合成，不加载任何音频文件
   - 零体积、零授权问题：没有 mp3/ogg，也不依赖外部 CDN
   - 首次交互时才创建 AudioContext（浏览器要求用户手势，否则会被挂起）
   - 开关存 localStorage('gba-sfx')，默认开。页脚和手机端主题面板各有一个按钮
   - 想改默认关：把 KEY 的判断从 `!== 'off'` 改成 `=== 'on'`
   - 全站共用：base.html 在 site.js 之前引入，所有页面都有
   对外只暴露 window.SFX.play(name)，工具页想加音效可以直接调。 */
(function () {
  'use strict';

  var KEY = 'gba-sfx';
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, noiseBuf = null, last = 0;

  function on() {
    try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; }
  }

  /* AudioContext 懒创建：首次点击 / 按键时才建，避免控制台一堆自动播放警告 */
  function ensure() {
    if (!AC) return null;
    if (!ctx) {
      try { ctx = new AC(); } catch (e) { AC = null; return null; }
      master = ctx.createGain();
      master.gain.value = 0.3;
      /* 方波的高频很硬，过一道低通削掉 7kHz 以上，更像掌机小喇叭 */
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 7000;
      /* 几个音叠在一起时压一下峰值，避免削波；平时不动声色 */
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 4;
      master.connect(lp);
      lp.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  /* 一声方波。at：相对现在的延迟（秒），to：滑到的频率，v：音量，d：时长 */
  function tone(o) {
    var c = ensure();
    if (!c) return;
    var t0 = c.currentTime + (o.at || 0), d = o.d || 0.06;
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + d);
    var v = o.v == null ? 0.26 : o.v;
    /* 包络：0.005 秒起音，末尾指数收到 0.0001，不做这一步会有「咔」的爆音 */
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + d + 0.03);
  }

  function seq(notes, step, v) {
    notes.forEach(function (f, i) {
      tone({ f: f, d: step + 0.01, v: v || 0.22, at: i * step });
    });
  }

  /* 一小撮白噪声，只取 40ms：给「按键」加一点颗粒感，纯方波太干净 */
  function noise(v, dur, at) {
    var c = ensure();
    if (!c) return;
    if (!noiseBuf) {
      var n = Math.floor(c.sampleRate * 0.05);
      noiseBuf = c.createBuffer(1, n, c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    var t0 = c.currentTime + (at || 0);
    var src = c.createBufferSource();
    src.buffer = noiseBuf;
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2800;
    bp.Q.value = 1.1;
    var g = c.createGain();
    g.gain.setValueAtTime(v || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  }

  var SOUND = {
    /* 普通链接：短促下滑，FC 菜单的「哔」 */
    tap: function () { tone({ f: 1046, to: 880, d: 0.045, v: 0.3 }); },
    /* 普通按钮：低频一点 + 一点噪声，像掌机的实体键 */
    button: function () {
      tone({ f: 660, to: 550, d: 0.04, v: 0.24, type: 'square' });
      noise(0.1, 0.03, 0);
    },
    /* 顶部页签：两个高音，切换感更强 */
    tab: function () {
      tone({ f: 1319, d: 0.04, v: 0.24 });
      tone({ f: 1760, d: 0.05, v: 0.2, at: 0.045 });
    },
    /* 点站点卡走出去：上行三连 + 尾巴，像「启动」 */
    launch: function () {
      seq([523, 784, 1046], 0.038, 0.26);
      tone({ f: 1568, d: 0.09, v: 0.16, at: 0.12 });
      noise(0.07, 0.05, 0);
    },
    /* 复制成功：马里奥式金币，两个音 */
    coin: function () {
      tone({ f: 1046, d: 0.04, v: 0.26 });
      tone({ f: 1568, d: 0.16, v: 0.24, at: 0.045 });
    },
    /* 主题 / 配色切换：三连上行琶音 */
    on: function () { seq([659, 784, 1046], 0.045, 0.26); },
    /* 反向：三连下行 */
    off: function () { seq([784, 659, 523], 0.04, 0.22); },
    /* 打开弹层 / 折叠：低到高的扫频 */
    open: function () { tone({ f: 494, to: 988, d: 0.09, v: 0.2 }); },
    /* 关闭：高到低 */
    close: function () { tone({ f: 740, to: 370, d: 0.085, v: 0.18 }); },
    /* 开启音效时的启动小段：C-E-G-C，底下垫一个三角波低音 */
    boot: function () {
      seq([523, 659, 784], 0.07, 0.26);
      tone({ f: 1046, d: 0.26, v: 0.26, at: 0.21 });
      tone({ f: 131, d: 0.36, v: 0.16, type: 'triangle' });
    }
  };

  function play(name) {
    if (!on()) return;
    var fn = SOUND[name] || SOUND.tap;
    var now = Date.now();
    /* 32ms 内只响一次：连点时不会糊成一片噪音 */
    if (now - last < 32) return;
    last = now;
    fn();
  }

  /* ---------- 点击映射：谁能发声、发哪一种 ---------- */
  function target(el) {
    var tag = (el.tagName || '').toUpperCase();
    if (/^(INPUT|TEXTAREA|SELECT|OPTION|LABEL)$/.test(tag)) return '';
    var rules = [
      ['[data-sfx-toggle]', ''],                                   /* 自己处理，避免双响 */
      ['button[data-palette-btn],button[data-theme-btn]', 'on'],    /* 换主题 = 确认音 */
      ['[data-mail-copy]', 'coin'],
      ['a[data-promo]', 'open'],
      ['[data-sheet]', 'open'],
      ['[data-sheet-close],[data-modal-close]', 'close'],
      ['summary', 'fold'],
      ['.tab', 'tab'],                                             /* 顶部页签 */
      ['.site-card,.cat-card', 'launch'],                           /* 点站点 / 分类卡 */
      ['a', 'tap'],
      ['button,[role="button"]', 'button']
    ];
    for (var i = 0; i < rules.length; i++) {
      var hit = el.closest && el.closest(rules[i][0]);
      if (hit) {
        if (rules[i][1] !== 'fold') return rules[i][1];
        /* summary 的默认动作在监听之后才执行，此刻读到的还是旧状态 */
        var d = hit.parentNode;
        return (d && d.tagName === 'DETAILS' && d.open) ? 'close' : 'open';
      }
    }
    return '';
  }

  document.addEventListener('click', function (ev) {
    if (ev.button && ev.button !== 0) return;
    var el = ev.target;
    if (!el || !el.closest) return;
    var kind = target(el);
    if (kind) play(kind);
  }, true);

  /* 第一次按下就把 AudioContext 建好，正式点击时没有延迟 */
  document.addEventListener('pointerdown', function () { ensure(); }, { once: true, capture: true });
  document.addEventListener('keydown', function () { ensure(); }, { once: true, capture: true });

  /* ---------- 开关按钮（页脚 + 手机端面板，都是 [data-sfx-toggle]） ---------- */
  var btns = Array.prototype.slice.call(document.querySelectorAll('[data-sfx-toggle]'));
  function paint() {
    var v = on();
    btns.forEach(function (b) {
      b.setAttribute('aria-pressed', String(v));
      var lab = b.querySelector('.label');
      if (lab) lab.textContent = v ? '开' : '关';
    });
  }
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      var next = !on();
      if (!next) play('off');            /* 关之前先响一下，关了就没声了 */
      try { localStorage.setItem(KEY, next ? 'on' : 'off'); } catch (e) {}
      paint();
      if (next) { last = 0; play('boot'); }
    });
  });
  paint();

  window.SFX = { play: play, on: on };
})();
