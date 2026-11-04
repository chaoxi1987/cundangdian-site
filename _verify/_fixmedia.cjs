const fs = require('fs');
const p = 'F:/AI/网站/网站项目/src/css/site.css';
let s = fs.readFileSync(p, 'utf8');

/* 找到「没有 @media 开头、却直接跟着移动端规则」的位置，补回那一行 */
const anchor = '\n  .tool-split { grid-template-columns: 1fr; }';
const i = s.indexOf(anchor);
if (i < 0) { console.log('anchor not found'); process.exit(1); }
const before = s.slice(Math.max(0, i - 120), i);
console.log('before:', JSON.stringify(before));

if (!/@media/.test(before)) {
  s = s.slice(0, i) + '\n@media (max-width: 640px) {' + s.slice(i);
  fs.writeFileSync(p, s, 'utf8');
  console.log('inserted @media at char', i);
} else {
  console.log('前 120 字里已有 @media，未改动');
}

/* 顺手把注释里的乱码清掉（只清注释，不动规则） */
let out = s.replace(/\/\*[^*]*\*\//g, m => (/[\uE000-\uF8FF]|\uFFFD/.test(m) ? m : m));
