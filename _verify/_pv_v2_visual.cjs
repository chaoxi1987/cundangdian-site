/* V2 视觉预览对照图（2026-11-15）
 * 不改源码：容器页里并排几个 iframe，右侧（及第三栏）在 load 后注入 CSS / DOM 补丁。
 * 用法：node _verify/_pv_v2_visual.cjs <url> <W> <H> <输出名> <mode> [palette] [scale] [dark]
 *   mode: base | mustard | ab
 * 前置：8125 静态服务指向 网站项目/dist
 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const OUTDIR = path.join(path.dirname(PROJ), '_verify');
const BASE = 'http://127.0.0.1:8125';

const url = '/' + String(process.argv[2] || 'index.html').replace(/^\/+/, '');
const W = Number(process.argv[3] || 1280);
const H = Number(process.argv[4] || 1150);
const name = process.argv[5] || '预览-V2.png';
const mode = process.argv[6] || 'base';
const palette = /^(teal|indigo|candy|mustard)$/.test(process.argv[7] || '') ? process.argv[7] : 'indigo';
const scale = Number(process.argv[8] || 0.55);
const dark = process.argv[9] === 'dark';

/* ---------------- 拟改基础补丁（清单第 7 条 + 侧栏补图鉴） ---------------- */
const CSS_BASE = [
  '/* 未选中筛选 pill：白底 + 2px 深色实线边框 */',
  '.chip[aria-pressed="false"]{background:#fff!important;border:2px solid #2a2350!important;color:#2a2350!important;font-weight:700!important;box-shadow:2px 2px 0 #2a2350!important;}',
  '/* 推荐卡常态高亮：淡黄底 + 粗边 + 左侧色带 */',
  '.site-card.v2-pick{background:#fff4c9!important;border:3px solid #2a2350!important;box-shadow:inset 6px 0 0 #e0a92b,3px 3px 0 #2a2350!important;}',
  '/* 站名加大加粗；描述浅灰改深灰、行高略增 */',
  '.site-card__name{font-size:16px!important;font-weight:800!important;}',
  '.site-card__desc{color:#4a4360!important;line-height:1.55!important;}',
  '/* 小标签：深色字 + 白底 + 实线边框、字号略增、不截断 */',
  '.site-card__badge{background:#fff!important;color:#2a2350!important;border:1px solid #2a2350!important;font-size:11px!important;white-space:nowrap!important;overflow:visible!important;}',
  '/* 分类之间压缩到 38px，并加一条通栏淡色分隔 */',
  '.sub-group{margin-bottom:38px!important;}',
  '.sub-group + .sub-group{border-top:3px solid #d8d2f0!important;padding-top:18px!important;}',
  '/* 「查看全部 / 在线玩」放大加粗 */',
  '.sub-head__link,.side-more{font-size:14px!important;font-weight:800!important;border:2px solid #2a2350!important;padding:5px 12px!important;background:#fff!important;}',
  '/* 侧栏三块标题改通栏色块标题带（底色跟皮肤变量走，不写死靛紫） */',
  '.side-block > .label-tab{display:block!important;background:var(--fg,#33276e)!important;color:var(--hi,#fff)!important;padding:9px 12px!important;margin:0 0 14px!important;border-radius:0!important;box-shadow:none!important;border:0!important;}',
  '/* 最新文章：标题加大加粗、卡片内边距加大、日期字色加深 */',
  '.side-post{padding:12px!important;}',
  '.side-post__title{font-size:15px!important;font-weight:800!important;}',
  '.side-post__date{color:#4a4360!important;}',
  '/* 侧栏补图鉴后 6 工具 + 全部工具 = 7 格，让「全部工具」通栏收尾不留半行 */',
  '.tool-mini--more{grid-column:1/-1!important;}',
  '.v2-dex-mini{background:#fff4c9!important;}'
].join('\n');

