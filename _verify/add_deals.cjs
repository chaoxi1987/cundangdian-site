/* 【2026-11-22 站长提醒】一次性脚本，早就跑过了，不要再运行：它会把已经删掉的站重新写回 data/sites.json。 */
/* 一次性：补 3 条折扣/商城站点到 sites.json（id 不与现有冲突，order 接在 deals 末尾） */
const fs = require('fs');
const path = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(path, 'utf8'));
const have = new Set(d.sites.map((s) => s.id));

const add = [
  {
    id: 'greenmangaming',
    cat: 'deals',
    name: 'GreenManGaming',
    url: 'https://www.greenmangaming.com/',
    desc: '正版 Key 商城，常年有折扣',
    tags: ['external'],
    icon: '',
    order: 103,
    home: false,
    lang: 'en',
    access: 'cn-ok',
    accessCheckedAt: '',
    verified: '',
    status: 'seed',
    owner_pick: false,
    pin: false,
    pinPromo: false,
    sub: '游戏商城'
  },
  {
    id: 'psprices',
    cat: 'deals',
    name: 'PSPrices',
    url: 'https://psprices.com/',
    desc: 'PSN 与 eShop 的价格历史',
    tags: ['external'],
    icon: '',
    order: 104,
    home: false,
    lang: 'en',
    access: 'unknown',
    accessCheckedAt: '',
    verified: '',
    status: 'seed',
    owner_pick: false,
    pin: false,
    pinPromo: false,
    sub: '折扣信息'
  },
  {
    id: 'deku-deals',
    cat: 'deals',
    name: 'Deku Deals',
    url: 'https://www.dekudeals.com/',
    desc: 'Switch 折扣与史低追踪',
    tags: ['external'],
    icon: '',
    order: 105,
    home: false,
    lang: 'en',
    access: 'unknown',
    accessCheckedAt: '',
    verified: '',
    status: 'seed',
    owner_pick: false,
    pin: false,
    pinPromo: false,
    sub: '折扣信息'
  }
];

let added = 0;
for (const s of add) {
  if (have.has(s.id)) continue;
  d.sites.push(s);
  added++;
}
fs.writeFileSync(path, JSON.stringify(d, null, 1) + '\n', 'utf8');
console.log('added', added, 'total', d.sites.length);
