const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const W = Number(process.argv[2] || 390);
const url = '/' + String(process.argv[3] || 'dex/001/index.html').replace(/^\/+/, '');
const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{width:${W}px;height:1400px;border:0;display:block}</style>
<iframe id="f" src="${url}"></iframe><pre id="out">waiting</pre>
<script>
document.getElementById('f').addEventListener('load',function(){setTimeout(function(){
 var f=document.getElementById('f'),d=f.contentDocument,w=f.contentWindow,r=[];
 var t=d.querySelector('.dex-moves');
 if(!t){r.push('没找到 .dex-moves');}
 else{
   var b=t.getBoundingClientRect();
   r.push('表 宽='+Math.round(b.width)+' 高='+Math.round(b.height)+' 字号='+w.getComputedStyle(t).fontSize);
   var cells=[];
   t.querySelectorAll('thead th').forEach(function(h){var q=h.getBoundingClientRect();cells.push(h.textContent.trim()+':'+Math.round(q.width));});
   r.push('列宽 '+cells.join(' '));
   var first=t.querySelector('tbody tr');
   if(first){var cc=[];first.querySelectorAll('td').forEach(function(td){cc.push(Math.round(td.getBoundingClientRect().width)+(td.scrollWidth>td.clientWidth+1?'/挤':'/ok'));});r.push('首行 '+cc.join(' '));}
   r.push('文档 scrollWidth='+d.documentElement.scrollWidth+' 视口='+w.innerWidth);
 }
 document.getElementById('out').textContent=r.join('\\n');
},1200)});
</script>`;
const dst = path.join(DIST, '__pv_colw.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  const html = execFileSync(CHROME, ['--headless','--disable-gpu','--hide-scrollbars',
    '--window-size=' + (W + 40) + ',1440','--virtual-time-budget=7000',
    '--dump-dom', BASE + '/__pv_colw.html'], { encoding:'utf8', maxBuffer:1<<24, stdio:['ignore','pipe','ignore'] });
  const m = html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
  console.log('=== ' + url + ' @' + W + ' ===');
  console.log(m ? m[1].replace(/&lt;/g,'<').replace(/&amp;/g,'&').replace(/&gt;/g,'>') : '(未取到)');
} finally { try { fs.unlinkSync(dst); } catch(e){} }
