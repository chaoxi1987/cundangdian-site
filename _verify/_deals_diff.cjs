/* 史低新旧对比（只读，不写任何数据）
 *
 * 为什么要它：站长 11-13 拍板「先只采不写，给我看新旧对比」，点头后才 --write。
 * 这份脚本把 data/deals.json（站上现在挂的）和 _verify/_deals/deals.json（刚采到的暂存）
 * 逐节逐条比一遍，输出人能看懂的三段：
 *   1) 还在的条目里，价格 / 折扣 / 截止时间有没有变
 *   2) 旧的有、新的没有 —— 折扣结束了（这是本轮最重要的发现）
 *   3) 新的有、旧的没有 —— 换源带进来的新条目
 *
 * 匹配口径：先按 url 的「身份段」比（Steam 取 appid、任天堂取 D 码、GOG 取 slug），
 * 不能只按整条 url 比 —— B2 换源后 Steam 的 url 从 /app/239140/Dying_Light/ 变成 /app/239140/，
 * 整条 url 比会把同一款游戏误判成「一条下架 + 一条新增」。
 *
 * 用法：node _verify/_deals_diff.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');

const PROJ = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname)
  : path.join(__dirname, '..', '网站项目');

function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

const OLD = readJson(path.join(PROJ, 'data', 'deals.json'));
const NEW = readJson(path.join(__dirname, '_deals', 'deals.json'));

if (!OLD) { console.log('读不到 data/deals.json'); process.exit(1); }
if (!NEW) { console.log('读不到 _verify/_deals/deals.json —— 采集还没跑完或没成功'); process.exit(1); }

/* 身份段：同一款游戏在换源前后 url 形态可能不同，只认里面那个不变的身份 */
function keyOf(url, name) {
  const u = String(url || '');
  let m = /store\.steampowered\.com\/app\/(\d+)/.exec(u);
  if (m) return 'steam:' + m[1];
  m = /\/item\/software\/(D?\d+)/.exec(u);
  if (m) return 'nin:' + m[1].replace(/^D/, '');
  m = /gog\.com\/[a-z\-]*\/?game\/([a-z0-9_]+)/.exec(u);
  if (m) return 'gog:' + m[1];
  m = /epicgames\.com\/[a-z\-]*\/?p\/([a-z0-9\-]+)/.exec(u);
  if (m) return 'epic:' + m[1];
  return 'name:' + String(name || '').trim();
}

const SECTIONS = [
  ['free', '免费 / 限免'],
  ['steam', 'Steam 史低'],
  ['third', '其他第三方（GOG）'],
  ['eshop', '任天堂数字版（日服）'],
  ['cartridge', '实体卡带'],
  ['ps', 'PS'],
  ['xbox', 'Xbox'],
];

function rows(d, k) { return ((d.sections || {})[k] || []); }

const out = [];
function say(s) { out.push(s); }

say('# 史低新旧对比（' + (OLD.updated || '?') + ' → ' + (NEW.updated || '?') + '）');
say('');
say('左＝站上现在挂的，右＝刚采到的暂存。**这一步没有写盘**，data/deals.json 还是旧的。');
say('');

let totalChanged = 0, totalGone = 0, totalNew = 0, totalUntilFixed = 0;

