/* 滚到指定元素再截图（2026-11-11，为看「进化条件」加的）
 * 详情页正文在 .pdex__screen--detail 里滚动，普通整页截图只能看到屏幕顶部，
 * 进化区永远在折叠下面。这里 iframe 载入后把目标元素 scrollIntoView，
 * 让它贴到屏幕（或视口）顶部再截。
 *
 * 用法：node _verify/_probe_evo_shot.cjs <页面相对路径> <宽> <高> <输出名> <选择器>
 * 例：node _verify/_probe_evo_shot.cjs dex/133/index.html 1280 1000 _v_e3.png .dex-evo
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const url = process.argv[2] || 'dex/133/index.html';
const W = Number(process.argv[3] || 1280);
const H = Number(process.argv[4] || 1000);
const name = process.argv[5] || '_evo.png';
const sel = process.argv[6] || '.dex-evo';
const SHOT = path.join(__dirname, name).replace(/\\/g, '/');

const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:#fff}iframe{width:${W}px;height:${H}px;border:0;display:block}</style>
<iframe id="f" src="${url}"></iframe>
<script>
var f = document.getElementById('f');
f.addEventListener('load', function () {
  /* 等一拍再滚：精灵图是 loading=lazy，布局没定完 scrollIntoView 会算错位置；
     手机端屏幕是 height:auto/overflow:visible，滚动发生在页面而不是屏内容器，
     所以两种都试一遍（scrollIntoView + 显式 scrollTo）。 */
  setTimeout(function () {
    try {
      var w = f.contentWindow, d = f.contentDocument;
      var el = d.querySelector(${JSON.stringify(sel)});
      if (!el) { document.title = 'NO-EL'; return; }
      /* 桌面端滚动发生在 .pdex__screen--detail（屏内滚动），
         手机端是 height:auto/overflow:visible，滚动跑到外层容器。
         不知道是哪一层，就沿祖先链把所有「能滚且元素不在视野里」的都滚一遍。 */
      var node = el.parentElement;
      while (node) {
        if (node.scrollHeight > node.clientHeight + 4) {
          var r = el.getBoundingClientRect(), cr = node.getBoundingClientRect();
          if (r.top < cr.top + 8 || r.bottom > cr.bottom - 8) {
            node.scrollTop += (r.top - cr.top) - 24;
          }
        }
        node = node.parentElement;
      }
      document.title = 'OK';
      /* 兜底：手机端滚动可能落在 window 上（屏内 height:auto），直接滚窗口 */
      var y = el.getBoundingClientRect().top + (w.scrollY || 0) - 40;
      if (y > 0) w.scrollTo(0, y);
    } catch (e) { document.title = 'ERR ' + e.message; }
  }, 600);
});
</script>`;

const dst = path.join(DIST, '__probe_evo_shot.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars',
    '--window-size=' + (W + 20) + ',' + (H + 20), '--virtual-time-budget=6000',
    '--screenshot=' + SHOT, BASE + '/__probe_evo_shot.html'], { encoding: 'utf8' });
  console.log(name, '->', url, 'sel=' + sel, W + 'x' + H);
} finally {
  try { fs.unlinkSync(dst); } catch (e) {}
}
