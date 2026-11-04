const fs = require('fs');
const p = 'F:/AI/网站/网站项目/src/css/_site.recovered.css';
const s = fs.readFileSync(p, 'utf8');
let bad = 0;
for (const ch of s) if (ch === '\uFFFD' || ch === '?') bad++;
let q = (s.match(/\uFFFD/g) || []).length;
let qm = (s.match(/\?/g) || []).length;
console.log('chars', s.length, 'U+FFFD', q, 'question', qm);

/* 注释感知的括号配平 */
let d = 0, min = 0, i = 0, inC = false, inS = null;
while (i < s.length) {
  const c = s[i], n = s[i + 1];
  if (inC) { if (c === '*' && n === '/') { inC = false; i += 2; continue; } i++; continue; }
  if (inS) { if (c === inS) inS = null; i++; continue; }
  if (c === '/' && n === '*') { inC = true; i += 2; continue; }
  if (c === '"' || c === "'") { inS = c; i++; continue; }
  if (c === '{') d++; else if (c === '}') { d--; if (d < min) min = d; }
  i++;
}
console.log('balance', d, 'min', min, 'commentOpenLeft', inC);
const keys = ['.cat-pills', '.cat-pill {', '.rec-slot', '.filter-row', '.chip {', '.console-tiles', '.site-card {', '.topbar'];
keys.forEach(k => console.log(k, s.indexOf(k) >= 0));
