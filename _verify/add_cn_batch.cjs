/* 【2026-11-22 站长提醒】一次性脚本，早就跑过了，不要再运行：它会把已经删掉的站重新写回 data/sites.json。 */
const fs = require('fs');
const P = 'F:/AI/网站/网站项目/sites.json';
const d = JSON.parse(fs.readFileSync(P, 'utf8'));

const NEW = [
  { id: 'vgtime', cat: 'games', sub: '资讯评测', name: '游戏时光', url: 'https://www.vgtime.com/', desc: '中文主机评测与攻略库', icon: '时', lang: 'zh', access: 'cn-ok' },
  { id: 'sina-games', cat: 'games', sub: '资讯评测', name: '新浪游戏', url: 'https://games.sina.com.cn/', desc: '综合游戏新闻与专区', icon: '新', lang: 'zh', access: 'cn-ok' },
  { id: 'netease-games', cat: 'games', sub: '资讯评测', name: '网易游戏', url: 'https://play.163.com/', desc: '网易旗下游戏与资讯', icon: '易', lang: 'zh', access: 'cn-ok' },
  { id: 'tencent-games', cat: 'games', sub: '资讯评测', name: '腾讯游戏频道', url: 'https://news.qq.com/ch/games', desc: '腾讯新闻的游戏频道', icon: '腾', lang: 'zh', access: 'cn-ok' },
  { id: 'youxiputao', cat: 'games', sub: '独立文化', name: '游戏葡萄', url: 'https://youxiputao.com/', desc: '游戏行业观察与访谈', icon: '葡', lang: 'zh', access: 'cn-ok' },
  { id: '17173', cat: 'community', sub: '综合论坛', name: '17173', url: 'https://www.17173.com/', desc: '老牌游戏门户与论坛', icon: '1', lang: 'zh', access: 'cn-ok' },
  { id: 'stage1st', cat: 'community', sub: '综合论坛', name: 'Stage1st', url: 'https://stage1st.com/', desc: '老玩家聚集的讨论区', icon: 'S', lang: 'zh', access: 'cn-ok' },
  { id: 'taptap', cat: 'community', sub: '综合论坛', name: 'TapTap', url: 'https://www.taptap.cn/', desc: '手游社区，评分与讨论', icon: 'T', lang: 'zh', access: 'cn-ok' },
  { id: 'smzdm', cat: 'deals', sub: '折扣信息', name: '什么值得买', url: 'https://www.smzdm.com/', desc: '硬件与外设的比价爆料', icon: '值', lang: 'zh', access: 'cn-ok' },
  { id: 'obs', cat: 'tools', sub: '画面与外设', name: 'OBS Studio', url: 'https://obsproject.com/', desc: '免费录屏与串流', icon: 'O', lang: 'en', access: 'cn-ok' }
];

const ids = new Set(d.sites.map(s => s.id));
const urls = new Set(d.sites.map(s => s.url));
let order = Math.max(...d.sites.map(s => s.order || 0));

NEW.forEach(n => {
  if (ids.has(n.id)) throw new Error('id 重复: ' + n.id);
  if (urls.has(n.url)) throw new Error('url 重复: ' + n.url);
  const c = d.categories.find(x => x.id === n.cat);
  if (!c) throw new Error('类目不存在: ' + n.cat);
  if ((c.subs || []).indexOf(n.sub) < 0) throw new Error('sub 不在 ' + n.cat + ' 的列表里: ' + n.sub);
  order += 1;
  d.sites.push({
    id: n.id, cat: n.cat, name: n.name, url: n.url, desc: n.desc,
    tags: ['external'], icon: n.icon, order: order, home: false,
    lang: n.lang, access: n.access, accessCheckedAt: '', verified: '',
    sub: n.sub, added: '2026-11-04'
  });
  ids.add(n.id); urls.add(n.url);
});

fs.writeFileSync(P, JSON.stringify(d, null, 2) + '\n', 'utf8');
console.log('sites', d.sites.length);
d.categories.forEach(c => {
  const n = d.sites.filter(s => s.cat === c.id).length;
  console.log(c.name, n);
});
