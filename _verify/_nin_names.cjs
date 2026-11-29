/* 只读：列出暂存 eshop 的 10 条 + 预检中文候选名缺字。不写任何数据。 */
const fs = require('fs'), path = require('path');
const PROJ = path.basename(path.dirname(__dirname)) === '网站项目'
  ? path.dirname(__dirname) : path.join(__dirname, '..', '网站项目');
const staged = JSON.parse(fs.readFileSync(path.join(PROJ, '_verify', '_deals', 'deals.json'), 'utf8'));
const charset = fs.readFileSync(path.join(PROJ, 'src', 'fonts', 'charset.txt'), 'utf8');

/* 中文候选名：只用有官方中文标题的；没有的留空，交站长定，不自编。 */
const CAND = {
  '70010000056315': '勇者斗恶龙 怪物仙境3 魔族王子与精灵的旅程',
  '70010000112479': '最终幻想7 重生',
  '70010000096733': '最终幻想7 重制版 INTERGRADE',
  '70010000038690': '刺客信条 艾吉奥合集',
  '70010000038868': '煮糊了！全都好吃',
  '70010000093416': '',
  '70010000010685': '刺客信条3 重制版',
  '70070000019286': '女神异闻录5 战略版 数字豪华版',
  '70070000014898': '无限神速斩 达伊的大冒险 数字豪华版',
  '70010000102007': '人中之龙 极3 / 极3外传 Dark Ties'
};

console.log('暂存 updated = ' + staged.updated);
console.log('--- eshop 新 10 条 ---');
(staged.sections.eshop || []).forEach((r, i) => {
  const id = (r.url.match(/D(\d+)/) || [])[1] || '?';
  const cand = CAND[id];
  let miss = '';
  if (cand) {
    const set = new Set();
    for (const ch of cand) if (!/\s/.test(ch) && !charset.includes(ch)) set.add(ch);
    miss = [...set].join('');
  }
  console.log([i + 1, id, r.name, r.orig + '→' + r.price, r.off, r.until,
    '候选中文=' + (cand === '' ? '(无·留站长定)' : cand),
    '缺字=' + (miss || '无')].join(' | '));
});
console.log('--- charset 字数 = ' + [...new Set(charset.replace(/\s/g, ''))].length);