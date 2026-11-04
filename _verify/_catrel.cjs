const fs = require('fs');
const path = require('path');
const D = path.join(__dirname, '..', 'dist', 'c');
for (const id of ['hardware', 'retro', 'deals', 'cloud']) {
  const h = fs.readFileSync(path.join(D, id, 'index.html'), 'utf8');
  const i = h.indexOf('cat-rel');
  const tail = i < 0 ? '(无)' : h.slice(i - 40);
  const clean = tail
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 700);
  console.log('\n### ' + id + '\n' + clean);
}
