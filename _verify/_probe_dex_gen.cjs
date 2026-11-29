/* 分世代图鉴分页探针（2026-11-11，通用版）
 * 用法：node _verify/_probe_dex_gen.cjs <gen> <只数> <首只全国编号>
 *   例：node _verify/_probe_dex_gen.cjs 2 100 152
 *        node _verify/_probe_dex_gen.cjs 3 135 252
 * 为什么单独一个：GEN 1 那套断言全在 /dex/ 上，iframe 换页会串数据；
 * 这里只管「每代开出来后分页 / 末页机身高度 / 专属属性筛选」这几件事。
 * 参数里只要给世代号、只数、首只编号，页数和末页位置自己算。
 * 注意：PAGE 是模板字符串，里面不能写正则反斜杠（\. \/ \s 会被吃掉），只用字符串比较。
 * 失败退出码 1。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';

const gen = Number(process.argv[2] || 2);
const count = Number(process.argv[3] || 100);
const firstNo = Number(process.argv[4] || 152);
const dir = gen === 1 ? '' : 'gen' + gen + '/';

const pad3 = (n) => String(n).padStart(3, '0');   // 1000+ 是四位，不能截断

const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{width:1280px;height:1200px;border:0}</style>
<script>localStorage.setItem('gba-palette','mustard');localStorage.setItem('gba-theme','light');</script>
<iframe id="f" src="dex/${dir}index.html"></iframe><pre id="out"></pre>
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
  function activeCells() {
    var grid = d.getElementById('dex-global-grid').hidden ? d.getElementById('dex-grid') : d.getElementById('dex-global-grid');
    return [].slice.call(grid.querySelectorAll(':scope > li'));
  }
  function shown() { return activeCells().filter(function (li) { return !li.hidden; }); }
  function txt(el) { return (el && el.textContent || '').trim(); }
  function pdexH() { return Math.round(d.querySelector('.pdex').getBoundingClientRect().height); }
  /* 页面已支持宽屏 10 列：页数和末页位置按实际网格列数计算。 */
  var tplCols = w.getComputedStyle(d.getElementById('dex-grid')).gridTemplateColumns;
  var colN = tplCols && tplCols !== 'none' ? tplCols.trim().split(' ').filter(Boolean).length : 9;
  var per = colN * 3;
  var pageN = Math.ceil(${count} / per);
  var lastCount = ${count} - per * (pageN - 1);
  var lastFirstNo = ${firstNo} + per * (pageN - 1);
  var noText = function (n) { return 'No.' + String(n).padStart(3, '0'); };
  async function waitGlobal() {
    var grid = d.getElementById('dex-global-grid');
    for (var i = 0; i < 120; i++) {
      if (!grid.hidden && grid.children.length === 1025 && grid.getAttribute('aria-busy') !== 'true') return;
      await new Promise(function (r) { setTimeout(r, 25); });
    }
    throw new Error('全代索引等待超时：' + grid.children.length + ' / busy=' + grid.getAttribute('aria-busy'));
  }

  ok('列表共 ${count} 只', cells().length === ${count}, cells().length);
  ok('首屏 ' + per + ' 只（' + colN + ' 列 × 3 行）', shown().length === per, shown().length);
  ok('第一只是 ' + noText(${firstNo}), txt(shown()[0].querySelector('.dex-cell__no')) === noText(${firstNo}),
    txt(shown()[0].querySelector('.dex-cell__no')));
  var pageBtns = [].slice.call(d.querySelectorAll('#dex-pager button[data-p]'))
    .filter(function (b) { return b.getAttribute('data-p') !== 'prev' && b.getAttribute('data-p') !== 'next'; });
  ok('分 ' + pageN + ' 页（${count} / ' + per + '）', pageBtns.length === pageN, pageBtns.length);

  var h1 = pdexH();
  pageBtns[pageN - 1].click();
  ok('末页 ' + lastCount + ' 只', shown().length === lastCount, shown().length);
  ok('末页从 ' + noText(lastFirstNo) + ' 开始', txt(shown()[0].querySelector('.dex-cell__no')) === noText(lastFirstNo),
    txt(shown()[0].querySelector('.dex-cell__no')));
  ok('末页时下一页禁用', d.querySelector('[data-dex-page="next"]').disabled === true);
  if (lastCount < per) {
    ok('末页与首页机身同高', Math.abs(pdexH() - h1) <= 1, h1 + ' vs ' + pdexH());
  }

  ok('机身印 GEN ${gen}', txt(d.querySelector('.pdex__brand')).indexOf('GEN ${gen}') >= 0,
    txt(d.querySelector('.pdex__brand')));

  /* 属性按钮固定全 18 类：即使 GEN 1 本代没有钢 / 恶，也应能跨代筛选。 */
  var steel = d.querySelector('#dex-filter [data-type="steel"]');
  var dark = d.querySelector('#dex-filter [data-type="dark"]');
  var typeCount = d.querySelectorAll('#dex-filter [data-type]:not([data-type=""])').length;
  ok('筛选条覆盖全 18 类', typeCount === 18, typeCount);
  ok('GEN ${gen} 也有钢属性筛选', !!steel);
  ok('GEN ${gen} 也有恶属性筛选', !!dark);
  steel.click();
  await waitGlobal();
  var steelAll = activeCells().filter(function (li) {
    return (li.getAttribute('data-types') || '').split(',').indexOf('steel') >= 0;
  });
  ok('筛钢属性按全代计算且计数一致', shown().length > 0 && steelAll.length > 0 &&
    Number(txt(d.getElementById('dex-count')).replace(/[^0-9]/g, '')) === steelAll.length,
    shown().length + ' / ' + steelAll.length + ' / ' + txt(d.getElementById('dex-count')));
  ok('钢属性筛选写入 URL', new URL(w.location.href).searchParams.get('type') === 'steel', w.location.search);
  d.querySelector('#dex-filter [data-type=""]').click();
  ok('清属性后回本代 ${count} 只清单', cells().length === ${count} && shown().length === per, shown().length);

  // 任意世代都能搜到全代末只；清空后回本代。
  var q = d.getElementById('dex-q');
  q.value = '桃歹郎';
  q.dispatchEvent(new w.Event('input'));
  await waitGlobal();
  ok('GEN ${gen} 页跨代搜到 No.1025', shown().length === 1 && txt(shown()[0].querySelector('.dex-cell__no')) === 'No.1025',
    shown().length && txt(shown()[0].querySelector('.dex-cell__no')));
  ok('跨代搜索写入 q', new URL(w.location.href).searchParams.get('q') === '桃歹郎', w.location.search);
  q.value = '';
  q.dispatchEvent(new w.Event('input'));
  ok('清搜索后回本代 ${count} 只清单', shown().length === per, shown().length);

  ok('没有横向溢出', d.documentElement.scrollWidth <= 1280 + 1, d.documentElement.scrollWidth);
  } catch (err) {
    log.push('FAIL 脚本异常 :: ' + (err && err.message));
  }
  document.getElementById('out').textContent = 'RESULT ' + JSON.stringify(log);
}
f.addEventListener('load', run);
setTimeout(run, 1200);
setTimeout(run, 3000);
</script>`;

const stamp = Date.now();
const fname = '__probe_dex_g' + gen + '_' + stamp + '.html';
const dst = path.join(DIST, fname);
fs.writeFileSync(dst, PAGE, 'utf8');

let log = [];
try {
  const dom = execFileSync(CHROME, ['--headless', '--disable-gpu', '--virtual-time-budget=6000',
    '--window-size=1300,1220', '--dump-dom', BASE + '/' + fname],
  { encoding: 'utf8' });
  const m = /RESULT (\[[\s\S]*?\])<\/pre>/.exec(dom);
  if (!m) {
    console.log('没拿到探针结果（dom ' + dom.length + ' 字节）');
    process.exitCode = 1;
  } else log = JSON.parse(m[1]);
} finally {
  try { fs.unlinkSync(dst); } catch (e) {}
}

const fails = log.filter((l) => l.indexOf('OK   ') !== 0);
log.forEach((l) => console.log(l));
console.log('第 ' + gen + ' 世代图鉴探针：通过 ' + (log.length - fails.length) + ' 条 / 失败 ' + fails.length + ' 条');
if (fails.length) process.exitCode = 1;
