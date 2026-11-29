/* 【2026-11-22 站长提醒】一次性脚本，早就跑过了，不要再运行：它会把已经删掉的站重新写回 data/sites.json。 */
/* 追加一批中文站（hardware 类），自动补三个核验字段 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));

const ADD = [
  { id: 'yesky', name: '天极网', cat: 'hardware', sub: '装机资料', url: 'https://www.yesky.com/',
    desc: '老牌 IT 门户，硬件评测与装机内容', icon: '天' },
  { id: 'pcpop', name: '泡泡网', cat: 'hardware', sub: '装机资料', url: 'https://www.pcpop.com/',
    desc: '数码与硬件资讯，产品库查参数', icon: '泡' },
  { id: 'pcbeta', name: '远景论坛', cat: 'hardware', sub: '系统驱动', url: 'https://bbs.pcbeta.com/',
    desc: 'Windows 与黑苹果折腾社区，镜像和驱动帖多', icon: '远' },
  { id: 'itsk', name: 'IT天空', cat: 'hardware', sub: '系统驱动', url: 'https://www.itsk.com/',
    desc: '系统封装与优启通工具的作者站', icon: 'IT' },
  { id: 'wuyou', name: '无忧启动', cat: 'hardware', sub: '系统驱动', url: 'https://www.wuyou.net/',
    desc: '启动盘与 PE 的老论坛，教程堆得深', icon: '无' },
  { id: 'dism', name: 'Dism++', cat: 'hardware', sub: '系统驱动', url: 'https://www.chuyu.me/',
    desc: '系统映像精简与清理，装机前常备', icon: 'D' },
  { id: 'ruanmei', name: '软媒魔方', cat: 'hardware', sub: '系统驱动', url: 'https://mofang.ruanmei.com/',
    desc: 'Windows 系统设置与清理工具集', icon: '魔' }
];

const host = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch (e) { return ''; } };
const have = new Set(d.sites.map(s => host(s.url)));
const cat = (id) => d.categories.find(c => c.id === id);
let added = 0, skipped = [];

ADD.forEach(a => {
  if (have.has(host(a.url))) { skipped.push(a.name + '(已收录)'); return; }
  const c = cat(a.cat);
  if (!c) throw new Error('没有类目 ' + a.cat);
  if (c.subs && c.subs.length && c.subs.indexOf(a.sub) === -1) throw new Error(a.name + ' 的子分组 ' + a.sub + ' 不在 ' + a.cat + ' 里');
  if (d.sites.some(s => s.id === a.id)) throw new Error('id 重复 ' + a.id);
  const maxOrder = d.sites.filter(s => s.cat === a.cat).reduce((m, s) => Math.max(m, s.order || 0), 0);
  d.sites.push({
    id: a.id, cat: a.cat, name: a.name, url: a.url, desc: a.desc, tags: ['external'],
    icon: a.icon, order: maxOrder + 1, home: false, lang: 'zh', access: 'cn-ok',
    accessCheckedAt: '', verified: '', status: 'seed', sub: a.sub, added: '2026-11-04'
  });
  have.add(host(a.url));
  added++;
});

fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('新增', added, '条；站点总数', d.sites.length);
if (skipped.length) console.log('跳过：', skipped.join('、'));
d.categories.forEach(c => console.log(' ', c.name, d.sites.filter(s => s.cat === c.id).length));
