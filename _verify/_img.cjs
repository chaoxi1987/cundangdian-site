const fs = require('fs');
const path = require('path');
const h = fs.readFileSync('dist/c/deals/index.html', 'utf8');
const imgs = [...h.matchAll(/<img[^>]*>/g)].map(m => m[0]).slice(0, 6);
console.log(imgs.join('\n'));
console.log('--- files ---');
for (const p of ['dist/img/covers', 'dist/img']) {
  if (fs.existsSync(p)) console.log(p, fs.readdirSync(p).slice(0, 10));
}
