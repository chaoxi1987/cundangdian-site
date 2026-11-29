/* 信息架构评审用截图（2026-11-09）
 * 用法：node _verify/_probe_ia_shot.cjs <页面相对路径> <宽> <高> <输出名> [dark]
 * 例：node _verify/_probe_ia_shot.cjs blog/index.html 1280 1500 _ia_blog.png
 * 视口用 iframe 卡：Chrome headless 的 --window-size 对本地页面不可靠。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const url = process.argv[2] || 'index.html';
const W = Number(process.argv[3] || 1280);
const H = Number(process.argv[4] || 1200);
const name = process.argv[5] || '_ia.png';
const dark = process.argv[6] === 'dark';
const nojs = process.argv[7] === 'nojs';
/* 2026-11-11：第 8 个参数指定配色（teal/indigo/candy/mustard），不传就沿用浏览器里的设置 */
const palette = /^(teal|indigo|candy|mustard)$/.test(process.argv[8] || '') ? process.argv[8] : '';
const SHOT = path.join(__dirname, name).replace(/\\/g, '/');

const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;background:${dark ? '#12101c' : '#fff'}}iframe{width:${W}px;height:${H}px;border:0;display:block}</style>
${dark ? "<script>localStorage.setItem('gba-theme','dark');</script>" : ''}
${palette ? `<script>localStorage.setItem('gba-palette','${palette}');</script>` : ''}
<iframe id="f" src="${url}"${nojs ? ' sandbox="allow-same-origin"' : ''}></iframe>`;

const dst = path.join(DIST, '__probe_ia_shot.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars',
    '--window-size=' + (W + 20) + ',' + (H + 20), '--virtual-time-budget=6000',
    '--screenshot=' + SHOT, BASE + '/__probe_ia_shot.html'], { encoding: 'utf8' });
  console.log(name, '->', url, W + 'x' + H, dark ? 'dark' : 'light');
} finally {
  try { fs.unlinkSync(dst); } catch (e) {}
}
