/* 检查第三方卡徽标是否真的可见（display / 尺寸 / 文案 / 卡高） */
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目' ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const DIST = path.join(PROJ, 'dist');
const BASE='http://127.0.0.1:8125';
const url='/'+String(process.argv[2]||'index.html').replace(/^\/+/,'');
const W=Number(process.argv[3]||2560),H=Number(process.argv[4]||1600);

const PAGE = '<!doctype html><meta charset="utf-8">'
 + '<style>html,body{margin:0}iframe{width:'+W+'px;height:'+H+'px;border:0;display:block}</style>'
 + '<iframe id="f" src="'+url+'"></iframe><pre id="out">waiting</pre>'
 + '<script>'
 + 'var f=document.getElementById("f");'
 + 'f.addEventListener("load",function(){setTimeout(function(){'
 + '  var out=document.getElementById("out"), rows=[];'
 + '  try{'
 + '    var d=f.contentDocument, w=f.contentWindow;'
 + '    var cs=d.querySelectorAll(".site-card.is-owner-pick");'
 + '    rows.push("第三方卡="+cs.length);'
 + '    for(var i=0;i<cs.length&&i<3;i++){'
 + '      var c=cs[i], b=c.querySelector(".site-card__badges");'
 + '      var cb=c.getBoundingClientRect();'
 + '      if(!b){rows.push(" 卡"+i+" 无 badges 容器"); continue;}'
 + '      var bb=b.getBoundingClientRect();'
 + '      rows.push(" 卡"+i+" "+c.querySelector(".site-card__name").textContent+" 高="+Math.round(cb.height)+" display="+w.getComputedStyle(b).display'
 + '        +" 徽标区="+Math.round(bb.width)+"x"+Math.round(bb.height)'
 + '        +" 文字="+b.textContent.trim());'
 + '    }'
 + '  }catch(e){rows.push("ERR "+e.message);}'
 + '  out.textContent=rows.join("\\n");'
 + '},900);});'
 + '<\/script>';

const dst=path.join(DIST,'__pv_badge.html');
fs.writeFileSync(dst,PAGE,'utf8');
try{
 const html=execFileSync(CHROME,['--headless','--disable-gpu','--hide-scrollbars',
   '--window-size='+(W+40)+','+(H+40),'--virtual-time-budget=6000','--dump-dom',BASE+'/__pv_badge.html'],
   {encoding:'utf8',maxBuffer:1<<24});
 const m=html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
 console.log('=== '+url+' @'+W+' ===');
 console.log(m?m[1].replace(/&lt;/g,'<').replace(/&amp;/g,'&').replace(/&quot;/g,'"'):'(未取到)');
}finally{try{fs.unlinkSync(dst)}catch(e){}}
