/* 只读探针：在两个宽度下渲染本机 dist 首页，读「史低三卡」的真实 DOM 与计算样式。
   为什么不用截图：当前模型不能看图、本机也没配视觉服务，所以拿可核对的文字证据。
   2026-11-13：外网一律解析失败（只放本机），URL 原样不动、不走代理。 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const url = process.argv[2] || '/index.html';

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
  var cards = [].map.call(d.querySelectorAll('.week-card'), function(c){
    var now = c.querySelector('.week-card__now');
    var cs = now ? w.getComputedStyle(now) : null;
    var box = c.getBoundingClientRect();
    return {
      cls: c.className,
      href: c.getAttribute('href'),
      name: (c.querySelector('.week-card__name')||{}).textContent,
      desc: (c.querySelector('.week-card__desc')||{}).textContent,
      now: now ? now.textContent : null,
      nowDisplay: cs ? cs.display : null,
      nowVisible: !!(now && now.offsetWidth > 0 && now.offsetHeight > 0),
      cardVisible: box.width > 0 && box.height > 0,
      cardW: Math.round(box.width), cardH: Math.round(box.height)
    };
  });
  var wrap = d.querySelector('.week-cards');
  var wcs = wrap ? w.getComputedStyle(wrap) : null;
  var wx = d.getElementById('weather-value');
  return {
    width: w.innerWidth,
    cardCount: cards.length,
    cards: cards,
    wrapCols: wcs ? wcs.gridTemplateColumns : null,
    weather: wx ? wx.textContent : null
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
console.log(JSON.stringify(JSON.parse(raw), null, 1));