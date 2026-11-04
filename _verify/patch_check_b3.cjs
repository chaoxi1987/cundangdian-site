const fs = require('fs');
const p = 'F:/AI/网站/_verify/check.cjs';
let s = fs.readFileSync(p, 'utf8');
const oldLine = "console.log('默认没有推广标记:', !/chip__promo/.test(catPage)?'通过':'有');";
const newLine = "console.log('默认没有推广标记:', !/chip__promo/.test(out['c/'+cats[0].id+'/index.html']||'')?'通过':'有');";
if (s.indexOf(oldLine) < 0) { console.log('not found'); process.exit(1); }
s = s.replace(oldLine, newLine);
fs.writeFileSync(p, s, 'utf8');
console.log('ok');
