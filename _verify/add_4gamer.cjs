/* 【2026-11-22 站长提醒】一次性脚本，早就跑过了，不要再运行：它会把已经删掉的站重新写回 data/sites.json。 */
/* 一次性：把 4Gamer 加回 games/资讯评测（lang: ja） */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));
if (d.sites.some(s => s.id === '4gamer')) { console.log('已存在，跳过'); process.exit(0); }
const maxOrder = Math.max(...d.sites.filter(s => s.cat === 'games').map(s => s.order || 0));
d.sites.push({
  id: '4gamer',
  cat: 'games',
  name: '4Gamer',
  url: 'https://www.4gamer.net/',
  desc: '日本游戏新闻与评测，主机和 PC 都有',
  tags: ['external'],
  icon: '4',
  order: maxOrder + 1,
  home: false,
  lang: 'ja',
  access: 'unknown',
  verified: '',
  accessCheckedAt: '',
  sub: '资讯评测'
});
fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('新增 4gamer，总站点', d.sites.length);
