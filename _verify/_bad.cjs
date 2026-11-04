const fs = require('fs');
const p = 'F:/AI/网站/网站项目/src/css/site.css';
const s = fs.readFileSync(p, 'utf8');
let out = [];
let i = 0, inC = false;
while (i < s.length) {
  const c = s[i], n = s[i + 1];
  if (inC) { if (c === '*' && n === '/') { inC = false; i += 2; continue; } i++; continue; }
  if (c === '/' && n === '*') { inC = true; i += 2; continue; }
  if (c === '\uFFFD') {
    out.push({ at: i, line: s.slice(0, i).split(/\r?\n/).length, ctx: s.slice(Math.max(0, i - 80), i + 40) });
  }
  i++;
}
console.log(JSON.stringify(out, null, 1));
