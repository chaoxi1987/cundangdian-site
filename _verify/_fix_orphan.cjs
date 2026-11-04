const fs = require('fs');
const P = 'F:/AI/网站/网站项目/tools/build.js';
const lines = fs.readFileSync(P, 'utf8').split('\n');
const start = lines.findIndex(l => l.trim() === "if (!site.emulator) return site.desc || '';");
if (start < 0) { console.log('没找到残留体'); process.exit(0); }
let end = start;
while (end < lines.length && lines[end] !== '    }') end++;
console.log('删除', start + 1, '到', end + 1);
lines.splice(start, end - start + 1);
fs.writeFileSync(P, lines.join('\n'), 'utf8');
