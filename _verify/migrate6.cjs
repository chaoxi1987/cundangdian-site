/* 12 类 → 6 类（2026-11-03，站长拍板）
   合并：platform+newgames / retro+handheld / community+guides / deals+cloud+webgames / gametools+assist / hardware
   只跑一次；跑完 sites.json 就是 6 类。 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));

const CAT = {
  platform: 'games', newgames: 'games',
  retro: 'retro', handheld: 'retro',
  community: 'community', guides: 'community',
  deals: 'deals', cloud: 'deals', webgames: 'deals',
  gametools: 'tools', assist: 'tools',
  hardware: 'hardware'
};

const SUB = {
  'platform/游戏商店': '游戏商店',
  'platform/资讯评测': '资讯评测',
  'platform/独立与文化': '独立与文化',
  'platform/更多资源': '更多资源',
  'newgames/发售日历': '发售日历',
  'retro/模拟器': '模拟器',
  'retro/开源复刻': '开源复刻',
  'retro/购买与资料': '资料与更多',
  'retro/更多资源': '资料与更多',
  'handheld/硬件': '掌机硬件与串流',
  'handheld/串流': '掌机硬件与串流',
  'handheld/系统': '掌机系统',
  'handheld/资讯': '资料与更多',
  'community/综合论坛': '综合论坛',
  'community/折扣社区': '折扣社区',
  'community/掌机与复古': '掌机与复古',
  'guides/中文攻略': '中文攻略',
  'guides/百科 wiki': '百科与考据',
  'guides/资料与考据': '百科与考据',
  'deals/比价查史低': '折扣与免费',
  'deals/免费领取': '折扣与免费',
  'cloud/云游戏': '云游戏',
  'cloud/云电脑': '云电脑',
  'webgames/国内小游戏': '在线小游戏',
  'webgames/海外小游戏': '在线小游戏',
  'gametools/修改器': '修改器与 Mod',
  'gametools/Mod 管理': '修改器与 Mod',
  'gametools/Mod 资源': '修改器与 Mod',
  'assist/加速器': '加速器',
  'assist/游戏库与画面': '画面与库',
  'assist/手柄与外设': '手柄与外设',
  'hardware/选配置': '选配置',
  'hardware/装系统': '装系统',
  'hardware/驱动与跑分': '驱动与跑分',
  'hardware/工具与资讯': '工具与资讯'
};

const old = {};
d.categories.forEach(c => { old[c.id] = c; });

/* 站点先改归属 */
d.sites.forEach(s => {
  const k = s.cat + '/' + s.sub;
  if (!SUB[k]) throw new Error('没写映射：' + k);
  s.cat = CAT[s.cat];
  s.sub = SUB[k];
});

const order = ['games', 'retro', 'community', 'deals', 'tools', 'hardware'];
const meta = {
  games: {
    name: '单机游戏', tab: '单机游戏', orb: 'teal', icon: 'bag', order: 10,
    subs: ['游戏商店', '资讯评测', '独立与文化', '发售日历', '更多资源'],
    tools: [], postCats: ['games', 'site'],
    intro: '找单机游戏的三条路：商店看现在卖什么、什么价；评测看值不值得买；独立与文化看小团队和行业里的话题。发售日历负责「什么时候上」，想蹲首发就盯那一组。最后的第三方资源站与本站无关，点开前先看清楚。'
  },
  retro: {
    name: '复古与掌机', tab: '复古与掌机', orb: 'yellow', icon: 'stick', order: 20,
    subs: ['模拟器', '开源复刻', '掌机系统', '掌机硬件与串流', '资料与更多'],
    tools: ['handheld'], postCats: ['games', 'news'],
    intro: '老游戏和掌机合成了一类：模拟器负责把老主机跑起来，开源复刻负责联机和改；另一半是掌机的硬件、系统、串流和资讯，从买到刷机到串流回电脑都在这里。开源复刻只开源引擎，素材要自备正版。圈子里的老帖子和改版交流在「攻略与社区」的掌机与复古那一组。'
  },
  community: {
    name: '攻略与社区', tab: '攻略与社区', orb: 'coral', icon: 'chat', order: 30,
    subs: ['综合论坛', '中文攻略', '百科与考据', '掌机与复古', '折扣社区'],
    tools: [], postCats: ['site', 'guide'],
    intro: '卡住了去哪儿问：中文攻略查流程，百科与考据查设定和冷知识，论坛发帖问人。掌机与复古是改机和模拟器的老圈子，折扣社区专盯打折信息。攻略类站点内容质量参差，看到「点此下载」先退一步。'
  },
  deals: {
    name: '折扣与云游戏', tab: '折扣与云游戏', orb: 'mint', icon: 'coin', order: 40,
    subs: ['折扣与免费', '云游戏', '云电脑', '在线小游戏'],
    tools: [], postCats: ['games'],
    intro: '同一个游戏在哪儿最便宜：比价站点查历史低价和跨区价格，免费领取盯每周白嫖。云游戏和云电脑解决「不想装机也想玩」，网页小游戏解决「现在就想玩两分钟」。价格随时在变，站内不存价，点进去以当时为准。'
  },
  tools: {
    name: '工具与辅助', tab: '工具与辅助', orb: 'grape', icon: 'chip', order: 50,
    subs: ['修改器与 Mod', '加速器', '画面与库', '手柄与外设'],
    tools: [], postCats: ['guide'],
    intro: '让游戏跑得更顺、更好看、更好操作：修改器和 Mod 改内容，加速器解决联机延迟，画面与库那一组管画质、帧数和库整理，手柄与外设管输入设备。加速器多为付费服务，买之前先看有没有试用。'
  },
  hardware: null // 沿用原对象
};

const cats = [];
order.forEach(id => {
  if (id === 'hardware') {
    const h = Object.assign({}, old.hardware, { order: 60 });
    cats.push(h);
    return;
  }
  const m = meta[id];
  const pool = d.sites.filter(s => s.cat === id);
  /* 每类挑 4 个排头：每个子分组取第一个上首页的，不满再按顺序补 */
  const picks = [];
  m.subs.forEach(sb => {
    if (picks.length >= 4) return;
    const hit = pool.find(s => s.sub === sb && s.home && !picks.includes(s.id));
    if (hit) picks.push(hit.id);
  });
  pool.forEach(s => { if (picks.length < 4 && s.home && !picks.includes(s.id)) picks.push(s.id); });

  cats.push({
    id, name: m.name, tab: m.tab, orb: m.orb, icon: m.icon, order: m.order,
    homeCard: true, subs: m.subs,
    chips: picks.map(sid => ({ siteId: sid, type: 'demo' })),
    intro: m.intro, tools: m.tools, postCats: m.postCats
  });
});

/* 兜底：还有站点落在被删掉的类里就报错 */
const alive = new Set(cats.map(c => c.id));
d.sites.forEach(s => { if (!alive.has(s.cat)) throw new Error('站点没归属：' + s.name + ' → ' + s.cat); });

d.categories = cats;
fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n');

cats.forEach(c => {
  const n = d.sites.filter(s => s.cat === c.id).length;
  const subs = {};
  d.sites.filter(s => s.cat === c.id).forEach(s => { subs[s.sub] = (subs[s.sub] || 0) + 1; });
  console.log(c.id.padEnd(10), String(n).padStart(3), '|', c.subs.map(sb => sb + ':' + (subs[sb] || 0)).join('  '), '| chips', c.chips.length);
});
console.log('总站点', d.sites.length, '类目', cats.length);
