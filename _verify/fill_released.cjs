/* 一次性：补掌机发布时间（来源见 docs/站内工具审核-2026-11-03.md 备注） */
const fs = require('fs');
const p = 'data/handhelds.json';
const db = JSON.parse(fs.readFileSync(p, 'utf8'));

const REL = {
  'rg35xx-plus': '2023-11',
  'rg35xx-h': '2024-01',
  'rg405m': '2023-03',
  'rg556': '2024-03',
  'miyoo-mini-plus': '2023-03',
  'rp5': '2024-09',
  'odin2-mini': '2024-05',
  'rgb30': '2023-09'
};

let n = 0;
db.handhelds.forEach(h => {
  if (REL[h.id] && !h.released) { h.released = REL[h.id]; n++; }
});

fs.writeFileSync(p, JSON.stringify(db, null, 2) + '\n', 'utf8');
console.log('filled', n, 'of', db.handhelds.length);
db.handhelds.forEach(h => console.log(h.id, '->', h.released || '(空)'));
