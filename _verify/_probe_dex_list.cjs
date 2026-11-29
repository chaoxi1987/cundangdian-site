/* 宝可梦图鉴 /dex/ 的交互探针（2026-11-11）
 * 用法：node _verify/_probe_dex_list.cjs
 * 覆盖：分页（每页 24 / 7 页）、翻页、搜索、属性筛选、世代卡片、
 *       详情页机身按键（← 上一只 / → 下一只 / B 返回）、首页入口。
 * 失败退出码 1（跟 check.cjs 的汇总器分开，单独跑）。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';

const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{width:1280px;height:1200px;border:0}</style>
<script>localStorage.setItem('gba-palette','mustard');localStorage.setItem('gba-theme','light');</script>
<iframe id="f" src="dex/index.html"></iframe><pre id="out"></pre>
<script>
var f = document.getElementById('f');
var done = false;
async function run() {
  if (done) return;
  var d = f.contentDocument;
  if (!d || !d.getElementById('dex-grid')) return;
  done = true;
  try {
  var w = f.contentWindow;
  var log = [];
  function ok(name, cond, extra) {
    log.push((cond ? 'OK   ' : 'FAIL ') + name + (extra ? ' :: ' + extra : ''));
    document.getElementById('out').textContent = 'RESULT ' + JSON.stringify(log);
    return cond;
  }
  function cells() { return [].slice.call(d.querySelectorAll('#dex-grid > li')); }
  /* 搜索 / 属性激活后活动网格会切到 #dex-global-grid，不能再写死本代网格。 */
  function activeCells() {
    var grid = d.getElementById('dex-global-grid').hidden ? d.getElementById('dex-grid') : d.getElementById('dex-global-grid');
    return [].slice.call(grid.querySelectorAll(':scope > li'));
  }
  function shown() { return activeCells().filter(function (li) { return !li.hidden; }); }
  function txt(el) { return (el && el.textContent || '').trim(); }
  async function waitGlobal() {
    var grid = d.getElementById('dex-global-grid');
    for (var i = 0; i < 120; i++) {
      if (!grid.hidden && grid.children.length === 1025 && grid.getAttribute('aria-busy') !== 'true') return;
      await new Promise(function (r) { setTimeout(r, 25); });
    }
    throw new Error('全代索引等待超时：' + grid.children.length + ' / busy=' + grid.getAttribute('aria-busy'));
  }

  /* 2026-11-28：宽屏布局已改为 10 列，不能继续写死 27 只。
     页数、第二页首只、末页数量全部按浏览器实际列数算。 */
  var tplCols = w.getComputedStyle(d.getElementById('dex-grid')).gridTemplateColumns;
  var colN = tplCols && tplCols !== 'none' ? tplCols.trim().split(' ').filter(Boolean).length : 9;
  var per = colN * 3;
  var pageN = Math.ceil(151 / per);
  var lastN = 151 - per * (pageN - 1);
  var lastFirst = 1 + per * (pageN - 1);
  var noText = function (n) { return 'No.' + String(n).padStart(3, '0'); };

  // 1) 首屏：每页 = 实际列数 × 3 行，GEN 1 共 151 只
  ok('首屏显示 ' + per + ' 只（' + colN + ' 列 × 3 行）', shown().length === per, shown().length);
  ok('总只数 151', cells().length === 151, cells().length);
  var pagerBtns = [].slice.call(d.querySelectorAll('#dex-pager button'));
  ok('分页按钮数 = ' + pageN + ' 页 + 前后', pagerBtns.length === pageN + 2, pagerBtns.length);
  ok('当前页高亮第 1 页', /aria-current="page"[^>]*>1</.test(d.getElementById('dex-pager').innerHTML));
  ok('只有第一页的 001 可见', shown()[0].getAttribute('data-name').indexOf('001') >= 0);

  // 2) 点「下一页」：换成第 28 或实际第二只开始
  d.querySelector('#dex-pager [data-p="next"]').click();
  ok('翻页后仍是 ' + per + ' 只', shown().length === per, shown().length);
  ok('第 2 页从 ' + noText(1 + per) + ' 开始', txt(shown()[0].querySelector('.dex-cell__no')) === noText(1 + per),
    txt(shown()[0].querySelector('.dex-cell__no')));
  ok('页码信息同步', txt(d.querySelector('.dex-pager__info')).indexOf('第 2 / ' + pageN + ' 页') >= 0, txt(d.querySelector('.dex-pager__info')));

  // 3) 机身十字键 → 上一页
  var padPrev = d.querySelector('[data-dex-page="prev"]');
  ok('机身十字键有上一页按钮', !!padPrev);
  padPrev.click();
  ok('十字键回到第 1 页', txt(shown()[0].querySelector('.dex-cell__no')) === 'No.001');
  ok('第 1 页时上一页禁用', padPrev.disabled === true);

  // 4) 末页：点最后一个页码按钮
  var lastBtn = d.querySelector('#dex-pager [data-p="' + pageN + '"]');
  lastBtn.click();
  ok('末页 ' + lastN + ' 只', shown().length === lastN, shown().length);
  ok('末页从 ' + noText(lastFirst) + ' 开始', txt(shown()[0].querySelector('.dex-cell__no')) === noText(lastFirst),
    txt(shown()[0].querySelector('.dex-cell__no')));
  ok('末页时下一页禁用', d.querySelector('[data-dex-page="next"]').disabled === true);

  // 5) 属性筛选：激活后查全九代，而不只是本代的火属性
  var fireBtn = d.querySelector('#dex-filter [data-type="fire"]');
  fireBtn.click();
  await waitGlobal();
  var fireAll = activeCells().filter(function (li) { return (li.getAttribute('data-types') || '').indexOf('fire') >= 0; });
  ok('筛选火属性后回到第 1 页', txt(shown()[0].querySelector('.dex-cell__no')) === 'No.004',
    txt(shown()[0].querySelector('.dex-cell__no')));
  ok('火属性总数按全代 1025 只计算', fireAll.length > 20 && Number(txt(d.getElementById('dex-count')).replace(/[^0-9]/g, '')) === fireAll.length,
    txt(d.getElementById('dex-count')) + ' vs ' + fireAll.length);
  ok('筛选后每页仍不超过 ' + per, shown().length <= per, shown().length);
  ok('属性筛选写入 URL', new URL(w.location.href).searchParams.get('type') === 'fire' &&
    !(new URL(w.location.href).searchParams.has('page')), w.location.search);

  // 6) 搜索（先点「全部」把属性筛选清掉，否则火龙以外都搜不到）
  d.querySelector('#dex-filter [data-type=""]').click();
  ok('清掉筛选后恢复 ' + per + ' 只', shown().length === per, shown().length);
  var q = d.getElementById('dex-q');
  q.value = '皮卡丘';
  q.dispatchEvent(new w.Event('input'));
  await waitGlobal();
  ok('搜「皮卡丘」命中 1 只', shown().length === 1, shown().length);
  ok('命中的是 No.025', txt(shown()[0].querySelector('.dex-cell__no')) === 'No.025');
  ok('关键词写入 URL', new URL(w.location.href).searchParams.get('q') === '皮卡丘', w.location.search);
  q.value = 'zzz';
  q.dispatchEvent(new w.Event('input'));
  await waitGlobal();
  ok('搜不到时出空状态', d.getElementById('dex-empty').hidden === false);
  q.value = '';
  q.dispatchEvent(new w.Event('input'));
  ok('清空搜索回到 ' + per + ' 只', shown().length === per, shown().length);

  // 6b) 跨代与 URL 恢复：本代页必须能搜到第九代，刷新后仍保持查询。
  q.value = '桃歹郎';
  q.dispatchEvent(new w.Event('input'));
  await waitGlobal();
  ok('GEN 1 页能跨代搜到 No.1025', shown().length === 1 && txt(shown()[0].querySelector('.dex-cell__no')) === 'No.1025',
    shown().length && txt(shown()[0].querySelector('.dex-cell__no')));
  ok('No.1025 链接指向 gen9', (shown()[0].querySelector('a').getAttribute('href') || '').indexOf('gen9/1025/') >= 0,
    shown()[0].querySelector('a').getAttribute('href'));
  var restoredUrl = w.location.href;
  await new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { reject(new Error('刷新恢复超时')); }, 5000);
    f.addEventListener('load', function onLoad() {
      clearTimeout(timer); f.removeEventListener('load', onLoad); resolve();
    });
    f.src = restoredUrl;
  });
  d = f.contentDocument;
  w = f.contentWindow;
  q = d.getElementById('dex-q');
  await waitGlobal();
  ok('刷新后恢复关键词和结果', d.getElementById('dex-q').value === '桃歹郎' && shown().length === 1 &&
    txt(shown()[0].querySelector('.dex-cell__no')) === 'No.1025', w.location.search + ' / ' + shown().length);

  // 6c) 浏览器返回恢复：属性筛选是 pushState，返回后只保留关键词。
  d.querySelector('#dex-filter [data-type="ghost"]').click();
  await waitGlobal();
  ok('桃歹郎同时匹配幽灵属性', shown().length === 1 && txt(shown()[0].querySelector('.dex-cell__no')) === 'No.1025');
  ok('关键词与属性同时写入 URL', new URL(w.location.href).searchParams.get('q') === '桃歹郎' &&
    new URL(w.location.href).searchParams.get('type') === 'ghost', w.location.search);
  await new Promise(function (resolve) {
    w.addEventListener('popstate', function onPop() { w.removeEventListener('popstate', onPop); resolve(); }, { once: true });
    w.history.back();
  });
  await waitGlobal();
  ok('浏览器返回后移除属性但保留关键词', d.getElementById('dex-q').value === '桃歹郎' &&
    !(new URL(w.location.href).searchParams.has('type')) && shown().length === 1,
    w.location.search + ' / ' + shown().length);
  q.value = '';
  q.dispatchEvent(new w.Event('input'));
  ok('清空全部查询后回本代静态网格', shown().length === per && d.getElementById('dex-global-grid').hidden, shown().length);

  // 6d) 手机底栏：图鉴列表页原地聚焦图鉴搜索，不跳全站搜索。
  var listPath = w.location.pathname;
  d.querySelector('[data-focus-search]').click();
  await new Promise(function (r) { setTimeout(r, 180); });
  ok('底栏搜索原地聚焦图鉴框', w.document.activeElement === d.getElementById('dex-q') && w.location.pathname === listPath,
    w.location.pathname + ' / active=' + (w.document.activeElement && w.document.activeElement.id));
  d.getElementById('dex-q').blur();

  // 7) 世代卡片：9 张，全国图鉴九代全部收录可点
  var gens = [].slice.call(d.querySelectorAll('.dex-gen'));
  ok('世代卡片 9 张', gens.length === 9, gens.length);
  ok('GEN 1-9 全是链接', d.querySelectorAll('a.dex-gen').length === 9, d.querySelectorAll('a.dex-gen').length);
  ok('GEN 1 写了 151 只', /151 只/.test(txt(gens[0])), txt(gens[0]));
  ok('GEN 2 写了 100 只', /100 只/.test(txt(gens[1])), txt(gens[1]));
  ok('GEN 2 卡片指向 gen2/', (gens[1].getAttribute('href') || '').indexOf('gen2') >= 0, gens[1].getAttribute('href'));
  ok('GEN 3 写了 135 只', /135 只/.test(txt(gens[2])), txt(gens[2]));
  ok('GEN 3 卡片指向 gen3/', (gens[2].getAttribute('href') || '').indexOf('gen3') >= 0, gens[2].getAttribute('href'));
  ok('GEN 4 写了 107 只', /107 只/.test(txt(gens[3])), txt(gens[3]));
  ok('GEN 4 卡片指向 gen4/', (gens[3].getAttribute('href') || '').indexOf('gen4') >= 0, gens[3].getAttribute('href'));
  ok('GEN 5 写了 156 只', /156 只/.test(txt(gens[4])), txt(gens[4]));
  ok('GEN 5 卡片指向 gen5/', (gens[4].getAttribute('href') || '').indexOf('gen5') >= 0, gens[4].getAttribute('href'));
  ok('GEN 6 写了 72 只', /72 只/.test(txt(gens[5])), txt(gens[5]));
  ok('GEN 6 卡片指向 gen6/', (gens[5].getAttribute('href') || '').indexOf('gen6') >= 0, gens[5].getAttribute('href'));
  ok('GEN 7 写了 88 只', /88 只/.test(txt(gens[6])), txt(gens[6]));
  ok('GEN 7 卡片指向 gen7/', (gens[6].getAttribute('href') || '').indexOf('gen7') >= 0, gens[6].getAttribute('href'));
  ok('GEN 8 写了 96 只', /96 只/.test(txt(gens[7])), txt(gens[7]));
  ok('GEN 8 卡片指向 gen8/', (gens[7].getAttribute('href') || '').indexOf('gen8') >= 0, gens[7].getAttribute('href'));
  ok('GEN 9 写了 120 只', /120 只/.test(txt(gens[8])), txt(gens[8]));
  ok('GEN 9 卡片指向 gen9/', (gens[8].getAttribute('href') || '').indexOf('gen9') >= 0, gens[8].getAttribute('href'));
  ok('九代全收录，没有待补卡', d.querySelectorAll('.dex-gen.is-todo').length === 0, d.querySelectorAll('.dex-gen.is-todo').length);

  // 8) 列表页机身 B 键 → 图鉴首页（站长 2026-11-11：不是回站内工具页）
  var listB = d.querySelector('.pdex__pad .pdex__key--b');
  /* 这个文件里 PAGE 是模板字符串，反斜杠会被当成转义吃掉（\. 变 . 、\/ 变 /），
     在模板字符串里写正则会把正则截断成语法错误、整段脚本不执行。一律只比字符串。 */
  var bHref = (listB && listB.getAttribute('href')) || '';
  ok('列表页 B 键指向图鉴首页', bHref === './' || bHref === './index.html', bHref);
  ok('列表页 B 键有 data-dex-home', !!listB && listB.hasAttribute('data-dex-home'));

  // 9) 机身高度不随页数变（站长：翻到后面只剩 7 只，整个图鉴就缩小了）
  function pdexH() { return Math.round(d.querySelector('.pdex').getBoundingClientRect().height); }
  d.querySelector('#dex-pager [data-p="1"]').click();
  var h1 = pdexH();
  d.querySelector('#dex-pager [data-p="' + pageN + '"]').click();
  var hLast = pdexH();
  ok('第 1 页与末页机身同高', Math.abs(h1 - hLast) <= 1, h1 + ' vs ' + hLast);
  ok('末页仍显示 ' + lastN + ' 只', shown().length === lastN, shown().length);
  var gStyle = d.getElementById('dex-grid').getAttribute('style') || '';
  ok('grid 设了 min-height 撑住高度', gStyle.indexOf('min-height') >= 0 && gStyle.indexOf('px') > 0, gStyle);

  // 10) B 键从第 7 页回首页：回第 1 页 + 清筛选 + 高度不变
  var ev = new w.MouseEvent('click', { bubbles: true, cancelable: true });
  listB.dispatchEvent(ev);
  ok('B 键回第 1 页', txt(shown()[0].querySelector('.dex-cell__no')) === 'No.001', txt(shown()[0].querySelector('.dex-cell__no')));
  ok('B 键没真的跳走（原地重置）', f.contentWindow.location.pathname.indexOf('dex') >= 0);
  ok('B 键后机身高度不变', Math.abs(pdexH() - h1) <= 1, pdexH() + ' vs ' + h1);

  // 11) 按键尺寸（2026-11-11 方案 F「真机还原」：十字键 96 / B 键 56×56 圆键 / 底条 ≥124）
  var dpad = d.querySelector('.pdex__dpad').getBoundingClientRect();
  var bkey = listB.getBoundingClientRect();
  ok('十字键放大到 96px', Math.round(dpad.width) === 96 && Math.round(dpad.height) === 96, Math.round(dpad.width) + '×' + Math.round(dpad.height));
  ok('B 键是 56×56 圆键', Math.round(bkey.width) === 56 && Math.round(bkey.height) === 56, Math.round(bkey.width) + '×' + Math.round(bkey.height));
  ok('底条高度 ≥ 124', Math.round(d.querySelector('.pdex__pad').getBoundingClientRect().height) >= 124,
    Math.round(d.querySelector('.pdex__pad').getBoundingClientRect().height));
  ok('右翼喇叭网 16 孔', d.querySelectorAll('.pdex__kbd i').length === 16, d.querySelectorAll('.pdex__kbd i').length);

  // 12) 「返回上一页」键（站长：只有回图鉴首页，没有返回上一页）
  /* 2026-11-11 方案 F：键面改成真机的「←」记号，中文说明降成键下丝印，
     所以不能再查键面文字，改查 aria-label + 键下丝印两处。 */
  var back = d.querySelector('.pdex__pad .pdex__key--back');
  var backSilk = back && back.parentNode ? txt(back.parentNode) : '';
  ok('列表页有返回上一页键', !!back && (back.getAttribute('aria-label') || '').indexOf('返回上一页') >= 0, back && back.getAttribute('aria-label'));
  ok('返回上一页键下有中文丝印', !!back && backSilk.indexOf('返回上一页') >= 0, backSilk);
  ok('返回上一页键带 data-dex-back', !!back && back.hasAttribute('data-dex-back'));
  ok('返回上一页键有 aria-label', !!back && !!back.getAttribute('aria-label'), back && back.getAttribute('aria-label'));
  var padEl = d.querySelector('.pdex__pad');
  ok('按键区没横向溢出', padEl.scrollWidth <= Math.ceil(padEl.getBoundingClientRect().width) + 1,
    padEl.scrollWidth + ' / ' + Math.round(padEl.getBoundingClientRect().width));

  document.getElementById('out').textContent = 'RESULT ' + JSON.stringify(log);
  } catch (err) {
    log.push('FAIL 脚本异常 :: ' + (err && err.message));
    document.getElementById('out').textContent = 'RESULT ' + JSON.stringify(log);
  }
}
f.addEventListener('load', run);
setTimeout(run, 1200);
setTimeout(run, 3000);
</script>`;

/* 文件名每次都不一样：headless 对同名本地页会拿上一版缓存，查到了就一直是旧 DOM */
const stamp = Date.now();
const dst = path.join(DIST, '__probe_dex_list_' + stamp + '.html');
fs.writeFileSync(dst, PAGE, 'utf8');

let log = [];
try {
  const dom = execFileSync(CHROME, ['--headless', '--disable-gpu', '--virtual-time-budget=6000',
    '--window-size=1300,1220', '--dump-dom',
    /* 加时间戳绕开 headless 的缓存：同名文件第二次跑会拿到上一版 */
    BASE + '/__probe_dex_list_' + stamp + '.html'], { encoding: 'utf8' });
  const m = /RESULT (\[[\s\S]*?\])<\/pre>/.exec(dom);
  if (!m) {
    console.log('没拿到探针结果（dom ' + dom.length + ' 字节，含 RESULT？' + (dom.indexOf('RESULT') >= 0) + '）');
    const k = dom.indexOf('RESULT');
    if (k >= 0) console.log(JSON.stringify(dom.slice(k, k + 200)));
    process.exitCode = 1;
  }
  else log = JSON.parse(m[1]);
} finally {
  try { fs.unlinkSync(dst); } catch (e) {}
}

/* ---- 详情页：机身按键全是真链接 ---- */
function detailCheck(page, expect) {
  const h = path.join(DIST, page, 'index.html');
  const html = fs.readFileSync(h, 'utf8');
  const B = /class="pdex__key pdex__key--b" href="([^"]+)"/.exec(html);
  log.push((B && B[1] === expect.back ? 'OK   ' : 'FAIL ') + page + ' B 键 href=' + (B && B[1]) + '（应为 ' + expect.back + '）');
  /* 站长 2026-11-11：只有「回图鉴首页」，没有「返回上一页」 */
  const BK = /class="pdex__key pdex__key--back" href="([^"]+)"[^>]*data-dex-back/.exec(html);
  log.push((BK && BK[1] === expect.back ? 'OK   ' : 'FAIL ') + page + ' 返回上一页键 href=' + (BK && BK[1]) + '（兜底应为 ' + expect.back + '）');
  log.push((/history\.back\(\)/.test(html) ? 'OK   ' : 'FAIL ') + page + ' 返回上一页键接了 history.back()');
  const arms = [...html.matchAll(/class="pdex__arm pdex__arm--([lr])[^"]*"(?: href="([^"]+)")?/g)]
    .map((x) => ({ dir: x[1], href: x[2] }));
  log.push((arms.length === 2 ? 'OK   ' : 'FAIL ') + page + ' 十字键两臂存在（' + arms.length + '）');
  if (expect.prev) {
    log.push((arms[0] && arms[0].href === expect.prev ? 'OK   ' : 'FAIL ') + page + ' ← href=' + (arms[0] && arms[0].href));
  } else {
    log.push((arms[0] && !arms[0].href && /is-off/.test(html) ? 'OK   ' : 'FAIL ') + page + ' 第一只时 ← 变灰');
  }
  if (expect.next) {
    log.push((arms[1] && arms[1].href === expect.next ? 'OK   ' : 'FAIL ') + page + ' → href=' + (arms[1] && arms[1].href));
  }
  /* 2026-11-11 方案 F：飘在红壳上的整行说明没了，改成键下丝印（.pdex__silk）。 */
  log.push((/_silk">([^<]+)</.test(html) ? 'OK   ' : 'FAIL ') + page + ' 有键下丝印文字');
}
/* ---- GEN 2（/dex/gen2/）：目录深一层，路径和翻页都不能串回 GEN 1 ---- */
const g2list = fs.readFileSync(path.join(DIST, 'dex/gen2/index.html'), 'utf8');
const g2n = (g2list.match(/<li data-name=/g) || []).length;
log.push((g2n === 100 ? 'OK   ' : 'FAIL ') + 'GEN 2 列表 100 只（' + g2n + '）');
log.push((/class="dex-gen__region">城都/.test(g2list) ? 'OK   ' : 'FAIL ') + 'GEN 2 列表页写了城都');
log.push((/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(g2list) ? 'OK   ' : 'FAIL ') + 'GEN 2 列表页 CSS 走两层相对路径');
log.push((/href="\.\.\/\.\.\/dex\/index\.html">宝可梦图鉴/.test(g2list) ? 'OK   ' : 'FAIL ') + 'GEN 2 面包屑能退回图鉴首页');
log.push((/POKéDEX <b>GEN 2/.test(g2list) ? 'OK   ' : 'FAIL ') + 'GEN 2 机身印 GEN 2');

detailCheck('dex/001', { back: '../index.html', prev: null, next: '../002/index.html' });
detailCheck('dex/025', { back: '../index.html', prev: '../024/index.html', next: '../026/index.html' });
detailCheck('dex/151', { back: '../index.html', prev: '../150/index.html', next: null });
detailCheck('dex/gen2/152', { back: '../index.html', prev: null, next: '../153/index.html' });
detailCheck('dex/gen2/251', { back: '../index.html', prev: '../250/index.html', next: null });

/* ---- GEN 3（/dex/gen3/）：丰缘 135 只，同样两层目录、翻页只在本代内 ---- */
const g3list = fs.readFileSync(path.join(DIST, 'dex/gen3/index.html'), 'utf8');
const g3n = (g3list.match(/<li data-name=/g) || []).length;
log.push((g3n === 135 ? 'OK   ' : 'FAIL ') + 'GEN 3 列表 135 只（' + g3n + '）');
log.push((/class="dex-gen__region">丰缘/.test(g3list) ? 'OK   ' : 'FAIL ') + 'GEN 3 列表页写了丰缘');
log.push((/POKéDEX <b>GEN 3/.test(g3list) ? 'OK   ' : 'FAIL ') + 'GEN 3 机身印 GEN 3');

detailCheck('dex/gen3/252', { back: '../index.html', prev: null, next: '../253/index.html' });
detailCheck('dex/gen3/386', { back: '../index.html', prev: '../385/index.html', next: null });

/* 跨代进化（回指）：露力丽在丰缘，下一阶玛力露在城都 */
const g3evo = fs.readFileSync(path.join(DIST, 'dex/gen3/298/index.html'), 'utf8');
log.push((g3evo.indexOf('href="../../../dex/gen2/183/index.html"') >= 0 ? 'OK   ' : 'FAIL ') +
  '露力丽进化链指回 GEN 2 的玛力露');
log.push((g3evo.indexOf('../../../dex/gen3/183/') < 0 ? 'OK   ' : 'FAIL ') +
  '露力丽进化链没有错指到 gen3 目录');

/* 跨代进化：太阳伊布（GEN 2）的进化链要指回 GEN 1 的伊布，不能指 /dex/gen2/133/ */
const g2evo = fs.readFileSync(path.join(DIST, 'dex/gen2/196/index.html'), 'utf8');
log.push((g2evo.indexOf('href="../../../dex/133/index.html"') >= 0 ? 'OK   ' : 'FAIL ') +
  '太阳伊布进化链指回 GEN 1 的伊布');
log.push((g2evo.indexOf('../../../dex/gen2/133/') < 0 ? 'OK   ' : 'FAIL ') +
  '进化链没有错指到 gen2 目录');

/* ---- GEN 4（/dex/gen4/）：神奥 107 只，同两层目录 ---- */
const g4list = fs.readFileSync(path.join(DIST, 'dex/gen4/index.html'), 'utf8');
const g4n = (g4list.match(/<li data-name=/g) || []).length;
log.push((g4n === 107 ? 'OK   ' : 'FAIL ') + 'GEN 4 列表 107 只（' + g4n + '）');
log.push((/class="dex-gen__region">神奥/.test(g4list) ? 'OK   ' : 'FAIL ') + 'GEN 4 列表页写了神奥');
log.push((/POKéDEX <b>GEN 4/.test(g4list) ? 'OK   ' : 'FAIL ') + 'GEN 4 机身印 GEN 4');
log.push((/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(g4list) ? 'OK   ' : 'FAIL ') + 'GEN 4 列表页 CSS 走两层相对路径');

detailCheck('dex/gen4/387', { back: '../index.html', prev: null, next: '../388/index.html' });
detailCheck('dex/gen4/493', { back: '../index.html', prev: '../492/index.html', next: null });

/* 跨代进化（GEN 4 新增形态）：叶伊布在神奥，前一阶伊布在关东 */
const g4evo = fs.readFileSync(path.join(DIST, 'dex/gen4/470/index.html'), 'utf8');
log.push((g4evo.indexOf('href="../../../dex/133/index.html"') >= 0 ? 'OK   ' : 'FAIL ') +
  '叶伊布进化链指回 GEN 1 的伊布');
log.push((g4evo.indexOf('../../../dex/gen4/133/') < 0 ? 'OK   ' : 'FAIL ') +
  '叶伊布进化链没有错指到 gen4 目录');
/* 反向：伊布页要能点到神奥的叶伊布 / 冰伊布 */
const g1eevee = fs.readFileSync(path.join(DIST, 'dex/133/index.html'), 'utf8');
log.push((g1eevee.indexOf('../../dex/gen4/470/index.html') >= 0 ? 'OK   ' : 'FAIL ') +
  '伊布页链到神奥的叶伊布');

/* ---- GEN 5（/dex/gen5/）：合众 156 只，同两层目录 ---- */
const g5list = fs.readFileSync(path.join(DIST, 'dex/gen5/index.html'), 'utf8');
const g5n = (g5list.match(/<li data-name=/g) || []).length;
log.push((g5n === 156 ? 'OK   ' : 'FAIL ') + 'GEN 5 列表 156 只（' + g5n + '）');
log.push((/class="dex-gen__region">合众/.test(g5list) ? 'OK   ' : 'FAIL ') + 'GEN 5 列表页写了合众');
log.push((/POKéDEX <b>GEN 5/.test(g5list) ? 'OK   ' : 'FAIL ') + 'GEN 5 机身印 GEN 5');
log.push((/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(g5list) ? 'OK   ' : 'FAIL ') + 'GEN 5 列表页 CSS 走两层相对路径');

detailCheck('dex/gen5/494', { back: '../index.html', prev: null, next: '../495/index.html' });
detailCheck('dex/gen5/649', { back: '../index.html', prev: '../648/index.html', next: null });

/* GEN 5 没有给老精灵加新形态：前四代页面里不该出现 /dex/gen5/ 的跨代链接 */
const prevPages = [];
['dex', 'dex/gen2', 'dex/gen3', 'dex/gen4'].forEach((dir) => {
  fs.readdirSync(path.join(DIST, dir)).filter((n) => /^\d{3}$/.test(n)).forEach((n) => {
    prevPages.push(dir + '/' + n + '/index.html');
  });
});
const leak = prevPages.filter(p => fs.readFileSync(path.join(DIST, p), 'utf8').indexOf('dex/gen5/') >= 0);
log.push((leak.length === 0 ? 'OK   ' : 'FAIL ') + '前四代页面没有错链到 gen5（GEN 5 无跨代进化）' + (leak.length ? '：' + leak.slice(0,3).join(',') : ''));

/* ---- GEN 6（/dex/gen6/）：卡洛斯 72 只，同两层目录 ---- */
const g6list = fs.readFileSync(path.join(DIST, 'dex/gen6/index.html'), 'utf8');
const g6n = (g6list.match(/<li data-name=/g) || []).length;
log.push((g6n === 72 ? 'OK   ' : 'FAIL ') + 'GEN 6 列表 72 只（' + g6n + '）');
log.push((/class="dex-gen__region">卡洛斯/.test(g6list) ? 'OK   ' : 'FAIL ') + 'GEN 6 列表页写了卡洛斯');
log.push((/POKéDEX <b>GEN 6/.test(g6list) ? 'OK   ' : 'FAIL ') + 'GEN 6 机身印 GEN 6');
log.push((/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(g6list) ? 'OK   ' : 'FAIL ') + 'GEN 6 列表页 CSS 走两层相对路径');

detailCheck('dex/gen6/650', { back: '../index.html', prev: null, next: '../651/index.html' });
detailCheck('dex/gen6/721', { back: '../index.html', prev: '../720/index.html', next: null });

/* GEN 6 唯一的老精灵新形态：仙子伊布 700，伊布家族 9 个文件被 --fix-chains 翻成可点 */
const g6evo = fs.readFileSync(path.join(DIST, 'dex/gen6/700/index.html'), 'utf8');
log.push((g6evo.indexOf('href="../../../dex/133/index.html"') >= 0 ? 'OK   ' : 'FAIL ') +
  '仙子伊布进化链指回 GEN 1 的伊布');
log.push((g6evo.indexOf('../../../dex/gen6/133/') < 0 ? 'OK   ' : 'FAIL ') +
  '仙子伊布进化链没有错指到 gen6 目录');
const g1eevee6 = fs.readFileSync(path.join(DIST, 'dex/133/index.html'), 'utf8');
log.push((g1eevee6.indexOf('../../dex/gen6/700/index.html') >= 0 ? 'OK   ' : 'FAIL ') +
  '伊布页链到卡洛斯的仙子伊布');

/* ---- GEN 7-9：阿罗拉 88 / 伽勒尔 96 / 帕底亚 120 ---- */
[
  { g: 7, dir: 'gen7', n: 88,  region: '阿罗拉', first: 722, last: 809 },
  { g: 8, dir: 'gen8', n: 96,  region: '伽勒尔', first: 810, last: 905 },
  { g: 9, dir: 'gen9', n: 120, region: '帕底亚', first: 906, last: 1025 }
].forEach(function (o) {
  const html = fs.readFileSync(path.join(DIST, 'dex/' + o.dir + '/index.html'), 'utf8');
  const n = (html.match(/<li data-name=/g) || []).length;
  log.push((n === o.n ? 'OK   ' : 'FAIL ') + 'GEN ' + o.g + ' 列表 ' + o.n + ' 只（' + n + '）');
  log.push((html.indexOf('class="dex-gen__region">' + o.region) >= 0 ? 'OK   ' : 'FAIL ') + 'GEN ' + o.g + ' 列表页写了' + o.region);
  log.push((html.indexOf('POKéDEX <b>GEN ' + o.g) >= 0 ? 'OK   ' : 'FAIL ') + 'GEN ' + o.g + ' 机身印 GEN ' + o.g);
  log.push((/href="\.\.\/\.\.\/assets\/css\/dex\.css/.test(html) ? 'OK   ' : 'FAIL ') + 'GEN ' + o.g + ' 列表页 CSS 走两层相对路径');
  detailCheck('dex/' + o.dir + '/' + o.first, { back: '../index.html', prev: null, next: '../' + (o.first + 1) + '/index.html' });
  detailCheck('dex/' + o.dir + '/' + o.last, { back: '../index.html', prev: '../' + (o.last - 1) + '/index.html', next: null });
});

/* 四位编号：目录 / 显示 / 翻页 / 精灵图都不能被 pad3 截断成 000 */
const g9list = fs.readFileSync(path.join(DIST, 'dex/gen9/index.html'), 'utf8');
const d1000 = fs.readFileSync(path.join(DIST, 'dex/gen9/1000/index.html'), 'utf8');
log.push((g9list.indexOf('href="1000/index.html"') >= 0 ? 'OK   ' : 'FAIL ') + '帕底亚列表页有 No.1000 的四位目录');
log.push((g9list.indexOf('href="000/index.html"') < 0 ? 'OK   ' : 'FAIL ') + '帕底亚列表页没有 000/ 截断目录');
log.push((d1000.indexOf('No.1000') >= 0 && d1000.indexOf('No.000') < 0 ? 'OK   ' : 'FAIL ') + 'No.1000 详情页编号没有被截成 No.000');
log.push((d1000.indexOf('assets/img/dex/1000.png') >= 0 ? 'OK   ' : 'FAIL ') + 'No.1000 精灵图是 1000.png');
detailCheck('dex/gen9/1000', { back: '../index.html', prev: '../999/index.html', next: '../1001/index.html' });

/* ---- 首页 / 工具页入口 ---- */
const home = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
log.push((/<a[^>]+class="[^"]*tool-mini[^"]*"[^>]+href="dex\/index\.html"[^>]+>[\s\S]*?宝可梦图鉴/.test(home) ? 'OK   ' : 'FAIL ') + '首页工具区有图鉴入口');
log.push((/宝可梦图鉴/.test(home) ? 'OK   ' : 'FAIL ') + '首页入口写了宝可梦图鉴');
log.push((/title="九代 1025 只宝可梦/.test(home) ? 'OK   ' : 'FAIL ') + '首页图鉴入口简介写了九代 1025 只');

/* GEN 2 也要能从列表页一路点进详情，且详情能回到自己那一代的列表 */
const g2detail = fs.readFileSync(path.join(DIST, 'dex/gen2/152/index.html'), 'utf8');
log.push((/src="\.\.\/\.\.\/\.\.\/assets\/img\/dex\/0152\.png/.test(g2detail) ? 'OK   ' : 'FAIL ') +
  'GEN 2 详情页精灵图三层相对路径正确');
log.push((/href="\.\.\/\.\.\/\.\.\/dex\/gen2\/index\.html">城都/.test(g2detail) ? 'OK   ' : 'FAIL ') +
  'GEN 2 详情页面包屑退回城都列表');

const fails = log.filter((l) => l.indexOf('OK   ') !== 0);
log.forEach((l) => console.log(l));
console.log('图鉴探针：通过 ' + (log.length - fails.length) + ' 条 / 失败 ' + fails.length + ' 条');
if (fails.length) process.exitCode = 1;
