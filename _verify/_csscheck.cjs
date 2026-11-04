const fs = require('fs');
const p = 'F:/AI/网站/网站项目/dist/assets/css/site.css';
const s = fs.readFileSync(p, 'utf8');
let d = 0, min = 0, i = 0, inC = false, inS = null, line = 1, minAt = 0;
while (i < s.length) {
  const c = s[i], n = s[i + 1];
  if (c === '\n') line++;
  if (inC) {
    if (c === '*' && n === '/') { inC = false; i += 2; continue; }
    i++; continue;
  }
  if (inS) {
    if (c === inS) inS = null;
    i++; continue;
  }
  if (c === '/' && n === '*') { inC = true; i += 2; continue; }
  if (c === '"' || c === "'") { inS = c; i++; continue; }
  if (c === '{') d++;
  else if (c === '}') { d--; if (d < min) { min = d; minAt = i; } }
  i++;
}
console.log('balance', d, 'min', min);
if (min < 0) {
  console.log('min at line', s.slice(0, minAt).split('\n').length);
  console.log(JSON.stringify(s.slice(minAt - 300, minAt + 60)));
}
const html = fs.readFileSync('F:/AI/网站/网站项目/dist/index.html', 'utf8');
console.log('links:', (html.match(/href="[^"]*\.css/g) || []).join(' | '));
