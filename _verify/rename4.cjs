/* 一次性：6 个类目改 4 字名 + 二级分组重排（2026-11-03） */
const fs = require('fs');
const path = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(path, 'utf8'));

const META = {
  games: {
    name: '单机游戏',
    subs: ['游戏商店', '资讯评测', '独立文化', '云端游戏', '网页小游戏', '更多资源'],
    intro: '找单机游戏的三条路：商店看现在卖什么、什么价；资讯评测看值不值得买；独立文化看独立作品和行业话题。云端游戏和网页小游戏管「不想装机也想玩」——云游戏串流跑 3A，网页小游戏开浏览器就能玩两分钟。最后的第三方资源站与本站无关，点开前先看清楚。',
  },
  retro: {
    name: '复古掌机',
    subs: ['模拟器', '开源复刻', '掌机系统', '硬件串流', '资料资讯', '更多资源'],
    intro: '老游戏和掌机合成了一类：模拟器负责把老主机跑起来，开源复刻负责联机和改；另一半是掌机的系统、硬件、串流和资讯，从买到刷机到串流回电脑都在这里。开源复刻只开源引擎，素材要自备正版。圈子里的老帖子和改版交流在「攻略社区」的掌机复古那一组。',
  },
  community: {
    name: '攻略社区',
    subs: ['综合论坛', '中文攻略', '百科资料', '掌机复古'],
    intro: '卡住了去哪里问：中文攻略查流程，百科资料查设定和冷知识，论坛发帖问人。掌机复古是改机和模拟器的老圈子。攻略类站点内容质量参差，看到「点此下载」先退一步。',
  },
  deals: {
    name: '游戏史低',
    subs: ['史低与免费', '折扣社区'],
    intro: '同一个游戏在哪里买得划算：史低与免费盯历史低价、跨区价格和每周免费额度，折扣社区是玩家自己盯出来的线索。价格随时在变，站内不存价，点进去以当时为准。',
  },
  tools: {
    name: '辅助工具',
    subs: ['修改模组', '网络加速', '画面与库', '手柄外设'],
    intro: '让游戏跑得更顺、更好看、更好操作：修改模组改内容，网络加速解决联机延迟，画面与库管画质、帧数和库整理，手柄外设管输入设备。加速多是付费服务，买之前先看有没有试用。',
  },
  hardware: {
    name: '装机系统',
    subs: ['选购参考', '系统安装', '驱动跑分', '资讯工具'],
    intro: '装机是一条流程：选购参考看档位，系统安装把机器点亮，驱动跑分确认性能。天梯图和对比站用来判断档位，预算、配置单、电源三件套在站内自己算。系统只推荐微软官方镜像，启动盘用 Ventoy 或 Rufus，不要用第三方精简版。显卡驱动去 NVIDIA / AMD 官网，跑分用 3DMark。价格每天都在动，站内不存价格。',
  },
};

/* 旧 (cat, sub) → 新 (cat, sub)，没列出的保持原类原组 */
const MOVE = {
  'games|发售日历': ['games', '资讯评测'],
  'games|独立与文化': ['games', '独立文化'],
  'deals|云游戏': ['games', '云端游戏'],
  'deals|云电脑': ['games', '云端游戏'],
  'deals|在线小游戏': ['games', '网页小游戏'],
  'deals|折扣与免费': ['deals', '史低与免费'],
  'community|百科与考据': ['community', '百科资料'],
  'community|掌机与复古': ['community', '掌机复古'],
  'community|折扣社区': ['deals', '折扣社区'],
  'retro|掌机硬件与串流': ['retro', '硬件串流'],
  'retro|资料与资讯': ['retro', '资料资讯'],
  'tools|修改器与 Mod': ['tools', '修改模组'],
  'tools|加速器': ['tools', '网络加速'],
  'tools|手柄与外设': ['tools', '手柄外设'],
  'hardware|选配置': ['hardware', '选购参考'],
  'hardware|装系统': ['hardware', '系统安装'],
  'hardware|驱动与跑分': ['hardware', '驱动跑分'],
  'hardware|工具与资讯': ['hardware', '资讯工具'],
};

const out = [];
d.sites.forEach(function (s) {
  const key = s.cat + '|' + s.sub;
  const to = MOVE[key];
  if (to) { s.cat = to[0]; s.sub = to[1]; }
  out.push(s);
});

/* 按 META.subs 的顺序重排，重编 order，chips 取每组第一个（最多 4 个） */
const finalSites = [];
d.categories.forEach(function (c) {
  const m = META[c.id];
  if (!m) throw new Error('缺少类目配置: ' + c.id);
  c.name = m.name;
  c.tab = m.name;
  c.subs = m.subs.slice();
  c.intro = m.intro;
  m.subs.forEach(function (sub) {
    const inGroup = out.filter(function (s) { return s.cat === c.id && s.sub === sub; });
    if (!inGroup.length) throw new Error('空分组: ' + c.id + ' / ' + sub);
    inGroup.forEach(function (s) { finalSites.push(s); });
  });
});

/* 校验：没有站点落在未声明的分组里 */
const known = new Set();
d.categories.forEach(function (c) { META[c.id].subs.forEach(function (s) { known.add(c.id + '|' + s); }); });
d.sites.forEach(function (s) {
  if (!known.has(s.cat + '|' + s.sub)) throw new Error('分组未声明: ' + s.cat + '|' + s.sub + ' / ' + s.name);
});

finalSites.forEach(function (s, i) { s.order = i + 1; });
d.sites = finalSites;
d.categories.sort(function (a, b) { return a.order - b.order; });
d.categories.forEach(function (c, i) {
  c.order = (i + 1) * 10;
  const firsts = [];
  c.subs.forEach(function (sub) {
    const hit = d.sites.filter(function (s) { return s.cat === c.id && s.sub === sub; })
      .sort(function (a, b) { return a.order - b.order; })[0];
    if (hit && firsts.indexOf(hit.id) < 0) firsts.push(hit.id);
  });
  c.chips = firsts.slice(0, 4);
});

fs.writeFileSync(path, JSON.stringify(d, null, 2) + '\n', 'utf8');

console.log('类目：');
d.categories.forEach(function (c) {
  const s = d.sites.filter(function (x) { return x.cat === c.id; });
  const g = {};
  s.forEach(function (x) { g[x.sub] = (g[x.sub] || 0) + 1; });
  console.log('  ' + c.name + ' (' + c.id + ') 共 ' + s.length + ' → ' + Object.keys(g).map(function (k) { return k + ':' + g[k]; }).join(' | '));
});
console.log('站点总数: ' + d.sites.length);
