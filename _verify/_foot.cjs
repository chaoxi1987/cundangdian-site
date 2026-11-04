const fs = require('fs');
const h = fs.readFileSync('dist/index.html', 'utf8');
const m = h.match(/<footer class="statusbar">[\s\S]*?<\/footer>/);
if (!m) { console.log('no footer'); process.exit(0); }
const f = m[0];
const buttons = (f.match(/<button/g) || []).length;
const segs = (f.match(/class="seg /g) || []).length;
console.log('buttons:', buttons, 'segs:', segs);
console.log('has motion-toggle:', f.includes('motion-toggle'), '| has 设置:', f.includes('>设置<'));
console.log(f.replace(/\s+/g, ' ').slice(0, 900));
