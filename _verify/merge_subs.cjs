/* 二级分组合并（站长说「有些可以合并」）：
   1) 攻略社区：掌机复古 3 条 → 综合论坛（都是论坛/贴吧，本来就不是「攻略」）
   2) 辅助工具：手柄外设 3 条 → 画面与库，并把这一组改名「画面与外设」
   单机游戏的「独立文化」保留：机核/游研社/indienova 和资讯站不是一回事。 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));

function cat(id) {
  const c = d.categories.find(x => x.id === id);
  if (!c) throw new Error('没有类目 ' + id);
  return c;
}

/* 1. 攻略社区 */
const cm = cat('community');
d.sites.forEach(s => {
  if (s.cat === 'community' && s.sub === '掌机复古') s.sub = '综合论坛';
});
cm.subs = cm.subs.filter(x => x !== '掌机复古');

/* 2. 辅助工具 */
const tl = cat('tools');
d.sites.forEach(s => {
  if (s.cat === 'tools' && s.sub === '手柄外设') s.sub = '画面与库';
});
tl.subs = tl.subs.map(x => (x === '画面与库' ? '画面与外设' : x)).filter(x => x !== '手柄外设');

fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');

const count = {};
d.sites.forEach(s => { const k = s.cat + '|' + s.sub; count[k] = (count[k] || 0) + 1; });
d.categories.forEach(c => {
  console.log(c.name + '：' + c.subs.map(k => k + ' ' + (count[c.id + '|' + k] || 0)).join(' / '));
});
