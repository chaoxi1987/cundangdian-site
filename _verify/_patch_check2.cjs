const fs = require('fs');
const P = 'F:/AI/网站/_verify/check.cjs';
let s = fs.readFileSync(P, 'utf8');

const from = '/<a class="cat-pill/g';
const to = '/<a class="cat-pill[^"]*"[^>]*data-cat=/g';
const n = s.split(from).length - 1;
s = s.split(from).join(to);

fs.writeFileSync(P, s, 'utf8');
console.log('replaced', n);
