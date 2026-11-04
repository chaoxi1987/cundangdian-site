const fs = require('fs');
const p = 'F:/AI/网站/网站项目/dist/index.html';
let s = fs.readFileSync(p, 'utf8');
const probe = `<script>addEventListener('load',function(){
  var i=document.querySelector('.brand__logo');
  var r=i.getBoundingClientRect();
  var cs=getComputedStyle(i);
  document.body.innerHTML='<pre style="font:18px monospace;padding:20px">'+
    'rect='+r.width.toFixed(1)+'x'+r.height.toFixed(1)+'\\n'+
    'natural='+i.naturalWidth+'x'+i.naturalHeight+'\\n'+
    'computed h='+cs.height+' w='+cs.width+' maxH='+cs.maxHeight+'\\n'+
    'complete='+i.complete+' src='+i.currentSrc.split('/').pop()+
  '</pre>';
});</script>`;
s = s.replace('</body>', probe + '</body>');
fs.writeFileSync('F:/AI/网站/网站项目/dist/_probe.html', s, 'utf8');
console.log('ok');
