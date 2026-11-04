const fs = require('fs');
const p = 'F:/AI/网站/网站项目/dist/assets/css/site.css';
const s = fs.readFileSync(p, 'utf8');

function depthAt(idx) {
  let d = 0, i = 0, inC = false, inS = null;
  const head = s.slice(0, idx);
  while (i < head.length) {
    const c = head[i], n = head[i + 1];
    if (inC) { if (c === '*' && n === '/') { inC = false; i += 2; continue; } i++; continue; }
    if (inS) { if (c === inS) inS = null; i++; continue; }
    if (c === '/' && n === '*') { inC = true; i += 2; continue; }
    if (c === '"' || c === "'") { inS = c; i++; continue; }
    if (c === '{') d++;
    else if (c === '}') d--;
    i++;
  }
  return d;
}

['.cat-pills', '.cat-pill {', '.rec-slot', '.filter-row', '.chip {', '.topbar__links', '.console-tiles'].forEach(sel => {
  const i = s.indexOf(sel);
  if (i < 0) { console.log(sel, 'NOT FOUND'); return; }
  const line = s.slice(0, i).split('\n').length;
  console.log(sel, 'line', line, 'depth', depthAt(i));
});

/* 找出所有未闭合的 @media：打印每一层 @media 的范围 */
const re = /@media[^{]*\{/g;
let m;
while ((m = re.exec(s))) {
  const i = m.index;
  const line = s.slice(0, i).split('\n').length;
  const d = depthAt(i);
  if (d !== 0) console.log('  nested media at line', line, 'depth', d, s.slice(i, i + 60).replace(/\n/g, ' '));
}
