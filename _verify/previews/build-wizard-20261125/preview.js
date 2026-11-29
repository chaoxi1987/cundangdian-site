(function () {
  'use strict';

  var frame = document.getElementById('preview-frame');
  var stage = document.getElementById('preview-stage');
  var status = document.getElementById('preview-status');
  var phaseNames = { pick: '挑件', build: '装', tune: '调' };

  document.querySelectorAll('[data-width]').forEach(function (button) {
    button.addEventListener('click', function () {
      var mobile = button.getAttribute('data-width') === 'mobile';
      stage.classList.toggle('is-mobile', mobile);
      frame.style.width = mobile ? '390px' : '100%';
      document.querySelectorAll('[data-width]').forEach(function (item) {
        var on = item === button;
        item.classList.toggle('is-on', on);
        item.setAttribute('aria-pressed', String(on));
      });
    });
  });

  window.addEventListener('message', function (event) {
    if (event.source !== frame.contentWindow || !event.data) return;
    if (event.data.type !== 'build-wizard-preview') return;
    var name = phaseNames[event.data.phase] ? event.data.phase : 'pick';
    status.textContent = '当前：' + phaseNames[name];
  });

  function phaseHeader(index, title, desc, id, flag, isNew) {
    return '<header class="preview-phase__head">' +
      '<span class="preview-phase__index" aria-hidden="true">' + index + '</span>' +
      '<div><h2 class="preview-phase__title" id="' + id + '" tabindex="-1">' + title + '</h2>' +
      '<p class="preview-phase__desc">' + desc + '</p></div>' +
      '<span class="preview-flag' + (isNew ? ' preview-flag--new' : '') + '">' + flag + '</span>' +
      '</header>';
  }

  function checklistCard(title, group, items) {
    return '<section class="preview-check-card" data-check-card="' + group + '">' +
      '<div class="preview-check-card__top"><div>' +
      '<h3 class="preview-check-card__title">' + title + '</h3>' +
      '<div class="preview-progress" aria-live="polite">0 / ' + items.length + ' 已完成</div>' +
      '</div><button class="preview-reset" type="button" data-check-reset>全部重置</button></div>' +
      '<div class="preview-checklist">' + items.map(function (item, i) {
        return '<label class="preview-check">' +
          '<input type="checkbox" data-check-item="' + group + '">' +
          '<span><span class="preview-check__text">' + (i + 1) + '. ' + item[0] + '</span>' +
          '<span class="preview-check__detail">' + item[1] + '</span></span>' +
          '</label>';
      }).join('') + '</div></section>';
  }

  function applyPreview() {
    var doc = frame.contentDocument;
    if (!doc || doc.readyState !== 'complete') return;
    if (doc.documentElement.getAttribute('data-build-wizard-preview') === 'on') return;
    doc.documentElement.setAttribute('data-build-wizard-preview', 'on');

    var link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('frame.css', window.location.href).href;
    doc.head.appendChild(link);

    var intro = doc.querySelector('.page-hero__intro');
    if (intro) {
      intro.textContent = '把装机拆成三条清楚的路线：先挑件，再动手装，最后做首次开机与调校。现有预算、配置、兼容性、电源与档位工具全部保留，不想按顺序做也可以直接跳到需要的一段。';
    }

    var lead = doc.querySelector('.wz-lead');
    if (lead) lead.hidden = true;

    var root = doc.getElementById('wz-steps');
    var step1 = doc.getElementById('wz-1');
    var step2 = doc.getElementById('wz-2');
    var step3 = doc.getElementById('wz-3');
    if (!root || !step1 || !step2 || !step3) return;

    var step1Title = step1.querySelector('.wz-step__title');
    var step1No = step1.querySelector('.wz-step__no');
    var step2Title = step2.querySelector('.wz-step__title');
    var step2No = step2.querySelector('.wz-step__no');
    var step3Title = step3.querySelector('.wz-step__title');
    var step3No = step3.querySelector('.wz-step__no');
    if (step1No) step1No.textContent = '1.1';
    if (step1Title) step1Title.textContent = '分预算';
    if (step2No) step2No.textContent = '1.2';
    if (step2Title) step2Title.textContent = '配一套';
    if (step3No) step3No.textContent = '3.1';
    if (step3Title) step3Title.textContent = '算电源 · 查档位';

    var quick = doc.createElement('section');
    quick.className = 'preview-quick';
    quick.setAttribute('aria-label', '选择装机方式');
    quick.innerHTML =
      '<button class="preview-quick__item" type="button" data-wz-go="1">' +
      '<span class="preview-quick__flag">按预算配</span>' +
      '<strong>先分预算，自动配一套</strong>' +
      '<span class="preview-quick__desc">适合还没确定配件搭配，先看预算怎么分</span>' +
      '<span class="preview-quick__arrow" aria-hidden="true">→</span>' +
      '</button>' +
      '<button class="preview-quick__item preview-quick__item--diy" type="button" data-wz-go="2">' +
      '<span class="preview-quick__flag">DIY 玩家入口</span>' +
      '<strong>自己攒机，直接出配置单</strong>' +
      '<span class="preview-quick__desc">跳过预算与装机清单，八件自己选，直接生成询价单</span>' +
      '<span class="preview-quick__arrow" aria-hidden="true">→</span>' +
      '</button>';

    var nav = doc.createElement('nav');
    nav.className = 'preview-route';
    nav.setAttribute('aria-label', '装机三阶段');
    nav.innerHTML = [
      ['pick', '01', '挑件', '分预算，配八件，查兼容'],
      ['build', '02', '装', '按顺序安装，首次点亮'],
      ['tune', '03', '调', '核电源，查档位，做开机检查']
    ].map(function (item) {
      return '<button type="button" class="preview-route__item' + (item[0] === 'pick' ? ' is-on' : '') + '" data-phase="' + item[0] + '"' +
        (item[0] === 'pick' ? ' aria-current="step"' : '') + '>' +
        '<span class="preview-route__no" aria-hidden="true">' + item[1] + '</span>' +
        '<span><span class="preview-route__title">' + item[2] + '</span>' +
        '<span class="preview-route__desc">' + item[3] + '</span></span></button>';
    }).join('');
    root.parentNode.insertBefore(quick, root);
    root.parentNode.insertBefore(nav, root);

    var pick = doc.createElement('section');
    pick.className = 'preview-phase';
    pick.id = 'preview-phase-pick';
    pick.setAttribute('aria-labelledby', 'preview-title-pick');
    pick.innerHTML = phaseHeader(
      '01', '挑件', '先确定预算与用途，再配齐八件。原有自动配置、兼容性提醒、询价单与分享图都留在这一段。',
      'preview-title-pick', '现有功能重组', false
    );

    var build = doc.createElement('section');
    build.className = 'preview-phase';
    build.id = 'preview-phase-build';
    build.setAttribute('aria-labelledby', 'preview-title-build');
    build.innerHTML = phaseHeader(
      '02', '装', '从开箱到首次点亮，按顺序做。清单只做当下预览勾选，不采集、不上传，也不会写进正式页面。',
      'preview-title-build', '预览新增', true
    ) + checklistCard('装机顺序清单', 'assembly', [
      ['断电与备件', '拔掉电源，准备十字螺丝刀与扎带；机箱垫软布，确认螺丝盒里有铜柱。'],
      ['先装 CPU', '对齐三角标记，轻放后盖好压板；不触碰触点，散热器螺丝均匀分次拧紧。'],
      ['插内存与硬盘', '内存对准缺口并压到卡扣闭合；M.2 插到底后用螺丝固定，记得揭掉散热贴。'],
      ['主板装进机箱', '先对齐铜柱再轻拧螺丝，按对角顺序逐步收紧；装不进去时停止，不要硬压。'],
      ['装散热与风扇', '确认散热器保护膜已撕，风扇插对接口；水冷按说明书安装，不自行拆冷排。'],
      ['装显卡', '插到底并听到卡扣声，按显卡要求接供电；较重显卡使用支架，避免拉弯主板。'],
      ['接电源与理线', '接好 24pin、CPU 与显卡供电，再整理线材；所有接头插紧，风扇先不要通电。'],
      ['首次点亮', '先裸机或开放机箱短接 POWER；确认风扇、画面与启动提示，无画面立即断电排查。']
    ]) + '<p class="preview-note"><strong>安全底线：</strong>不确定接口、螺丝孔位或铜柱位置时先查主板与机箱说明书；插不进去不要硬用力，装好后通电前再检查一遍供电接头。</p>';

    var tune = doc.createElement('section');
    tune.className = 'preview-phase';
    tune.id = 'preview-phase-tune';
    tune.setAttribute('aria-labelledby', 'preview-title-tune');
    tune.innerHTML = phaseHeader(
      '03', '调', '先核电源与档位，再做首次开机检查。这里只保留稳定、通用的检查项，不展开超频教学。',
      'preview-title-tune', '现有工具 + 预览新增', true
    ) + '<div class="preview-tune-grid"><div class="preview-tool-slot"></div><div class="preview-tune-side"></div></div>';

    root.replaceChildren(pick, build, tune);
    pick.appendChild(step1);
    pick.appendChild(step2);
    tune.querySelector('.preview-tool-slot').appendChild(step3);
    tune.querySelector('.preview-tune-side').insertAdjacentHTML(
      'beforeend',
      checklistCard('首次开机检查', 'tune', [
        ['进 BIOS 看识别', '确认 CPU、内存和系统盘都被识别到；看不到硬件时先断电重插，再查手册。'],
        ['内存先跑默认', '先用默认频率开机；稳定后再按需开启 XMP / EXPO，不把“能点亮”当成已经稳定。'],
        ['确认启动盘', '安装系统前核对硬盘、引导模式与启动顺序；已有系统的机器不要随意改模式。'],
        ['装必要驱动', '优先主板芯片组、显卡、网卡与声卡驱动；不用一次安装来路不明的“全家桶”。'],
        ['看风扇与温度', '确认各风扇转动、散热器贴合，待机与负载下持续观察温度，异常升温就停机检查。'],
        ['保存与备份', '设置稳定后保存 BIOS，重要文件及时备份；保留一份硬件清单，后续维护更方便。']
      ])
    );

    tune.querySelector('.preview-tune-side').insertAdjacentHTML(
      'beforeend',
      '<p class="preview-note"><strong>先稳定，再折腾：</strong>首次开机不急着超频。先把识别、散热、驱动与备份做好，出现问题更容易定位。</p>'
    );

    var current = 'pick';
    var manualScrollUntil = 0;
    function setActive(name, notify) {
      if (!phaseNames[name]) name = 'pick';
      current = name;
      status.textContent = '当前：' + phaseNames[name];
      if (notify !== false) manualScrollUntil = Date.now() + 1000;
      nav.querySelectorAll('[data-phase]').forEach(function (button) {
        var on = button.getAttribute('data-phase') === name;
        button.classList.toggle('is-on', on);
        if (on) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      if (notify !== false) {
        window.parent.postMessage({ type: 'build-wizard-preview', phase: name }, '*');
      }
    }

    function openStep(n) {
      [step1, step2, step3].forEach(function (step) {
        step.open = Number(step.getAttribute('data-wz-step')) === n;
      });
    }

    nav.addEventListener('click', function (event) {
      var button = event.target.closest('[data-phase]');
      if (!button) return;
      var name = button.getAttribute('data-phase');
      setActive(name);
      if (name === 'pick') openStep(1);
      if (name === 'build') [step1, step2, step3].forEach(function (step) { step.open = false; });
      if (name === 'tune') openStep(3);
      var phase = doc.getElementById('preview-phase-' + name);
      if (phase) {
        phase.scrollIntoView({ behavior: 'smooth', block: 'start' });
        var heading = phase.querySelector('.preview-phase__title');
        if (heading) heading.focus({ preventScroll: true });
      }
    });

    [step1, step2, step3].forEach(function (step) {
      step.addEventListener('toggle', function () {
        if (!step.open) return;
        setActive(Number(step.getAttribute('data-wz-step')) === 3 ? 'tune' : 'pick');
      });
    });

    doc.addEventListener('click', function (event) {
      var go = event.target.closest('[data-wz-go]');
      if (go) setActive(Number(go.getAttribute('data-wz-go')) === 3 ? 'tune' : 'pick');
      var reset = event.target.closest('[data-check-reset]');
      if (!reset) return;
      var card = reset.closest('[data-check-card]');
      if (!card) return;
      card.querySelectorAll('[data-check-item]').forEach(function (input) { input.checked = false; });
      updateProgress(card);
    });

    doc.addEventListener('change', function (event) {
      if (!event.target.matches('[data-check-item]')) return;
      updateProgress(event.target.closest('[data-check-card]'));
    });

    function updateProgress(card) {
      if (!card) return;
      var inputs = Array.prototype.slice.call(card.querySelectorAll('[data-check-item]'));
      var done = inputs.filter(function (input) { return input.checked; }).length;
      var out = card.querySelector('.preview-progress');
      if (out) out.textContent = done + ' / ' + inputs.length + ' 已完成';
    }

    function syncFromHash() {
      var params = new URLSearchParams(String(frame.contentWindow.location.hash || '').replace(/^#/, ''));
      var n = Number(params.get('s') || 0);
      if (n === 1 || n === 2) setActive('pick');
      if (n === 3) setActive('tune');
    }
    frame.contentWindow.addEventListener('hashchange', syncFromHash);
    syncFromHash();
    setActive('pick');

    /* 用“离当前阅读带最近的阶段”判断进度，避免长大章节在
       IntersectionObserver 里按整段高度算比例时互相抢状态。 */
    var scrollScheduled = false;
    function syncScrollPhase() {
      scrollScheduled = false;
      if (Date.now() < manualScrollUntil) return;
      var anchor = (frame.contentWindow.innerHeight || 800) * 0.18;
      var nearest = current;
      var nearestDistance = Infinity;
      [pick, build, tune].forEach(function (phase) {
        var distance = Math.abs(phase.getBoundingClientRect().top - anchor);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = phase.id.replace('preview-phase-', '');
        }
      });
      setActive(nearest, false);
    }
    frame.contentWindow.addEventListener('scroll', function () {
      if (scrollScheduled) return;
      scrollScheduled = true;
      frame.contentWindow.requestAnimationFrame(syncScrollPhase);
    }, { passive: true });
    syncScrollPhase();

    doc.body.setAttribute('data-preview-ready', 'true');
  }

  frame.addEventListener('load', applyPreview);
  if (frame.contentDocument && frame.contentDocument.readyState === 'complete') applyPreview();
})();
