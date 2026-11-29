/* 只读探针（2026-11-13，v5 改版验收）：
   两个宽度渲染 PC 史低清单页，读 hero 卡 / mcard 手机卡 / 表格的真实 DOM 与计算样式。
   为什么不用截图：当前模型不能看图、本机也没配视觉服务，拿可核对的文字证据。 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const url = process.argv[2] || '/week/pc/index.html';

const PAGE = `<!doctype html><meta charset="utf-8"><title>pending</title>
<style>body{margin:0}iframe{border:0;display:block}</style>
<script>
localStorage.setItem('gba-theme','light');
localStorage.setItem('gba-palette','indigo');
localStorage.setItem('gba-motion','off');
</script>
<iframe id="a" src="${url}" width="1440" height="900"></iframe>
<iframe id="b" src="${url}" width="390" height="800"></iframe>
<script>
function read(f){
  var d = f.contentDocument, w = f.contentWindow;
  function vis(el){ if(!el) return false; var b = el.getBoundingClientRect(); return b.width>0 && b.height>0; }
  /* hero 限免卡 */
  var heroes = [].map.call(d.querySelectorAll('.deal-hero__item'), function(c){
    var img = c.querySelector('img'), letter = c.querySelector('.deal-hero__cover--letter');
    var b = c.getBoundingClientRect();
    return {
      name: (c.querySelector('.deal-hero__name')||{}).textContent,
      store: (c.querySelector('.deal-hero__store')||{}).textContent,
      zero: (c.querySelector('.deal-hero__zero')||{}).textContent,
      until: (c.querySelector('.deal-hero__until')||{}).textContent,
      hasImg: !!img, imgLoaded: img ? img.complete && img.naturalWidth > 0 : false,
      hasLetter: !!letter,
      visible: b.width>0 && b.height>0, w: Math.round(b.width), h: Math.round(b.height)
    };
  });
  /* 明细表格（桌面应可见） */
  var table = d.querySelector('.deal-table-wrap--pc table');
  var tvis = vis(table);
  /* 手机卡（桌面应 display:none） */
  var mcards = [].slice.call(d.querySelectorAll('.deal-mitem')).slice(0, 3).map(function(c){
    var cs = w.getComputedStyle(c), b = c.getBoundingClientRect();
    return { name: (c.querySelector('.deal-mname')||{}).textContent, display: cs.display, visible: b.width>0 && b.height>0 };
  });
  var mcWrap = d.querySelector('.deal-mcards');
  var mcVis = vis(mcWrap);
  /* 折扣 top 档（≥80% 加重） */
  var tops = d.querySelectorAll('.deal-off--top').length;
  var topSample = d.querySelector('.deal-off--top .deal-off__v');
  var topBg = topSample ? w.getComputedStyle(topSample).backgroundColor : null;
  return {
    width: w.innerWidth,
    heroCount: heroes.length, heroes: heroes,
    tableVisible: tvis, tableRows: table ? table.querySelectorAll('tbody tr').length : 0,
    mcardVisible: mcVis, mcardCount: d.querySelectorAll('.deal-mitem').length, mcardSample: mcards,
    topCount: tops, topBg: topBg
  };
}
window.addEventListener('load', function(){
  setTimeout(function(){
    try {
      document.title = JSON.stringify({desktop: read(document.getElementById('a')),
                                       mobile: read(document.getElementById('b'))});
    } catch(e) { document.title = 'ERR ' + e.message; }
  }, 1800);
});
</script>`;

const dst = path.join(DIST, '__pv_dom.html');
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-dom-'));
fs.writeFileSync(dst, PAGE, 'utf8');
let html = '';
try {
  html = execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars',
    '--user-data-dir=' + PROFILE,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--window-size=1500,1900', '--virtual-time-budget=9000',
    '--dump-dom', BASE + '/__pv_dom.html'],
    { encoding: 'utf8', timeout: 90000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'] });
} finally {
  try { fs.unlinkSync(dst); } catch (e) {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}
}
const m = /<title>([\s\S]*?)<\/title>/.exec(html);
if (!m) { console.log('NO TITLE'); process.exit(1); }
const raw = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
if (raw.indexOf('{') !== 0) { console.log(raw); process.exit(1); }
try { console.log(JSON.stringify(JSON.parse(raw), null, 1)); }
catch (e) { console.log(raw); }
