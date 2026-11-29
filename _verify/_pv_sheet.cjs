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
 var th=d.getElementById('theme-sheet');
 if(!th){r.push('没有 theme-sheet');}
 else{
   th.showModal();
   var box=th.querySelector('.sheet__box');
   var b=box.getBoundingClientRect();
   r.push('视口宽='+w.innerWidth);
   r.push('sheet 宽='+Math.round(th.getBoundingClientRect().width));
   r.push('sheet__box 宽='+Math.round(b.width)+' 左='+Math.round(b.left)+' 右='+Math.round(b.right));
   r.push('溢出视口='+(b.left<-1||b.right>w.innerWidth+1));
   r.push('可滚动高='+box.scrollHeight+' 可视高='+Math.round(b.height)+' 需内部滚动='+(box.scrollHeight>b.height+1));
   var big=[];th.querySelectorAll('button,a').forEach(function(e){var q=e.getBoundingClientRect();
     if(q.width>0&&q.height>0&&q.height<44)big.push((e.textContent||'?').trim()+'('+Math.round(q.width)+'x'+Math.round(q.height)+')');});
   r.push('点按高度<44px 的控件='+big.length+(big.length?' → '+big.slice(0,8).join(' '):''));
 }
 document.getElementById('out').textContent=r.join('\\n');
},900)});
</script>`;
const dst = path.join(DIST, '__pv_sheet.html');
fs.writeFileSync(dst, PAGE, 'utf8');
try {
  const html = execFileSync(CHROME, ['--headless','--disable-gpu','--hide-scrollbars',
    '--window-size=' + (W + 40) + ',940','--virtual-time-budget=6000',
    '--dump-dom', BASE + '/__pv_sheet.html'], { encoding:'utf8', maxBuffer:1<<24, stdio:['ignore','pipe','ignore'] });
  const m = html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
  console.log('=== 设置弹窗 @' + W + ' ===');
  console.log(m ? m[1].replace(/&lt;/g,'<').replace(/&amp;/g,'&').replace(/&gt;/g,'>') : '(未取到)');
} finally { try { fs.unlinkSync(dst); } catch(e){} }
