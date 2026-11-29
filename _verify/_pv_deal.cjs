const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE = 'http://127.0.0.1:8125';
const W = Number(process.argv[2] || 390);
const url = '/' + String(process.argv[3] || 'week/pc/index.html').replace(/^\/+/, '');
const PAGE = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{width:${W}px;height:900px;border:0;display:block}</style>
<iframe id="f" src="${url}"></iframe><pre id="out">waiting</pre>
<script>
document.getElementById('f').addEventListener('load',function(){setTimeout(function(){
 var f=document.getElementById('f'),d=f.contentDocument,w=f.contentWindow,r=[];
 r.push('视口宽='+w.innerWidth+' 文档 scrollWidth='+d.documentElement.scrollWidth+' 页面横溢出='+(d.documentElement.scrollWidth>w.innerWidth+1));
 var wr=d.querySelector('.deal-table-wrap'), tb=d.querySelector('.deal-table');
 if(wr&&tb){
   var q=wr.getBoundingClientRect(), t=tb.getBoundingClientRect();
   r.push('包裹层宽='+Math.round(q.width)+' 可滚宽='+wr.scrollWidth+' 需横滑='+(wr.scrollWidth>wr.clientWidth+1));
   r.push('表格 min-width='+Math.round(t.width));
   var ths=tb.querySelectorAll('thead th');
   var names=[];ths.forEach(function(h){var b=h.getBoundingClientRect();names.push(h.textContent.trim()+'@'+Math.round(b.left)+'宽'+Math.round(b.width));});
   r.push('列('+ths.length+'): '+names.join(' | '));
   var hidden=[];ths.forEach(function(h){var b=h.getBoundingClientRect(); if(b.right>q.right+1)hidden.push(h.textContent.trim());});
   r.push('初始看不到的列='+hidden.length+(hidden.length?' → '+hidden.join(','):''));
 }
 var hint=d.querySelector('.deal-scroll-hint');
 if(hint){var hb=hint.getBoundingClientRect();r.push('滑动提示显示='+(hb.width>0&&hb.height>0));}
 document.getElementById('out').textContent=r.join('\\n');
},900)});
</script>`;
const dst = path.join(DIST, '__pv_deal.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  const html = execFileSync(CHROME, ['--headless','--disable-gpu','--hide-scrollbars',
    '--window-size=' + (W + 40) + ',940','--virtual-time-budget=6000',
    '--dump-dom', BASE + '/__pv_deal.html'], { encoding:'utf8', maxBuffer:1<<24, stdio:['ignore','pipe','ignore'] });
  const m = html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
  console.log('=== 史低表 ' + url + ' @' + W + ' ===');
  console.log(m ? m[1].replace(/&lt;/g,'<').replace(/&amp;/g,'&').replace(/&gt;/g,'>') : '(未取到)');
} finally { try { fs.unlinkSync(dst); } catch(e){} }
