const fs = require('fs');
const CK = 'F:/AI/网站/_verify/check.cjs';
let s = fs.readFileSync(CK, 'utf8');
const chipLine = '  const chips=(catPage.match(/<a class="chip[ "]/g)||[]).length;';
if (s.indexOf(chipLine) < 0) { console.log('chip line not found'); process.exit(1); }
s = s.replace(chipLine + '\n', '');
const anchor = "  const catPage=out['c/'+(sd.categories[0]||{}).id+'/index.html']||'';";
if (s.indexOf(anchor) < 0) { console.log('anchor not found'); process.exit(1); }
s = s.replace(anchor, anchor + '\n' + chipLine.replace('(catPage', '(') + '');
fs.writeFileSync(CK, s, 'utf8');
console.log('moved chips after catPage');
