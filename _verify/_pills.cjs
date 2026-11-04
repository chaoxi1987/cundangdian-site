const fs = require('fs');
const h = fs.readFileSync('F:/AI/网站/网站项目/dist/index.html', 'utf8');
const m = h.match(/<a class="cat-pill[^>]*>[\s\S]*?<\/a>/g) || [];
m.forEach(x => console.log(x.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()));
