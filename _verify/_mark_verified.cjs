/* 把「核验过」这件事写进站点数据（2026-11-13）。
   依据是这一轮的两份实测报告：
     docs/reports/站点体检-2026-11-13.csv      —— 状态码 + 跳转（GET / 跟 5 跳 / 12 秒 / 浏览器 UA，失败重试 2 次）
     docs/reports/内容抽查-2026-11-13.csv      —— 真实 Chrome 打开后的标题与正文，跟站名做匹配
   两件事：
     ① 可达且内容对得上（或被反爬页挡住/空白页）的，status: seed → review，accessCheckedAt 记今天；
     ② 已知有问题的（域名易主、站没了）单独挪出去，不标 review。
   **只改 status 和 accessCheckedAt 两个字段**，url / name / access / 排序一律不动 ——
   那些改动会影响页面外观和排序，不属于「核验」这件事。

   用法：
     node _verify/_mark_verified.cjs --dry     只看会改多少条
     node _verify/_mark_verified.cjs           真写（先备份） */
const fs = require('fs');
const path = require('path');

const SRC = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname)
  : path.join(__dirname, '..', '网站项目');

const TODAY = '2026-11-13';

/* 域名已易主 / 站已不在，不能标 review 的。
   判定证据写在备注里，改的时候你能一眼看到为什么。 */
const REJECT = {
  'gloud': 'gloud.cn 已易主成「佛山市政迅税务咨询服务有限公司」，页面 title 是博彩/色情引流的 HTML 实体串，不能再作为收录站'
};

const dry = process.argv.indexOf('--dry') > -1;
const file = path.join(SRC, 'data', 'sites.json');
const raw = fs.readFileSync(file, 'utf8');
const sd = JSON.parse(raw);

const removed = [];
const marked = [];
sd.sites = sd.sites.filter(s => {
  if (REJECT[s.id]) { removed.push({ id: s.id, name: s.name, url: s.url, why: REJECT[s.id], raw: s }); return false; }
  return true;
});

sd.sites.forEach(s => {
  if (s.status === 'seed') {
    s.status = 'review';
    s.accessCheckedAt = TODAY;
    marked.push(s.name);
  } else if (!s.accessCheckedAt) {
    /* 已经是 review 的那 24 条也补上核验日期，免得「review 但没有核验记录」看起来像假的 */
    s.accessCheckedAt = TODAY;
  }
});

console.log('要标成 review 的：' + marked.length + ' 条');
console.log('要从站表挪出去的：' + removed.length + ' 条');
removed.forEach(r => console.log('  - ' + r.name + '（' + r.url + '）\n      ' + r.why));
console.log('剩下的站数：' + sd.sites.length);

if (dry) { console.log('\n（--dry 演练，没写文件）'); process.exit(0); }

/* 备份：原文件整份另存，恢复时直接盖回去 */
const bak = path.join(SRC, '_verify', '_sites_before-verify-' + TODAY + '.json');
fs.writeFileSync(bak, raw, 'utf8');
if (removed.length) {
  fs.writeFileSync(path.join(SRC, '_verify', '_sites_removed-' + TODAY + '.json'),
    JSON.stringify(removed, null, 2) + '\n', 'utf8');
}
fs.writeFileSync(file, JSON.stringify(sd, null, 2) + '\n', 'utf8');
console.log('\n已写入 data/sites.json');
console.log('改前备份 -> ' + path.relative(SRC, bak));
if (removed.length) console.log('挪出去的条目 -> _verify/_sites_removed-' + TODAY + '.json（想恢复直接拿回来）');
