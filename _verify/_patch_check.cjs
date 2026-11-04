const fs = require('fs');
const P = 'F:/AI/网站/_verify/check.cjs';
let s = fs.readFileSync(P, 'utf8');

// 首页现在多了一个「新手入口」pill（data-start），统计类目卡时只数带 data-cat 的
const re = /home\.match\(\/<a class="cat-pill\/g\)/g;
const before = (s.match(/<a class="cat-pill\/g/g) || []).length;
s = s.split('<a class="cat-pill\\/g').join('<a class="cat-pill[^"]*"[^>]*data-cat=\\/g');
fs.writeFileSync(P, s, 'utf8');
console.log('替换次数', before);
