/* 一次性：给最近这批新站写 added（本周新增用），老站点不动 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));
const IDS = ['crazygames', 'poki', 'xbox-cloud', '4gamer', 'thunderstore',
  'special-k', 'reshade', 'gamekee', 'greenmangaming', 'psprices', 'deku-deals', 'moegirl'];
let n = 0;
d.sites.forEach(s => {
  if (IDS.indexOf(s.id) > -1) { s.added = '2026-11-04'; n++; }
});
fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('打了 added 的站', n, '条');