SECTIONS.forEach(([k, label]) => {
  const a = rows(OLD, k), b = rows(NEW, k);
  if (!a.length && !b.length) return;
  say('## ' + label + '（旧 ' + a.length + ' 条 → 新 ' + b.length + ' 条）');
  say('');

  const bMap = new Map();
  b.forEach(r => bMap.set(keyOf(r.url, r.name), r));
  const aKeys = new Set(a.map(r => keyOf(r.url, r.name)));

  /* 1) 两边都有的：比价格 / 折扣 / 截止时间 */
  const changed = [], untilFixed = [], same = [];
  a.forEach(r => {
    const n = bMap.get(keyOf(r.url, r.name));
    if (!n) return;
    const bits = [];
    if (r.price !== n.price) bits.push('价 ' + r.price + ' → ' + n.price);
    if (r.orig !== n.orig) bits.push('原价 ' + r.orig + ' → ' + n.orig);
    if (r.off !== n.off) bits.push('折 ' + r.off + ' → ' + n.off);
    if (r.until !== n.until) bits.push('截止 ' + r.until + ' → ' + n.until);
    if (bits.length) {
      changed.push('- **' + r.name + '**：' + bits.join('；'));
      if (r.until === '见商店页' && n.until !== '见商店页') untilFixed.push(r.name);
    } else {
      same.push(r.name);
    }
  });

  if (changed.length) { say('**价格 / 截止时间有变化：**'); changed.forEach(s => say(s)); say(''); }
  if (untilFixed.length) {
    totalUntilFixed += untilFixed.length;
    say('**「见商店页」换成了真截止时间（' + untilFixed.length + ' 条）：** ' + untilFixed.join('、'));
    say('');
  }
  if (same.length) { say('没变（' + same.length + ' 条）：' + same.join('、')); say(''); }

  /* 2) 旧的有、新的没有 = 折扣结束了 */
  const gone = a.filter(r => !bMap.has(keyOf(r.url, r.name)));
  if (gone.length) {
    totalGone += gone.length;
    say('**折扣已结束 / 本轮没采到（旧的有、新的没有）：**');
    gone.forEach(r => say('- ~~' + r.name + '~~ ' + r.price + ' ' + r.off + '（原截止 ' + r.until + '）'));
    say('');
  }

  /* 3) 新的有、旧的没有 = 换源带进来的 */
  const added = b.filter(r => !aKeys.has(keyOf(r.url, r.name)));
  if (added.length) {
    totalNew += added.length;
    say('**新进来的：**');
    added.forEach(r => say('- ' + r.name + ' ' + r.orig + ' → ' + r.price + ' ' + r.off + '（截止 ' + r.until + '）'));
    say('');
  }

  totalChanged += changed.length;
});

/* 本周简表
 * 注意：week-deals.json 只在 deal_collect.py 的 --write 分支里生成，
 * 「先只采不写」这一步它根本不存在，直接读会报成「新 0 条」——那是假的。
 * 所以这里按采集器同一条规则推算一遍：free + steam + third 按折扣从大到小取前 8，
 * price 拼成「现价 折扣」。规则与 deal_collect.py 的 discount_num / WEEK_LIMIT 一致。 */
const WEEK_LIMIT = 8;
function discountNum(r) {
  const m = /^-(\d+)%$/.exec(String(r.off || ''));
  return m ? parseInt(m[1], 10) : 0;
}
function weekRows(d) {
  const s = d.sections || {};
  return [].concat(s.free || [], s.steam || [], s.third || [])
    .slice()
    .sort((x, y) => discountNum(y) - discountNum(x))
    .slice(0, WEEK_LIMIT)
    .map(r => ({ name: r.name, price: r.price + ' ' + r.off, url: r.url }));
}
const ow = readJson(path.join(PROJ, 'data', 'week-deals.json')) || { rows: [] };
const nwRows = weekRows(NEW);
say('## 本周简表 /week/（旧 ' + (ow.rows || []).length + ' 条 → 新 ' + nwRows.length + ' 条）');
say('');
say('旧（站上现在挂的）：' + (ow.rows || []).map(r => r.name + ' ' + r.price).join(' / '));
say('');
say('新（按采集器同一规则推算，**尚未写盘**）：' + nwRows.map(r => r.name + ' ' + r.price).join(' / '));
say('');

say('---');
say('');
say('合计：改价/改截止 ' + totalChanged + ' 条 · 折扣结束 ' + totalGone + ' 条 · 新进 ' + totalNew +
  ' 条 · 「见商店页」补成真截止 ' + totalUntilFixed + ' 条');

const text = out.join('\n');
const dest = path.join(PROJ, 'docs', 'reports', '史低新旧对比-2026-11-13.md');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, text, 'utf8');
console.log(text);
console.log('\n[已写] ' + dest);
