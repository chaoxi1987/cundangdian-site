/* 网格变体截图：不改源码，给 iframe 里的页面注入一条列宽覆盖，用来对比「5 列大卡 / 6 列小卡」。
 * 用法：node _verify/_pv_grid_variant.cjs <url相对dist> <宽> <高> <minPx> <输出名> [scale]
 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const url = '/' + String(process.argv[2] || 'index.html').replace(/^\/+/, '');
const W = Number(process.argv[3] || 2560);
const H = Number(process.argv[4] || 3000);
const MIN = Number(process.argv[5] || 248);
const name = process.argv[6] || '_pv_variant.png';
const scale = Number(process.argv[7] || 0.45);
const SHOT = path.join(__dirname, name).replace(/\\/g, '/');

const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:#fff}iframe{width:${W}px;height:${H}px;border:0;display:block}</style>
<iframe id="f" src="${url}"></iframe>
<script>
document.getElementById('f').addEventListener('load', () => {
  const d = document.getElementById('f').contentDocument;
  const s = d.createElement('style');
  s.textContent = '.site-grid{grid-template-columns:repeat(auto-fill,minmax(${MIN}px,1fr))!important}';
  d.head.appendChild(s);
});
</script>`;

const dst = path.join(DIST, '__pv_variant.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars',
    '--force-device-scale-factor=' + scale,
    '--window-size=' + (W + 20) + ',' + (H + 20), '--virtual-time-budget=7000',
    '--screenshot=' + SHOT, BASE + '/__pv_variant.html'], { encoding: 'utf8' });
  console.log(name, '<-', url, W + 'x' + H, 'min=' + MIN, 'x' + scale);
} finally { try { fs.unlinkSync(dst); } catch (e) {} }
