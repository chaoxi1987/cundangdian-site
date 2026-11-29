const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const W = Number(process.argv[2] || 390);
const url = '/' + String(process.argv[3] || 'dex/index.html').replace(/^\/+/, '');
const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{width:${W}px;height:1200px;border:0;display:block}</style>
<iframe id="f" src="${url}"></iframe><pre id="out">waiting</pre>
<script>
document.getElementById('f').addEventListener('load',function(){setTimeout(function(){
 var f=document.getElementById('f'),d=f.contentDocument,w=f.contentWindow,r=[];
 r.push('视口='+w.innerWidth+' 文档 scrollWidth='+d.documentElement.scrollWidth+' 页面横溢出='+(d.documentElement.scrollWidth>w.innerWidth+1));
 var tables=d.querySelectorAll('table');
 r.push('表格数='+tables.length);
 tables.forEach(function(t,i){
   var wrap=t.parentElement, q=wrap.getBoundingClientRect(), b=t.getBoundingClientRect();
   var cols=t.querySelectorAll('thead th').length||t.querySelectorAll('tr:first-child th, tr:first-child td').length;
   r.push('表#'+i+' 类='+(t.className||'(无)')+' 列='+cols+' 宽='+Math.round(b.width)+' 包裹='+(wrap.className||'(无)')+' 包裹宽='+Math.round(q.width)+' 需横滑='+(wrap.scrollWidth>wrap.clientWidth+1)+' overflowX='+w.getComputedStyle(wrap).overflowX);
 });
 document.getElementById('out').textContent=r.join('\\n');
},1200)});
</script>`;
const dst = path.join(DIST, '__pv_tables.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  const html = execFileSync(CHROME, ['--headless','--disable-gpu','--hide-scrollbars',
    '--window-size=' + (W + 40) + ',1240','--virtual-time-budget=7000',
    '--dump-dom', BASE + '/__pv_tables.html'], { encoding:'utf8', maxBuffer:1<<24, stdio:['ignore','pipe','ignore'] });
  const m = html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
  console.log('=== 表格 ' + url + ' @' + W + ' ===');
  console.log(m ? m[1].replace(/&lt;/g,'<').replace(/&amp;/g,'&').replace(/&gt;/g,'>') : '(未取到)');
} finally { try { fs.unlinkSync(dst); } catch(e){} }
