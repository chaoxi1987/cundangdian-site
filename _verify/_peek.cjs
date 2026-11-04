const fs = require('fs');
const h = fs.readFileSync('F:/AI/网站/网站项目/dist/index.html', 'utf8');
const m = h.match(/<a class="rec-slot[^>]*>/g) || [];
console.log('count', m.length);
console.log(m.slice(0, 2).join('\n'));
