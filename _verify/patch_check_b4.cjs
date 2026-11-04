const fs = require('fs');
const p = 'F:/AI/网站/_verify/check.cjs';
let s = fs.readFileSync(p, 'utf8');
const oldRe = "const pTile=(ph['index.html'].match(/<a class=\"pin-tile px-frame sel\"[^>]*>[\\s\\S]{0,400}?<\\/a>/)||[])[0]||'';";
const newRe = "const pTile=(ph['index.html'].match(/<a class=\"rec-slot[^\"]*\"[^>]*>[\\s\\S]{0,500}?<\\/a>/)||[])[0]||'';";
if (s.indexOf(oldRe) < 0) { console.log('pin-tile regex not found'); process.exit(1); }
s = s.replace(oldRe, newRe);
fs.writeFileSync(p, s, 'utf8');
console.log('ok');
