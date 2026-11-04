const fs = require('fs');
const s = fs.readFileSync('F:/AI/网站/网站项目/src/css/site.css', 'utf8');
const i = s.indexOf('.cat-pills {');
console.log('index', i, 'of', s.length);
console.log('---context---');
console.log(s.slice(Math.max(0, i - 700), i + 120));
