const fs = require('fs');

/* 1) 去掉 site.css 的 BOM（PowerShell Set-Content 加的） */
const CSS = 'F:/AI/网站/网站项目/src/css/site.css';
let css = fs.readFileSync(CSS, 'utf8');
if (css.charCodeAt(0) === 0xfeff) { css = css.slice(1); fs.writeFileSync(CSS, css, 'utf8'); }

/* 2) check.cjs 对齐方案 B：首页是 pill，排头 chip 挪到分类页 */
const CK = 'F:/AI/网站/_verify/check.cjs';
let s = fs.readFileSync(CK, 'utf8');
const before = s;

s = s.replace(
  "  const cards=(home.match(/<section class=\"cat-card px-frame sel\"/g)||[]).length;",
  "  /* 2026-11-04 方案 B：首页类目从「卡」改成一条 pill 横排 */\n  const cards=(home.match(/<a class=\"cat-pill/g)||[]).length;"
);

s = s.replace(
  "  const chips=(home.match(/<a class=\"chip[ \"]/g)||[]).length;",
  "  /* 排头 chip 已从首页搬到分类页顶部，改数分类页 */\n  const chips=(catPage.match(/<a class=\"chip[ \"]/g)||[]).length;"
);

s = s.replace(
  "  const flatCards=(home.match(/<section class=\"cat-card px-frame sel\"/g)||[]).length;",
  "  const flatCards=(home.match(/<a class=\"cat-pill/g)||[]).length;"
);

/* 每卡 4 格 → 分类页一排 = min(4, 该类排头数) */
s = s.replace(
  "  const chipExpect=sd.categories.filter(c=>c.homeCard!==false)\n    .reduce((n,c)=>n+Math.min(4,(c.chips||[]).length),0);",
  "  const chipExpect=Math.min(4,(sd.categories[0].chips||[]).length);"
);

/* 推广位：从首页 chip 改成分类页 chip */
s = s.replace(
  "  console.log('默认没有推广标记:', !/chip__promo/.test(home)?'通过':'有');",
  "  console.log('默认没有推广标记:', !/chip__promo/.test(catPage)?'通过':'有');"
);
s = s.replace(
  "  const pa=(ph['index.html'].match(/<a class=\"chip [^\"]*chip--promo[\\s\\S]{0,400}?<\\/a>/)||[])[0]||'';",
  "  const pa=(ph['c/'+pd.categories[0].id+'/index.html'].match(/<a class=\"chip [^\"]*chip--promo[\\s\\S]{0,400}?<\\/a>/)||[])[0]||'';"
);

if (s === before) { console.log('!! 没有替换成功'); process.exit(1); }
fs.writeFileSync(CK, s, 'utf8');
console.log('bom stripped:', fs.readFileSync(CSS, 'utf8').charCodeAt(0) !== 0xfeff);
console.log('check.cjs patched');
