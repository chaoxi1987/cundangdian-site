const fs = require('fs');
const P = 'F:/AI/网站/网站项目/src/css/site.css';
let s = fs.readFileSync(P, 'utf8');

const add = `
/* pill 里名字和数字都可能变长（装机与工具 70），一律不换行、不溢出 */
.cat-pill { min-width: 0; overflow: hidden; }
.cat-pill__name { white-space: nowrap; }
.cat-pill__num { margin-left: auto; white-space: nowrap; font-variant-numeric: tabular-nums; }
.cat-pill--start .cat-pill__name { color: var(--accent); }
`;
if (s.indexOf('.cat-pill--start .cat-pill__name') === -1) {
  s += add;
  fs.writeFileSync(P, s, 'utf8');
  console.log('pill css ok');
} else {
  console.log('already');
}
