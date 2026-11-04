const fs = require('fs');
const p = 'F:/AI/网站/网站项目/src/css/_site.recovered.css';
let s = fs.readFileSync(p, 'utf8');
/* 去掉注释后再数坏字符：判断损坏是不是全在注释里 */
const noC = s.replace(/\/\*[\s\S]*?\*\//g, '');
const bad = (noC.match(/\uFFFD/g) || []).length;
console.log('bad chars outside comments:', bad);
console.log('cat-chips rule:', /\.cat-chips \{/.test(s));
console.log('media 640 present:', /@media \(max-width: 640px\)/.test(s));
if (bad) {
  const i = noC.indexOf('\uFFFD');
  console.log('ctx:', JSON.stringify(noC.slice(Math.max(0, i - 120), i + 60)));
}