const JS_BASE = [
  'd.querySelectorAll(".site-card").forEach(function(c){ if(c.querySelector(".px-badge--pick")) c.classList.add("v2-pick"); });',
  'var grid=d.querySelector(".side-tools--grid");',
  'if(grid && !grid.querySelector(".v2-dex-mini")){',
  '  var first=grid.querySelector(".tool-mini"), more=grid.querySelector(".tool-mini--more");',
  '  var a=d.createElement("a");',
  '  a.className="tool-mini px-frame sel v2-dex-mini";',
  '  a.href="dex/index.html"; a.title="九代 1025 只宝可梦图鉴";',
  '  var orb=first?first.querySelector(".px-orb"):null;',
  '  var sp=d.createElement("span"); sp.className="tool-mini__name"; sp.textContent="宝可梦图鉴";',
  '  if(orb) a.appendChild(orb.cloneNode(true));',
  '  a.appendChild(sp);',
  '  grid.insertBefore(a, more||null);',
  '}'
].join('\n');

/* ---------------- 芥末黄附加：整页底色降饱和 / 改浅 ---------------- */
const CSS_MUSTARD = [
  '/* 真实变量：--bg #f2c333 / --grid / --panel（palettes.css:355–360）。',
  '   降饱和改浅只动这三个，不碰 .px-frame（hero 深底也用它，改了会花）。 */',
  'html[data-palette="mustard"][data-theme="light"]{',
  '  --bg:#f6e4ac!important;--grid:rgba(22,19,10,.06)!important;--panel:#fffaf0!important;',
  '}'
].join('\n');

/* ---------------- 方案 B：首页工具行铺满 6 个工具，史低独立成条 ---------------- */
const CSS_TOOL_B = [
  '.v2-tools-6{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:10px!important;}',
  '.v2-deal-solo{display:block!important;margin:0 0 12px!important;}',
  '.v2-tools-6 .tool-banner{min-width:0!important;}',
  '.v2-tools-6 .tool-banner__name{font-size:13px!important;}'
].join('\n');

const JS_TOOL_B = [
  'var first=d.querySelector(".tool-banner");',
  'if(first){',
  '  var box=first.parentElement;',
  '  var cards=[].slice.call(box.querySelectorAll(".tool-banner"));',
  '  var tpl=cards[1]||cards[0];',
  '  var deal=cards.filter(function(c){return /week\\/pc/.test(c.getAttribute("href")||"");})[0];',
  '  var defs=[["图鉴","dex/index.html","宝可梦图鉴"],["掌机","tools/handheld/index.html","掌机数据库"],',
  '           ["装机","tools/build/index.html","装机向导"],["屏幕","tools/screen/index.html","屏幕参数计算器"],',
  '           ["手柄","tools/pad/index.html","手柄测试"],["键盘","tools/key/index.html","键盘测试"]];',
  '  box.innerHTML="";',
  '  box.classList.add("v2-tools-6");',
  '  if(deal){ var solo=deal.cloneNode(true); solo.className="tool-banner px-frame sel v2-deal-solo"; box.parentNode.insertBefore(solo,box); }',
  '  defs.forEach(function(x){',
  '    var c=tpl.cloneNode(true);',
  '    c.setAttribute("href",x[1]);',
  '    var k=c.querySelector(".tool-banner__kicker"); if(k) k.textContent=x[0];',
  '    var k=c.querySelector(".tool-banner__kicker");',
  '    var n=c.querySelector(".tool-banner__name");',
  '    if(n){ n.innerHTML=(k?k.outerHTML:"")+x[2]; }',
  '    box.appendChild(c);',
  '  });',
  '}'
].join('\n');

/* ---------------- 组帧 ---------------- */
let defs;
if (mode === 'ab') {
  defs = [
    { label: '现状（线上 1240 包）', css: '', js: '' },
    { label: '方案 A · 工具行不动，只把图鉴算进工具（侧栏补一格）', css: CSS_BASE, js: JS_BASE },
    { label: '方案 B · 工具行铺满 6 个工具，史低独立成条', css: CSS_BASE + '\n' + CSS_TOOL_B, js: JS_BASE + '\n' + JS_TOOL_B }
  ];
} else if (mode === 'b') {
  defs = [
    { label: '左：现状（4 张一排）', css: '', js: '' },
    { label: '右：方案 B（史低独立 + 6 张工具一排）', css: CSS_BASE + '\n' + CSS_TOOL_B, js: JS_BASE + '\n' + JS_TOOL_B }
  ];
} else {
  const extra = mode === 'mustard' ? CSS_MUSTARD : '';
  defs = [
    { label: '左：现状（线上 1240 包）', css: '', js: '' },
    { label: '右：拟改（V2 视觉 + 侧栏补图鉴）', css: CSS_BASE + '\n' + extra, js: JS_BASE }
  ];
}

