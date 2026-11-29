/* 量首页/分类页每张卡片的实际宽高，输出去重集合 */
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE='http://127.0.0.1:8125';
const url='/'+String(process.argv[2]||'index.html').replace(/^\/+/,'');
const W=Number(process.argv[3]||2560), H=Number(process.argv[4]||1200);
const PAGE=`<!doctype html><meta charset="utf-8">
<style>html,body{margin:0}iframe{width:${W}px;height:${H}px;border:0}</style>
<iframe id="f" src="${url}"></iframe><pre id="out">w</pre>
<script>
document.getElementById('f').addEventListener('load',()=>{setTimeout(()=>{
 const d=document.getElementById('f').contentDocument, r=[];
 const ws={},hs={};
 d.querySelectorAll('.site-card').forEach(c=>{
   const b=c.getBoundingClientRect();
   const w=Math.round(b.width*10)/10, h=Math.round(b.height*10)/10;
   ws[w]=(ws[w]||0)+1; hs[h]=(hs[h]||0)+1;
 });
 r.push('卡片总数='+d.querySelectorAll('.site-card').length);
 r.push('宽度分布='+JSON.stringify(ws));
 r.push('高度分布='+JSON.stringify(hs));
 document.getElementById('out').textContent=r.join('\n');
},700));
</script>`;
const dst=path.join(DIST,'__pv_cards.html');
fs.writeFileSync(dst,PAGE,'utf8');
try{
 const html=execFileSync(CHROME,['--headless','--disable-gpu','--hide-scrollbars','--window-size='+(W+40)+','+(H+40),'--virtual-time-budget=6000','--dump-dom',BASE+'/__pv_cards.html'],{encoding:'utf8',maxBuffer:1<<24});
 const m=html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
 console.log('=== '+url+' @'+W+' ===');
 console.log(m?m[1]:'(未取到)');
}finally{try{fs.unlinkSync(dst)}catch(e){}}
