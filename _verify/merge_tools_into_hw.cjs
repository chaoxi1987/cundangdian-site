/* 按 BB 评审第 3 节调整：辅助工具并入装机系统（改名「装机与工具」），整类排到最后 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));

const tools = d.categories.find(c => c.id === 'tools');
const hw = d.categories.find(c => c.id === 'hardware');
if (!tools || !hw) throw new Error('找不到类目');

console.log('合并前 tools 子分组：', tools.subs.join(' / '));
tools.subs.forEach(s => console.log('  ', s, d.sites.filter(x => x.cat === 'tools' && x.sub === s).length));
console.log('合并前 hardware 子分组：', hw.subs.join(' / '));

// 工具类站点全部改挂到 hardware，子分组沿用原名
d.sites.forEach(s => { if (s.cat === 'tools') s.cat = 'hardware'; });

// 合并后的子分组顺序：先硬件两条，再工具三条
const mergedSubs = [];
hw.subs.forEach(s => mergedSubs.push(s));
tools.subs.forEach(s => { if (mergedSubs.indexOf(s) === -1) mergedSubs.push(s); });
hw.subs = mergedSubs;
hw.name = '装机与工具';
hw.tab = '装机与工具';

// 去掉 tools 类目
d.categories = d.categories.filter(c => c.id !== 'tools');

// 顺序：复古掌机 → 单机游戏 → 游戏史低 → 攻略社区 → 装机与工具
const order = ['retro', 'games', 'deals', 'community', 'hardware'];
order.forEach((id, i) => {
  const c = d.categories.find(x => x.id === id);
  if (!c) throw new Error('缺类目 ' + id);
  c.order = i + 1;
});
d.categories.sort((a, b) => a.order - b.order);

// 每个站点的 order 在类目内重排，保证分组连续
order.forEach(id => {
  const list = d.sites.filter(s => s.cat === id);
  let n = 0;
  const subs = d.categories.find(c => c.id === id).subs || [];
  const seq = subs.concat(['']);
  seq.forEach(sub => {
    list.filter(s => (s.sub || '') === sub).forEach(s => { s.order = ++n; });
  });
});

fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('\n合并后：');
d.categories.forEach(c => console.log(' ', c.order, c.name, c.id, d.sites.filter(s => s.cat === c.id).length, '|', (c.subs || []).join(' / ')));
