/* 量测：给定视口宽度，输出首页/分类页内容框、站点网格列数与卡片实际像素宽。
 * 用法：node _verify/_pv_measure.cjs <url相对dist> <宽> [高]
 * 原理：在同源 iframe 里加载页面，load 后读 contentDocument 的 getBoundingClientRect。
 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const url = '/' + String(process.argv[2] || 'index.html').replace(/^\/+/,'');
const W = Number(process.argv[3] || 1660);
const H = Number(process.argv[4] || 900);

const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{width:${W}px;height:${H}px;border:0;display:block}</style>
<iframe id="f" src="${url}"></iframe>
<pre id="out">waiting</pre>
<script>
const f = document.getElementById('f');
f.addEventListener('load', () => {
  setTimeout(() => {
    const d = f.contentDocument, w = f.contentWindow;
    const rows = [];
    const px = el => el ? Math.round(el.getBoundingClientRect().width * 10) / 10 : null;
    rows.push('viewport=' + w.innerWidth);
    rows.push('screen=' + px(d.querySelector('.screen')));
    rows.push('layout=' + px(d.querySelector('.layout')));
    rows.push('main=' + px(d.querySelector('.layout > main, main')));
    const grids = d.querySelectorAll('.site-grid');
    rows.push('site-grid 数量=' + grids.length);
    // 全站卡片宽高分布（去重计数）
    const aw = {}, ah = {};
    d.querySelectorAll('.site-card').forEach(c => {
      const b = c.getBoundingClientRect();
      aw[Math.round(b.width)] = (aw[Math.round(b.width)] || 0) + 1;
      ah[Math.round(b.height)] = (ah[Math.round(b.height)] || 0) + 1;
    });
    rows.push('全站卡片 宽=' + JSON.stringify(aw) + ' 高=' + JSON.stringify(ah));
    // 挑出高于 mh 的卡，打印站名与 class，定位是谁把行撑高
    const bad = [...d.querySelectorAll('.site-card')].filter(c => c.getBoundingClientRect().height > 80)
      .slice(0, 10).map(c => {
        const n = c.querySelector('.site-card__name');
        return (n ? n.textContent.trim() : '?') + '[' + Math.round(c.getBoundingClientRect().height) + '|' + c.className.replace('site-card', '').trim() + ']';
      });
    if (bad.length) rows.push('偏高的卡=' + bad.join(' '));
    const ref = [...d.querySelectorAll('.site-card')].find(c => c.getBoundingClientRect().height > 80);
    if (ref) {
      const cs = w.getComputedStyle(ref);
      const kids = [...ref.children].map(k =>
        (k.className || k.tagName) + ':' + Math.round(k.getBoundingClientRect().height)).join(' ');
      rows.push('偏高卡 grid行=' + cs.gridTemplateRows + ' | 子元素=' + kids);
    }
    // 第一个网格逐张卡的宽度与 margin（查「第一列偏窄」）
    const g0 = grids[0];
    if (g0) {
      const list = [...g0.querySelectorAll('.site-card')].slice(0, 8).map((c, i) => {
        const cs = w.getComputedStyle(c);
        const b = c.getBoundingClientRect();
        return i + ':' + Math.round(b.width) + 'px(m' + cs.marginLeft + '/' + cs.marginRight + ')';
      });
      rows.push('grid#0 逐卡=' + list.join(' '));
    }
    const seen = new Map();
    grids.forEach((g, i) => {
      const cols = w.getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).map(v => Math.round(parseFloat(v)));
      const card = g.querySelector('.site-card');
      const key = cols.length + '|' + Math.round(px(card) || 0);
      if (!seen.has(key)) seen.set(key, i);
    });
    seen.forEach((i, key) => {
      const g = grids[i], card = g.querySelector('.site-card');
      const cols = w.getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).map(v => Math.round(parseFloat(v)));
      rows.push('grid[#' + i + '] 宽=' + px(g) + ' 列数=' + cols.length + ' 各列=' + cols.join(',') + ' 卡片=' + px(card));
    });
    // 卡片高度是否统一（同一 grid 内 offsetHeight 去重）
    const hh = {};
    grids.forEach((g, i) => {
      const set = new Set();
      g.querySelectorAll('.site-card').forEach(c => set.add(Math.round(c.getBoundingClientRect().height)));
      hh['grid#' + i] = [...set].sort((a, b) => a - b);
    });
    Object.keys(hh).forEach(k => rows.push('高度 ' + k + ' = ' + hh[k].join('/') + ' (' + hh[k].length + ' 种)'));
    document.getElementById('out').textContent = rows.join('\\n');
  }, 900);
});
</script>`;

const dst = path.join(DIST, '__pv_measure.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  const html = execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars',
    '--window-size=' + (W + 40) + ',' + (H + 40), '--virtual-time-budget=6000',
    '--dump-dom', BASE + '/__pv_measure.html'], { encoding: 'utf8', maxBuffer: 1 << 24 });
  const m = html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
  console.log('=== ' + url + ' @' + W + ' ===');
  console.log(m ? m[1].replace(/&lt;/g, '<').replace(/&amp;/g, '&') : '(未取到)');
} finally { try { fs.unlinkSync(dst); } catch (e) {} }
