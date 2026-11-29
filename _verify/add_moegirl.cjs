/* 【2026-11-22 站长提醒】一次性脚本，早就跑过了，不要再运行：它会把已经删掉的站重新写回 data/sites.json。 */
/* 一次性：把 萌娘百科 加进 community/百科资料（含「萌」「娘」两个字，需重做字体子集） */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));
if (d.sites.some(s => s.id === 'moegirl')) { console.log('已存在，跳过'); process.exit(0); }
const maxOrder = Math.max(...d.sites.filter(s => s.cat === 'community').map(s => s.order || 0));
d.sites.push({
  id: 'moegirl',
  cat: 'community',
  name: '萌娘百科',
  url: 'https://zh.moegirl.org.cn/',
  desc: '二次元百科，游戏条目写得很细',
  tags: ['external'],
  icon: '萌',
  order: maxOrder + 1,
  home: false,
  lang: 'zh',
  access: 'cn-ok',
  verified: '',
  accessCheckedAt: '',
  sub: '百科资料'
});
fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('新增 moegirl，总站点', d.sites.length);
