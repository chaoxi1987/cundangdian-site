const fs = require('fs');
const p = 'F:/AI/网站/网站项目/src/css/site.css';
let s = fs.readFileSync(p, 'utf8');

const before = s;
/* 四处被 GBK 往返毁掉的 content 字符串：补回收起的三角和收尾引号 */
s = s.replace(
  /(\.side-details\[open\] \.side-details__hint::after \{ content: )"[^"\r\n]*; \}/,
  '$1"▾"; }'
);
s = s.replace(
  /(\.side-details:not\(\[open\]\) \.side-details__hint::after \{ content: )"[^"\r\n]*; \}/,
  '$1"▸"; }'
);
s = s.replace(
  /(\.site-group summary\.group-head::before \{ content: )"[^"\r\n]*";/,
  '$1"▸";'
);
s = s.replace(
  /(\.site-group details:not\(\[open\]\) > summary\.group-head::before \{ content: )"[^"\r\n]*";/,
  '$1"▸";'
);

fs.writeFileSync(p, s, 'utf8');
console.log('changed', before !== s);

/* 校验：注释外的引号必须成对 */
let i = 0, inC = false, inS = null, bad = [];
while (i < s.length) {
  const c = s[i], n = s[i + 1];
  if (inC) { if (c === '*' && n === '/') { inC = false; i += 2; continue; } i++; continue; }
  if (inS) {
    if (c === '\\') { i += 2; continue; }
    if (c === inS) { inS = null; i++; continue; }
    if (c === '\n') { bad.push(s.slice(0, i).split('\n').length); inS = null; }
    i++; continue;
  }
  if (c === '/' && n === '*') { inC = true; i += 2; continue; }
  if (c === '"' || c === "'") { inS = c; i++; continue; }
  if (c === '\uFFFD') bad.push(s.slice(0, i).split('\n').length);
  i++;
}
console.log('unterminated-or-bad lines', bad);
