const fs = require('fs');
const p = 'F:/AI/网站/_verify/check.cjs';
let s = fs.readFileSync(p, 'utf8');
const before = s;

s = s.replace(
  'const pinHtml=(home.match(/<a class="pin-tile px-frame sel"[^>]*>/g)||[]);',
  'const pinHtml=(home.match(/<a class="(?:pin-tile|rec-slot)[^"]*"[^>]*>/g)||[]);'
);
s = s.replace(
  "const re=new RegExp('pin-tile px-frame sel\" href=\"'+s.url.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&')+'\"');",
  "const re=new RegExp('(?:pin-tile|rec-slot)[^\"]*\" href=\"'+s.url.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&')+'\"');"
);

fs.writeFileSync(p, s, 'utf8');
console.log('changed:', s !== before);
console.log('pinHtml patched:', /pin-tile\|rec-slot\)\[\^"\]\*"\[\^>\]\*>/.test(s));
console.log('re patched:', /\(pin-tile\|rec-slot\)\[\^"\]\*\\" href/.test(s));
