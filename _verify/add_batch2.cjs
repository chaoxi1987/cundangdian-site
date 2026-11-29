/* 【2026-11-22 站长提醒】一次性脚本，早就跑过了，不要再运行：它会把已经删掉的站重新写回 data/sites.json。 */
/* 一次性：按分类补 8 个站（域名已用 probe_more.cjs 探过，能打开） */
const fs = require('fs');
const p = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(p, 'utf8'));

const base = {
  tags: ['external'], icon: '', accessCheckedAt: '', verified: '', status: 'seed',
  owner_pick: false, pin: false, pinPromo: false, home: false
};

const add = [
  { id: 'crazygames', cat: 'games', sub: '网页小游戏', name: 'CrazyGames',
    url: 'https://www.crazygames.com/', desc: '网页小游戏合集，点开就玩', lang: 'en', access: 'cn-ok' },
  { id: 'poki', cat: 'games', sub: '网页小游戏', name: 'Poki',
    url: 'https://poki.com/zh', desc: '网页小游戏，有中文界面', lang: 'zh-partial', access: 'cn-ok' },
  { id: 'xbox-cloud', cat: 'games', sub: '云端游戏', name: 'Xbox 云游戏',
    url: 'https://www.xbox.com/zh-CN/play', desc: 'Game Pass 云游玩入口', lang: 'zh', access: 'unknown' },
  { id: '4gamer', cat: 'games', sub: '资讯评测', name: '4Gamer',
    url: 'https://www.4gamer.net/', desc: '日本游戏新闻与评测', lang: 'ja', access: 'cn-ok' },
  { id: 'thunderstore', cat: 'tools', sub: '修改模组', name: 'Thunderstore',
    url: 'https://thunderstore.io/', desc: 'Unity 游戏的模组仓库', lang: 'en', access: 'cn-ok' },
  { id: 'special-k', cat: 'tools', sub: '画面与库', name: 'Special K',
    url: 'https://www.special-k.info/', desc: '给 PC 游戏补 HDR 与帧率', lang: 'en', access: 'cn-ok' },
  { id: 'reshade', cat: 'tools', sub: '画面与库', name: 'ReShade',
    url: 'https://reshade.me/', desc: '通用画面后处理，调色与锐化', lang: 'en', access: 'cn-ok' },
  { id: 'gamekee', cat: 'community', sub: '百科资料', name: 'GameKee',
    url: 'https://www.gamekee.com/', desc: '手游与单机的攻略百科', lang: 'zh', access: 'cn-ok' },
  { id: 'moegirl', cat: 'community', sub: '百科资料', name: '萌娘百科',
    url: 'https://zh.moegirl.org.cn/', desc: '二次元向的条目百科', lang: 'zh', access: 'cn-ok' }
];

const have = new Set(d.sites.map((s) => s.id));
let n = 0;
for (const s of add) {
  if (have.has(s.id)) continue;
  const maxOrder = d.sites.filter((x) => x.cat === s.cat)
    .reduce((m, x) => Math.max(m, x.order || 0), 0);
  d.sites.push(Object.assign({}, base, s, { order: maxOrder + 1 }));
  n++;
}
fs.writeFileSync(p, JSON.stringify(d, null, 1) + '\n', 'utf8');
console.log('added', n, 'total', d.sites.length);