const CAP_H = 34, GAP = 14, PAD = 14;
const totalW = defs.length * W + (defs.length - 1) * GAP + PAD * 2;
const totalH = H + CAP_H + PAD * 2 + 20;

const framesHtml = defs.map(function (f, i) {
  return '<div class="col"><div class="cap">' + f.label + '</div>' +
    '<iframe id="f' + i + '" src="' + url + '"></iframe></div>';
}).join('');

const PAGE = '<!doctype html><meta charset="utf-8">' +
  '<script>localStorage.setItem("gba-theme","' + (dark ? 'dark' : 'light') + '");' +
  'localStorage.setItem("gba-palette","' + palette + '");' +
  'localStorage.setItem("gba-motion","off");</script>' +
  '<style>html,body{margin:0;background:#eceef5;font:14px/1.4 system-ui,"Microsoft YaHei",sans-serif}' +
  '.row{display:flex;gap:' + GAP + 'px;padding:' + PAD + 'px}' +
  '.col{flex:0 0 ' + W + 'px}' +
  '.cap{height:' + CAP_H + 'px;line-height:' + CAP_H + 'px;font-weight:700;color:#2a2350;background:#dcd8f2;padding:0 12px;box-sizing:border-box}' +
  'iframe{width:' + W + 'px;height:' + H + 'px;border:0;display:block;background:#fff}</style>' +
  '<div class="row">' + framesHtml + '</div>' +
  '<pre id="dbg" style="display:none;font:12px monospace;padding:8px;background:#ffd"></pre>' +
  '<script>var P=' + JSON.stringify(defs.map(function (f) { return { css: f.css, js: f.js }; })) + ';' +
  'document.querySelectorAll("iframe").forEach(function(f,i){' +
  ' f.addEventListener("load",function(){' +
  '  var p=P[i]; if(!p || (!p.css && !p.js)) return;' +
  '  var d=f.contentDocument, pre=document.getElementById("dbg");' +
  '  if(p.css){var s=d.createElement("style");s.textContent=p.css;d.head.appendChild(s);}' +
  '  if(p.js){try{new Function("d","w",p.js)(d,f.contentWindow);' +
  '   if(pre)pre.textContent+="f"+i+" OK cards="+d.querySelectorAll(".tool-banner").length+" b6="+(d.querySelector(".v2-tools-6")?"Y":"N")+"\\n";' +
  '  }catch(e){if(pre)pre.textContent+="f"+i+" ERR "+e.message+"\\n";}}' +
  ' });' +
  '});</script>';

const dst = path.join(DIST, '__pv_v2.html');
const SHOT = path.join(OUTDIR, name).replace(/\\/g, '/');
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-v2-'));
fs.writeFileSync(dst, PAGE, 'utf8');
const args = ['--headless', '--disable-gpu', '--hide-scrollbars',
  '--user-data-dir=' + PROFILE,
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  '--force-device-scale-factor=' + scale,
  '--window-size=' + (Math.ceil(totalW) + 20) + ',' + (Math.ceil(totalH) + 20),
  '--virtual-time-budget=9000'];
args.push(process.env.PV_DUMP ? '--dump-dom' : '--screenshot=' + SHOT, BASE + '/__pv_v2.html');
try {
  const out = execFileSync(CHROME, args,
    { encoding: 'utf8', timeout: 90000, killSignal: 'SIGKILL', maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] });
  if (process.env.PV_DUMP) {
    const m = out.match(/<pre id="dbg"[^>]*>([\s\S]*?)<\/pre>/);
    console.log('=== DBG ===\n' + (m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : '(none) len=' + out.length + ' head=' + out.slice(0, 300)));
  } else {
    console.log(name, '<-', url, W + 'x' + H, 'frames=' + defs.length, 'palette=' + palette, 'x' + scale);
  }
} finally {
  try { fs.unlinkSync(dst); } catch (e) { }
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) { }
}
