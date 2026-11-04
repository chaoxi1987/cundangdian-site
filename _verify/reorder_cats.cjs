/* 一次性：把「装机系统」提到第二位 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));
const order = ['games', 'hardware', 'retro', 'community', 'deals', 'tools'];
order.forEach((id, i) => {
  const c = d.categories.find(x => x.id === id);
  if (!c) throw new Error('找不到类目 ' + id);
  c.order = i + 1;
});
d.categories.sort((a, b) => a.order - b.order);
fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log(d.categories.map(c => c.order + '.' + c.name).join('  '));
