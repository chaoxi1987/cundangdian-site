/* 顶栏溢出量测（2026-11-13 临时探针）
 * 用法：node _verify/_pv_topbar.cjs <宽> [页面]
 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const W = Number(process.argv[2] || 390);
const url = '/' + String(process.argv[3] || 'index.html').replace(/^\/+/, '');
const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{width:${W}px;height:900px;border:0;display:block}</style>
<iframe id="f" src="${url}"></iframe><pre id="out">waiting</pre>
<script>
document.getElementById('f').addEventListener('load',function(){setTimeout(function(){
 var f=document.getElementById('f'),d=f.contentDocument,w=f.contentWindow,r=[];
 r.push('viewport='+w.innerWidth+' doc.scrollWidth='+d.documentElement.scrollWidth+' 横向溢出='+(d.documentElement.scrollWidth>w.innerWidth+1));
 var tb=d.querySelector('.topbar');
 if(tb){r.push('topbar 宽='+Math.round(tb.getBoundingClientRect().width)+' scrollWidth='+tb.scrollWidth+' clientWidth='+tb.clientWidth+' 溢出='+(tb.scrollWidth>tb.clientWidth+1));}
 var tb2=d.querySelector('.topbar'); var els=d.querySelectorAll('.topbar a,.topbar button');
 r.push('顶栏可点控件='+els.length); if(tb2){r.push('topbar 高='+Math.round(tb2.getBoundingClientRect().height)); var ys={}; els.forEach(function(a){var q=a.getBoundingClientRect(); if(q.width>0) ys[Math.round(q.top)]=1;}); r.push('控件排成 '+Object.keys(ys).length+' 行');} ; var tabs=d.querySelector('.tabs'); if(tabs){r.push('.tabs scrollWidth='+tabs.scrollWidth+' clientWidth='+tabs.clientWidth+' 溢出='+(tabs.scrollWidth>tabs.clientWidth+1));}
 var out=[];
 els.forEach(function(a){var q=a.getBoundingClientRect();
   if(q.width>0&&(q.right>w.innerWidth+1||q.left<-1))out.push((a.getAttribute('aria-label')||a.textContent||a.title||'?').trim());});
 var vis=[]; els.forEach(function(a){var q=a.getBoundingClientRect(); if(q.width>0&&q.height>0) vis.push((a.getAttribute('aria-label')||a.textContent||a.title||'?').trim());}); r.push('可见控件('+vis.length+'): '+vis.join(' | ')); r.push('跑到视口外='+out.length+(out.length?' → '+out.join(' / '):''));
 document.getElementById('out').textContent=r.join('\\n');
},900)});
</script>`;
const dst = path.join(DIST, '__pv_topbar.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  const html = execFileSync(CHROME, ['--headless','--disable-gpu','--hide-scrollbars',
    '--window-size=' + (W + 40) + ',940','--virtual-time-budget=6000',
    '--dump-dom', BASE + '/__pv_topbar.html'], { encoding:'utf8', maxBuffer:1<<24, stdio:['ignore','pipe','ignore'] });
  const m = html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
  console.log('=== topbar ' + url + ' @' + W + ' ===');
  console.log(m ? m[1].replace(/&lt;/g,'<').replace(/&amp;/g,'&').replace(/&gt;/g,'>') : '(未取到)');
} finally { try { fs.unlinkSync(dst); } catch(e){} }


